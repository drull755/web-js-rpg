/**
 * Поиск пути A* по 8 направлениям (spec 10.1). Чистый TS, без Phaser.
 *
 * - Проходимость — `isWalkable` из контракта карты плюс необязательный фильтр `passable`
 *   (на будущее: двери, NPC, клетки, занятые в бою).
 * - Диагональный шаг разрешён, только если обе соседние ортогональные клетки проходимы:
 *   углы непроходимых клеток не срезаются.
 * - Открытый список — бинарная куча, стоимость шага 1 / √2, эвристика октильная.
 * - Лимит раскрытых узлов защищает от долгого поиска на больших картах.
 */
import { type MapData, type Point, inBounds, isWalkable } from '../worldgen/types';

export const DEFAULT_MAX_NODES = 10_000;

const SQRT2 = Math.SQRT2;
/** Смещения 8 соседей: сначала ортогональные, затем диагональные. */
const DIRS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

export interface PathOptions {
  /** Максимум раскрытых узлов; при превышении путь не найден. */
  maxNodes?: number;
  /** Дополнительный фильтр проходимости поверх `isWalkable`. */
  passable?: (x: number, y: number) => boolean;
}

/** Октильное расстояние — точная длина пути по 8 направлениям без препятствий. */
export function octile(ax: number, ay: number, bx: number, by: number): number {
  const dx = Math.abs(ax - bx);
  const dy = Math.abs(ay - by);
  return Math.max(dx, dy) + (SQRT2 - 1) * Math.min(dx, dy);
}

/** Мин-куча индексов клеток по ключу f (при равенстве — меньший h, т.е. ближе к цели). */
class MinHeap {
  private items: number[] = [];
  private f: number[] = [];
  private h: number[] = [];

  get size(): number {
    return this.items.length;
  }

  push(item: number, f: number, h: number): void {
    this.items.push(item);
    this.f.push(f);
    this.h.push(h);
    this.up(this.items.length - 1);
  }

  pop(): number {
    const top = this.items[0] as number;
    const lastItem = this.items.pop() as number;
    const lastF = this.f.pop() as number;
    const lastH = this.h.pop() as number;
    if (this.items.length > 0) {
      this.items[0] = lastItem;
      this.f[0] = lastF;
      this.h[0] = lastH;
      this.down(0);
    }
    return top;
  }

  private less(a: number, b: number): boolean {
    const fa = this.f[a] as number;
    const fb = this.f[b] as number;
    return fa < fb || (fa === fb && (this.h[a] as number) < (this.h[b] as number));
  }

  private swap(a: number, b: number): void {
    const { items, f, h } = this;
    [items[a], items[b]] = [items[b] as number, items[a] as number];
    [f[a], f[b]] = [f[b] as number, f[a] as number];
    [h[a], h[b]] = [h[b] as number, h[a] as number];
  }

  private up(i: number): void {
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!this.less(i, parent)) break;
      this.swap(i, parent);
      i = parent;
    }
  }

  private down(i: number): void {
    const n = this.items.length;
    for (;;) {
      const l = 2 * i + 1;
      const r = l + 1;
      let best = i;
      if (l < n && this.less(l, best)) best = l;
      if (r < n && this.less(r, best)) best = r;
      if (best === i) break;
      this.swap(i, best);
      i = best;
    }
  }
}

/**
 * Путь от `start` до `goal`. Возвращает клетки после `start` до `goal` включительно
 * (пустой массив, если start === goal) или `null`, если пути нет или превышен лимит узлов.
 */
export function findPath(map: MapData, start: Point, goal: Point, options: PathOptions = {}): Point[] | null {
  const { maxNodes = DEFAULT_MAX_NODES, passable } = options;
  const { width } = map;
  const walk = (x: number, y: number) => isWalkable(map, x, y) && (!passable || passable(x, y));

  if (!inBounds(map, start.x, start.y) || !walk(goal.x, goal.y)) return null;
  if (start.x === goal.x && start.y === goal.y) return [];

  const size = map.width * map.height;
  const g = new Float64Array(size).fill(Infinity);
  const cameFrom = new Int32Array(size).fill(-1);
  const closed = new Uint8Array(size);
  const heap = new MinHeap();

  const startI = start.y * width + start.x;
  const goalI = goal.y * width + goal.x;
  g[startI] = 0;
  const h0 = octile(start.x, start.y, goal.x, goal.y);
  heap.push(startI, h0, h0);

  let expanded = 0;
  while (heap.size > 0) {
    const cur = heap.pop();
    if (closed[cur]) continue; // устаревшая запись (ленивое удаление)
    if (cur === goalI) return reconstruct(cameFrom, cur, startI, width);
    closed[cur] = 1;
    if (++expanded > maxNodes) return null;

    const cx = cur % width;
    const cy = (cur - cx) / width;
    const gCur = g[cur] as number;

    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!walk(nx, ny)) continue;
      const diagonal = dx !== 0 && dy !== 0;
      if (diagonal && (!walk(cx + dx, cy) || !walk(cx, cy + dy))) continue; // без срезания углов
      const ni = ny * width + nx;
      if (closed[ni]) continue;
      const tentative = gCur + (diagonal ? SQRT2 : 1);
      if (tentative >= (g[ni] as number)) continue;
      g[ni] = tentative;
      cameFrom[ni] = cur;
      const h = octile(nx, ny, goal.x, goal.y);
      heap.push(ni, tentative + h, h);
    }
  }
  return null;
}

function reconstruct(cameFrom: Int32Array, end: number, startI: number, width: number): Point[] {
  const path: Point[] = [];
  for (let i = end; i !== startI; i = cameFrom[i] as number) {
    path.push({ x: i % width, y: Math.floor(i / width) });
  }
  return path.reverse();
}

/**
 * Путь к цели, а если она непроходима или недостижима — к ближайшей достижимой клетке рядом
 * (в пределах `maxRadius`). Кандидаты перебираются по удалённости от цели, затем от старта.
 * Возвращает путь и фактическую конечную клетку или `null`.
 */
export function findPathToNearest(
  map: MapData,
  start: Point,
  goal: Point,
  maxRadius = 6,
  options: PathOptions = {},
): { path: Point[]; goal: Point } | null {
  const direct = findPath(map, start, goal, options);
  if (direct) return { path: direct, goal };

  const candidates: { x: number; y: number; d: number; s: number }[] = [];
  for (let y = goal.y - maxRadius; y <= goal.y + maxRadius; y++) {
    for (let x = goal.x - maxRadius; x <= goal.x + maxRadius; x++) {
      if (x === goal.x && y === goal.y) continue;
      if (!isWalkable(map, x, y) || (options.passable && !options.passable(x, y))) continue;
      candidates.push({ x, y, d: octile(x, y, goal.x, goal.y), s: octile(x, y, start.x, start.y) });
    }
  }
  candidates.sort((a, b) => a.d - b.d || a.s - b.s);

  // Ограничиваем число попыток: каждая — полный A*.
  for (const c of candidates.slice(0, 24)) {
    const path = findPath(map, start, c, options);
    if (path) return { path, goal: { x: c.x, y: c.y } };
  }
  return null;
}
