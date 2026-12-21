/**
 * Поиск клеток для ИИ: Dijkstra в радиусе доступных ОД (кандидатные клетки + пути к ним)
 * и поле расстояний от врагов (подход в обход препятствий, бегство).
 *
 * Правила шага — как у A* в src/rules/pathfinding.ts: 8 направлений, диагональ только если
 * обе соседние ортогональные клетки проходимы. Шаг стоит 1 ОД × множитель (покалеченная нога),
 * диагональ получает крошечную надбавку, чтобы при равной цене пути были прямее.
 */
import type { Point } from '../worldgen/types';
import type { CombatMap } from '../rules/combat/types';

const DIRS: readonly (readonly [number, number])[] = [
  [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1],
];
const DIAG_EPS = 1e-3;

/** Мин-куча пар (индекс, приоритет). */
class Heap {
  private ids: number[] = [];
  private keys: number[] = [];
  get size(): number {
    return this.ids.length;
  }
  push(id: number, key: number): void {
    const { ids, keys } = this;
    ids.push(id);
    keys.push(key);
    let i = ids.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if ((keys[p] as number) <= key) break;
      ids[i] = ids[p] as number;
      keys[i] = keys[p] as number;
      i = p;
    }
    ids[i] = id;
    keys[i] = key;
  }
  pop(): number {
    const { ids, keys } = this;
    const top = ids[0] as number;
    const lastId = ids.pop() as number;
    const lastKey = keys.pop() as number;
    const n = ids.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        if (l >= n) break;
        const r = l + 1;
        const c = r < n && (keys[r] as number) < (keys[l] as number) ? r : l;
        if ((keys[c] as number) >= lastKey) break;
        ids[i] = ids[c] as number;
        keys[i] = keys[c] as number;
        i = c;
      }
      ids[i] = lastId;
      keys[i] = lastKey;
    }
    return top;
  }
}

export type Passable = (x: number, y: number) => boolean;

function canStep(map: CombatMap, pass: Passable, x: number, y: number, dx: number, dy: number): boolean {
  const nx = x + dx;
  const ny = y + dy;
  if (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height || !pass(nx, ny)) return false;
  if (dx !== 0 && dy !== 0) {
    // Углы не срезаем: стены и препятствия по диагонали обходятся.
    if (!map.isWalkable(x + dx, y) || !map.isWalkable(x, y + dy)) return false;
  }
  return true;
}

export interface Reach {
  /** Индексы достижимых клеток (включая старт) в порядке раскрытия. */
  cells: number[];
  /** Число шагов до клетки (без надбавок), -1 — недостижима. */
  steps: Int32Array;
  prev: Int32Array;
  width: number;
}

/** Клетки, до которых можно дойти не больше чем за `maxSteps` шагов. */
export function reachable(map: CombatMap, start: Point, maxSteps: number, pass: Passable): Reach {
  const { width, height } = map;
  const size = width * height;
  const cost = new Float64Array(size).fill(Infinity);
  const steps = new Int32Array(size).fill(-1);
  const prev = new Int32Array(size).fill(-1);
  const cells: number[] = [];
  const s = start.y * width + start.x;
  cost[s] = 0;
  steps[s] = 0;
  const heap = new Heap();
  heap.push(s, 0);
  const done = new Uint8Array(size);
  while (heap.size > 0) {
    const cur = heap.pop();
    if (done[cur]) continue;
    done[cur] = 1;
    cells.push(cur);
    const cs = steps[cur] as number;
    if (cs >= maxSteps) continue;
    const x = cur % width;
    const y = (cur - x) / width;
    for (const [dx, dy] of DIRS) {
      if (!canStep(map, pass, x, y, dx, dy)) continue;
      const n = (y + dy) * width + (x + dx);
      const nc = (cost[cur] as number) + 1 + (dx !== 0 && dy !== 0 ? DIAG_EPS : 0);
      if (nc < (cost[n] as number)) {
        cost[n] = nc;
        steps[n] = cs + 1;
        prev[n] = cur;
        heap.push(n, nc);
      }
    }
  }
  return { cells, steps, prev, width };
}

/** Путь из старта до клетки `target` (без старта), по дереву `reachable`. */
export function pathTo(reach: Reach, target: number): Point[] {
  const path: Point[] = [];
  let cur = target;
  while ((reach.prev[cur] as number) !== -1) {
    path.push({ x: cur % reach.width, y: Math.floor(cur / reach.width) });
    cur = reach.prev[cur] as number;
  }
  return path.reverse();
}

/**
 * Поле расстояний (в шагах) от набора источников по проходимым клеткам; источники сами могут быть
 * заняты (враги стоят на них). Непосещённые клетки — Infinity. `maxDist` ограничивает работу.
 */
export function distanceField(map: CombatMap, sources: readonly Point[], pass: Passable, maxDist = 64): Float64Array {
  const { width, height } = map;
  const dist = new Float64Array(width * height).fill(Infinity);
  const heap = new Heap();
  for (const p of sources) {
    const i = p.y * width + p.x;
    dist[i] = 0;
    heap.push(i, 0);
  }
  while (heap.size > 0) {
    const cur = heap.pop();
    const d = dist[cur] as number;
    if (d >= maxDist) continue;
    const x = cur % width;
    const y = (cur - x) / width;
    for (const [dx, dy] of DIRS) {
      if (!canStep(map, pass, x, y, dx, dy)) continue;
      const n = (y + dy) * width + (x + dx);
      const nd = d + 1 + (dx !== 0 && dy !== 0 ? DIAG_EPS : 0);
      if (nd < (dist[n] as number)) {
        dist[n] = nd;
        heap.push(n, nd);
      }
    }
  }
  return dist;
}
