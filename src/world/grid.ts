/**
 * Сетка глобальной карты: соседи, проходимость, путь по клеткам, стоимость путешествия
 * и открытие тумана. Чистый TS, без Phaser.
 */
import type { Biome, LocationDef, WorldMap } from '../model/gameState';

type Grid = Pick<WorldMap, 'width' | 'height' | 'cells'>;

export interface Cell {
  x: number;
  y: number;
}

export const cellIndex = (w: Pick<WorldMap, 'width'>, x: number, y: number): number => y * w.width + x;

export const inWorld = (w: Pick<WorldMap, 'width' | 'height'>, x: number, y: number): boolean =>
  x >= 0 && y >= 0 && x < w.width && y < w.height;

/**
 * Минут пути на клетку по биому (горы непроходимы). Соседний хаб — 15–35 клеток, то есть 3–7 часов;
 * через всю карту — около полусуток.
 */
export const TRAVEL_MINUTES: Record<Biome, number> = {
  wasteland: 10,
  ruins: 15,
  radiation: 15,
  swamp: 20,
  mountains: Infinity,
};

export function isPassable(w: Grid, x: number, y: number): boolean {
  return inWorld(w, x, y) && w.cells[cellIndex(w, x, y)]!.biome !== 'mountains';
}

/** Проходимые соседи (8 направлений; по диагонали — только если не срезаем угол гор). */
export function neighbors(w: Grid, x: number, y: number): Cell[] {
  const out: Cell[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (!isPassable(w, nx, ny)) continue;
      if (dx && dy && !isPassable(w, nx, y) && !isPassable(w, x, ny)) continue;
      out.push({ x: nx, y: ny });
    }
  }
  return out;
}

/** Минут пути в клетку `to` (биом клетки назначения; диагональ дольше в √2). */
export function stepMinutes(w: Grid, from: Cell, to: Cell): number {
  const minutes = TRAVEL_MINUTES[w.cells[cellIndex(w, to.x, to.y)]!.biome];
  const diag = from.x !== to.x && from.y !== to.y ? Math.SQRT2 : 1;
  return Math.round(minutes * diag);
}

/**
 * Кратчайший по времени путь (Дейкстра с двоичной кучей; на 6144 клетках — миллисекунды). Без
 * стартовой клетки, с конечной. null — недостижимо (горы, окружено горами или закрытая зона).
 * `blocked` — маска клеток, куда нельзя (закрытые зоны глав, src/world/zoneState.ts).
 */
export function findWorldPath(w: Grid, from: Cell, to: Cell, blocked?: Uint8Array): Cell[] | null {
  if (!isPassable(w, to.x, to.y) || !inWorld(w, from.x, from.y)) return null;
  if (blocked?.[cellIndex(w, to.x, to.y)]) return null;
  if (from.x === to.x && from.y === to.y) return [];
  const n = w.width * w.height;
  const dist = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const done = new Uint8Array(n);
  const s = cellIndex(w, from.x, from.y);
  const goal = cellIndex(w, to.x, to.y);
  dist[s] = 0;
  // куча пар (расстояние, клетка); устаревшие записи пропускаются по done
  const heapD: number[] = [0];
  const heapI: number[] = [s];
  const push = (d: number, i: number): void => {
    let k = heapD.length;
    heapD.push(d);
    heapI.push(i);
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heapD[p]! <= d) break;
      heapD[k] = heapD[p]!;
      heapI[k] = heapI[p]!;
      k = p;
    }
    heapD[k] = d;
    heapI[k] = i;
  };
  const pop = (): number => {
    const top = heapI[0]!;
    const lastD = heapD.pop()!;
    const lastI = heapI.pop()!;
    const len = heapD.length;
    if (len > 0) {
      let k = 0;
      for (;;) {
        const l = 2 * k + 1;
        if (l >= len) break;
        const r = l + 1;
        const c = r < len && heapD[r]! < heapD[l]! ? r : l;
        if (heapD[c]! >= lastD) break;
        heapD[k] = heapD[c]!;
        heapI[k] = heapI[c]!;
        k = c;
      }
      heapD[k] = lastD;
      heapI[k] = lastI;
    }
    return top;
  };
  while (heapD.length) {
    const u = pop();
    if (done[u]) continue;
    done[u] = 1;
    if (u === goal) break;
    const ux = u % w.width;
    const uy = (u - ux) / w.width;
    for (const nb of neighbors(w, ux, uy)) {
      const v = cellIndex(w, nb.x, nb.y);
      if (done[v] || blocked?.[v]) continue;
      const d = dist[u]! + stepMinutes(w, { x: ux, y: uy }, nb);
      if (d < dist[v]!) {
        dist[v] = d;
        prev[v] = u;
        push(d, v);
      }
    }
  }
  if (!Number.isFinite(dist[goal]!)) return null;
  const path: Cell[] = [];
  for (let i = goal; i !== s; i = prev[i]!) {
    const x = i % w.width;
    path.push({ x, y: (i - x) / w.width });
  }
  return path.reverse();
}

/** Время пути целиком, минут. */
export function pathMinutes(w: Grid, from: Cell, path: readonly Cell[]): number {
  let prev = from;
  let sum = 0;
  for (const c of path) {
    sum += stepMinutes(w, prev, c);
    prev = c;
  }
  return sum;
}

/** Открыть туман в радиусе (по Чебышёву). Возвращает true, если что-то открылось. */
export function revealAround(w: Grid, x: number, y: number, radius: number): boolean {
  let changed = false;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (!inWorld(w, x + dx, y + dy)) continue;
      const c = w.cells[cellIndex(w, x + dx, y + dy)]!;
      if (!c.revealed) changed = c.revealed = true;
    }
  }
  return changed;
}

/** Локации в радиусе 1 от клетки, ещё не открытые: открыть. Возвращает открытые. */
export function discoverNear(
  w: WorldMap,
  x: number,
  y: number,
  radius = 1,
  /** Локации, которые нельзя заметить (скрытые сюжетные, M6). */
  hidden?: (def: LocationDef) => boolean,
): LocationDef[] {
  const found: LocationDef[] = [];
  for (const def of Object.values(w.locations)) {
    if (def.discovered || hidden?.(def)) continue;
    if (Math.max(Math.abs(def.wx - x), Math.abs(def.wy - y)) > radius) continue;
    def.discovered = true;
    w.cells[cellIndex(w, def.wx, def.wy)]!.revealed = true;
    found.push(def);
  }
  return found;
}

/** Локация в клетке, если она открыта игроку. */
export function locationAt(w: WorldMap, x: number, y: number): LocationDef | undefined {
  if (!inWorld(w, x, y)) return undefined;
  const id = w.cells[cellIndex(w, x, y)]!.locationId;
  const def = id ? w.locations[id] : undefined;
  return def?.discovered ? def : undefined;
}
