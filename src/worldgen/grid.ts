/**
 * Общие утилиты генераторов: выборка Пуассона, flood fill, починка связности.
 * Чистый TS, без Phaser и DOM — работает и в Web Worker, и в Node (тесты).
 */
import { Rng } from '../core/rng';
import { Ground, isWalkable, type MapData, type Point } from './types';

/**
 * Выборка Пуассона на диске (алгоритм Бридсона): точки не ближе `r` друг к другу.
 * Детерминирована при одинаковом состоянии `rng`.
 */
export function poissonDisk(rng: Rng, width: number, height: number, r: number, k = 20): Point[] {
  const cell = r / Math.SQRT2;
  const gw = Math.ceil(width / cell);
  const gh = Math.ceil(height / cell);
  const grid = new Int32Array(gw * gh).fill(-1);
  const pts: { x: number; y: number }[] = [];
  const active: number[] = [];
  const r2 = r * r;

  const add = (x: number, y: number): void => {
    const i = pts.length;
    pts.push({ x, y });
    active.push(i);
    grid[Math.floor(y / cell) * gw + Math.floor(x / cell)] = i;
  };
  const fits = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= width || y >= height) return false;
    const gx = Math.floor(x / cell);
    const gy = Math.floor(y / cell);
    for (let yy = Math.max(0, gy - 2); yy <= Math.min(gh - 1, gy + 2); yy++) {
      for (let xx = Math.max(0, gx - 2); xx <= Math.min(gw - 1, gx + 2); xx++) {
        const j = grid[yy * gw + xx] ?? -1;
        if (j < 0) continue;
        const p = pts[j]!;
        const dx = p.x - x;
        const dy = p.y - y;
        if (dx * dx + dy * dy < r2) return false;
      }
    }
    return true;
  };

  add(rng.next() * width, rng.next() * height);
  while (active.length > 0) {
    const ai = rng.int(0, active.length - 1);
    const p = pts[active[ai]!]!;
    let placed = false;
    for (let t = 0; t < k; t++) {
      const a = rng.next() * Math.PI * 2;
      const d = r * (1 + rng.next());
      const x = p.x + Math.cos(a) * d;
      const y = p.y + Math.sin(a) * d;
      if (fits(x, y)) {
        add(x, y);
        placed = true;
        break;
      }
    }
    if (!placed) {
      active[ai] = active[active.length - 1]!;
      active.pop();
    }
  }
  return pts.map((p) => ({ x: Math.floor(p.x), y: Math.floor(p.y) }));
}

const DX = [1, -1, 0, 0] as const;
const DY = [0, 0, 1, -1] as const;

/**
 * Метки компонент проходимости (4-связность — консервативно: что связно по 4 соседям,
 * связно и при 8-направленном движении). -1 — непроходимая клетка.
 */
export function labelComponents(map: MapData): { labels: Int32Array; sizes: number[] } {
  const { width: w, height: h } = map;
  const n = w * h;
  const labels = new Int32Array(n).fill(-1);
  const sizes: number[] = [];
  const queue = new Int32Array(n);
  for (let s = 0; s < n; s++) {
    if (labels[s] !== -1 || !isWalkable(map, s % w, (s / w) | 0)) continue;
    const id = sizes.length;
    let head = 0;
    let tail = 0;
    queue[tail++] = s;
    labels[s] = id;
    while (head < tail) {
      const c = queue[head++]!;
      const cx = c % w;
      const cy = (c / w) | 0;
      for (let d = 0; d < 4; d++) {
        const nx = cx + DX[d]!;
        const ny = cy + DY[d]!;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = ny * w + nx;
        if (labels[ni] !== -1 || !isWalkable(map, nx, ny)) continue;
        labels[ni] = id;
        queue[tail++] = ni;
      }
    }
    sizes.push(tail);
  }
  return { labels, sizes };
}

export interface Connectivity {
  /** Число проходимых клеток на карте. */
  walkable: number;
  /** Из них достижимо из входа. */
  reachable: number;
  /** Все выходы и сам вход достижимы. */
  exitsOk: boolean;
}

/** Проверка связности по контракту: вход проходим, все выходы достижимы из входа. */
export function checkConnectivity(map: MapData): Connectivity {
  const { labels, sizes } = labelComponents(map);
  const walkable = sizes.reduce((a, b) => a + b, 0);
  const e = map.entrance;
  const root = isWalkable(map, e.x, e.y) ? (labels[e.y * map.width + e.x] ?? -1) : -1;
  if (root < 0) return { walkable, reachable: 0, exitsOk: false };
  const exitsOk = map.exits.every((p) => isWalkable(map, p.x, p.y) && labels[p.y * map.width + p.x] === root);
  return { walkable, reachable: sizes[root] ?? 0, exitsOk };
}

/**
 * Чинит связность: мелкие недостижимые карманы засыпает камнями,
 * к крупным пробивает проход (убирает объекты, засыпает провалы щебнем).
 * Пробитый проход идёт по кратчайшему пути до уже достижимой области.
 */
export function repairConnectivity(map: MapData, pocketFill: number, fillProp: number): void {
  const { width: w, height: h } = map;
  const n = w * h;
  const e = map.entrance;
  const { labels, sizes } = labelComponents(map);
  const root = labels[e.y * w + e.x] ?? -1;
  if (root < 0) return;

  const exitComp = new Set<number>();
  for (const p of map.exits) {
    const l = labels[p.y * w + p.x] ?? -1;
    if (l >= 0) exitComp.add(l);
  }

  // reached: 1 — клетка уже связана с входом.
  const reached = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (labels[i] === root) reached[i] = 1;

  const order: number[] = [];
  for (let c = 0; c < sizes.length; c++) if (c !== root) order.push(c);
  // Крупные компоненты первыми: проход к ним может попутно задеть мелкие.
  order.sort((a, b) => (sizes[b] ?? 0) - (sizes[a] ?? 0) || a - b);

  const prev = new Int32Array(n);
  const queue = new Int32Array(n);
  const seen = new Uint8Array(n);

  for (const c of order) {
    // Компонента могла уже присоединиться при пробивке предыдущего прохода.
    let start = -1;
    for (let i = 0; i < n; i++) {
      if (labels[i] === c) {
        start = i;
        break;
      }
    }
    if (start < 0 || reached[start]) continue;
    const size = sizes[c] ?? 0;

    if (size <= pocketFill && !exitComp.has(c)) {
      for (let i = 0; i < n; i++) {
        if (labels[i] === c) {
          map.props[i] = fillProp;
          labels[i] = -1;
        }
      }
      continue;
    }

    // BFS по всем клеткам от компоненты до ближайшей достижимой.
    seen.fill(0);
    let head = 0;
    let tail = 0;
    for (let i = 0; i < n; i++) {
      if (labels[i] === c) {
        seen[i] = 1;
        prev[i] = -1;
        queue[tail++] = i;
      }
    }
    let hit = -1;
    while (head < tail && hit < 0) {
      const cur = queue[head++]!;
      const cx = cur % w;
      const cy = (cur / w) | 0;
      for (let d = 0; d < 4; d++) {
        const nx = cx + DX[d]!;
        const ny = cy + DY[d]!;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = ny * w + nx;
        if (seen[ni]) continue;
        seen[ni] = 1;
        prev[ni] = cur;
        if (reached[ni]) {
          hit = ni;
          break;
        }
        queue[tail++] = ni;
      }
    }
    if (hit < 0) continue;
    for (let p = prev[hit]!; p >= 0 && labels[p] !== c; p = prev[p]!) {
      map.props[p] = 0;
      if (map.ground[p] === Ground.Chasm) map.ground[p] = Ground.Rubble;
      reached[p] = 1;
    }
    // Вся компонента теперь достижима; заодно присоединяем компоненты, через которые прошёл путь.
    for (let i = 0; i < n; i++) if (labels[i] === c) reached[i] = 1;
    propagate(map, reached, queue);
  }
}

/** Расширяет множество reached по проходимым клеткам (после пробивки прохода). */
function propagate(map: MapData, reached: Uint8Array, queue: Int32Array): void {
  const { width: w, height: h } = map;
  let tail = 0;
  for (let i = 0; i < reached.length; i++) if (reached[i]) queue[tail++] = i;
  let head = 0;
  while (head < tail) {
    const cur = queue[head++]!;
    const cx = cur % w;
    const cy = (cur / w) | 0;
    for (let d = 0; d < 4; d++) {
      const nx = cx + DX[d]!;
      const ny = cy + DY[d]!;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx;
      if (reached[ni] || !isWalkable(map, nx, ny)) continue;
      reached[ni] = 1;
      queue[tail++] = ni;
    }
  }
}
