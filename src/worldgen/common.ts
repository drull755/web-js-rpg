/**
 * Общие хелперы генераторов локаций (ruins, bunker, cave, camp): повторы с seed+1 и запасная карта,
 * геометрия (линии, края), поле расстояний, пробивка проходов, расстановка машин и квестовых POI.
 * Чистый TS, без Phaser и DOM.
 */
import { Rng } from '../core/rng';
import { checkConnectivity, labelComponents } from './grid';
import { fallbackWasteland, MAX_ATTEMPTS, MIN_REACHABLE } from './wasteland';
import { Ground, isWalkable, Prop, type GenerateParams, type LocationKind, type MapData, type Point } from './types';

export type Side = 0 | 1 | 2 | 3; // 0 — верх, 1 — право, 2 — низ, 3 — лево

export const DX4 = [1, -1, 0, 0] as const;
export const DY4 = [0, 0, 1, -1] as const;

/** Карта прошла проверку контракта: выходы достижимы и ≥ MIN_REACHABLE проходимого достижимо. */
export function mapOk(map: MapData): boolean {
  const c = checkConnectivity(map);
  return c.exitsOk && c.walkable > 0 && c.reachable / c.walkable >= MIN_REACHABLE;
}

/**
 * Повторяет `attempt` с seed, seed+1, … (spec 4.3); если все попытки не прошли проверку —
 * запасная пустошь того же размера. `map.seed` всегда равен исходному сиду, `kind` — запрошенному.
 */
export function withRetries(
  params: GenerateParams,
  kind: LocationKind,
  attempt: (seed: number) => MapData,
): MapData {
  for (let a = 0; a < MAX_ATTEMPTS; a++) {
    const map = attempt((params.seed + a) >>> 0);
    if (mapOk(map)) {
      map.seed = params.seed;
      map.kind = kind;
      return map;
    }
  }
  return { ...fallbackWasteland(params), kind };
}

export function emptyMap(w: number, h: number, seed: number, kind: LocationKind, ground: Ground, prop = Prop.None): MapData {
  return {
    width: w,
    height: h,
    seed,
    kind,
    ground: new Uint8Array(w * h).fill(ground),
    props: new Uint8Array(w * h).fill(prop),
    entrance: { x: w >> 1, y: h >> 1 },
    exits: [],
  };
}

export const clampDanger = (d: number | undefined): number => Math.max(0, Math.min(10, d ?? 3));

/** Точка на стороне `side`, `inset` клеток от края, координата вдоль стороны — `t`. */
export function sidePoint(side: Side, t: number, inset: number, w: number, h: number): Point {
  switch (side) {
    case 0:
      return { x: t, y: inset };
    case 1:
      return { x: w - 1 - inset, y: t };
    case 2:
      return { x: t, y: h - 1 - inset };
    case 3:
      return { x: inset, y: t };
  }
}

/** Единичный вектор «внутрь карты» от стороны. */
export function inward(side: Side): Point {
  return side === 0 ? { x: 0, y: 1 } : side === 1 ? { x: -1, y: 0 } : side === 2 ? { x: 0, y: -1 } : { x: 1, y: 0 };
}

/** Брезенхэм. */
export function line(a: Point, b: Point, fn: (x: number, y: number) => void): void {
  let x = a.x;
  let y = a.y;
  const dx = Math.abs(b.x - a.x);
  const dy = -Math.abs(b.y - a.y);
  const sx = a.x < b.x ? 1 : -1;
  const sy = a.y < b.y ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    fn(x, y);
    if (x === b.x && y === b.y) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

export function shuffle<T>(arr: T[], rng: Rng): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const t = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = t;
  }
  return arr;
}

export const dist2 = (a: Point, b: Point): number => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

/** BFS-расстояния (4-связность) по проходимым клеткам от `from`; -1 — недостижимо. */
export function distanceField(map: MapData, from: Point): Int32Array {
  const { width: w, height: h } = map;
  const n = w * h;
  const dist = new Int32Array(n).fill(-1);
  if (!isWalkable(map, from.x, from.y)) return dist;
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  const s = from.y * w + from.x;
  dist[s] = 0;
  queue[tail++] = s;
  while (head < tail) {
    const c = queue[head++]!;
    const cx = c % w;
    const cy = (c / w) | 0;
    for (let d = 0; d < 4; d++) {
      const nx = cx + DX4[d]!;
      const ny = cy + DY4[d]!;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx;
      if (dist[ni] !== -1 || !isWalkable(map, nx, ny)) continue;
      dist[ni] = dist[c]! + 1;
      queue[tail++] = ni;
    }
  }
  return dist;
}

/**
 * Пробивает проход от `from` до ближайшей клетки, для которой `isTarget` истинно
 * (BFS по всем клеткам, путь кратчайший). Каждая клетка пути и кисть радиуса `brush`
 * вокруг неё очищаются от объектов, провалы засыпаются; `paint` задаёт землю.
 * Возвращает false, если цель не найдена.
 */
export function carveTo(
  map: MapData,
  from: Point,
  isTarget: (i: number) => boolean,
  brush: number,
  paint: (i: number) => void,
): boolean {
  const { width: w, height: h } = map;
  const n = w * h;
  const prev = new Int32Array(n).fill(-2);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  const s = from.y * w + from.x;
  prev[s] = -1;
  queue[tail++] = s;
  let hit = -1;
  while (head < tail && hit < 0) {
    const c = queue[head++]!;
    if (c !== s && isTarget(c)) {
      hit = c;
      break;
    }
    const cx = c % w;
    const cy = (c / w) | 0;
    for (let d = 0; d < 4; d++) {
      const nx = cx + DX4[d]!;
      const ny = cy + DY4[d]!;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx;
      if (prev[ni] !== -2) continue;
      prev[ni] = c;
      queue[tail++] = ni;
    }
  }
  if (hit < 0) return false;
  for (let p = hit; p >= 0; p = prev[p]!) {
    const px = p % w;
    const py = (p / w) | 0;
    for (let oy = -brush; oy <= brush; oy++) {
      for (let ox = -brush; ox <= brush; ox++) {
        const x = px + ox;
        const y = py + oy;
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const i = y * w + x;
        map.props[i] = Prop.None;
        paint(i);
        if (map.ground[i] === Ground.Chasm) map.ground[i] = Ground.Rubble;
      }
    }
  }
  return true;
}

/**
 * Ставит машину на (x, y): горизонтальная — две клетки (x, y), (x+1, y); вертикальная — одна клетка,
 * а клетки над и под ней должны быть свободны (спрайт выше клетки, см. scenes/map/tileset.ts).
 * `ok` — можно ли занять клетку. Соседние машины не слипаются (findCars разбирает ряд парами).
 */
export function putCar(map: MapData, x: number, y: number, horizontal: boolean, ok: (x: number, y: number) => boolean): boolean {
  const { width: w, height: h, props } = map;
  const isCar = (cx: number, cy: number): boolean =>
    cx >= 0 && cy >= 0 && cx < w && cy < h && props[cy * w + cx] === Prop.CarWreck;
  const around = (cx: number, cy: number): boolean =>
    isCar(cx - 1, cy) || isCar(cx + 1, cy) || isCar(cx, cy - 1) || isCar(cx, cy + 1);
  if (horizontal) {
    if (!ok(x, y) || !ok(x + 1, y) || isCar(x - 1, y) || isCar(x + 2, y)) return false;
    if (isCar(x, y - 1) || isCar(x, y + 1) || isCar(x + 1, y - 1) || isCar(x + 1, y + 1)) return false;
    props[y * w + x] = Prop.CarWreck;
    props[y * w + x + 1] = Prop.CarWreck;
    return true;
  }
  if (y < 1 || y > h - 2 || !ok(x, y) || around(x, y)) return false;
  if (props[(y - 1) * w + x] !== Prop.None || props[(y + 1) * w + x] !== Prop.None) return false;
  if (isCar(x, y - 2) || isCar(x, y + 2)) return false;
  props[y * w + x] = Prop.CarWreck;
  return true;
}

/** Засыпает недостижимые из входа проходимые клетки объектом `fill` (после всех починок). */
export function sealUnreachable(map: MapData, fill: Prop): void {
  const { labels } = labelComponents(map);
  const e = map.entrance;
  const root = labels[e.y * map.width + e.x] ?? -1;
  if (root < 0) return;
  for (let i = 0; i < labels.length; i++) {
    if (labels[i]! >= 0 && labels[i] !== root) map.props[i] = fill;
  }
}

// --- Квестовые POI (spec 4.3, «квестовые крючки») -------------------------------------------

/** Запрос на размещение квестового объекта. */
export interface PoiRequest {
  /** Идентификатор POI из квеста, например 'terminal' или 'prisoner'. */
  id: string;
  /** Минимальное расстояние (шагов) от входа. По умолчанию — треть самой дальней достижимой клетки. */
  minDist?: number;
}

export interface PoiPlacement {
  id: string;
  x: number;
  y: number;
}

/**
 * Ставит POI на свободные (без объекта) проходимые клетки, достижимые из входа:
 * не вход и не выход, подальше от входа, не ближе 4 клеток друг к другу.
 * Карту не меняет — только возвращает координаты (что рисовать в точке, решает вызывающий).
 * Если подходящих клеток не хватает, ограничения ослабляются; при совсем пустой карте
 * POI получает координаты входа.
 */
export function placePois(map: MapData, pois: readonly PoiRequest[], rng: Rng): PoiPlacement[] {
  const { width: w } = map;
  const dist = distanceField(map, map.entrance);
  let maxD = 0;
  for (let i = 0; i < dist.length; i++) if (dist[i]! > maxD) maxD = dist[i]!;
  const isExit = (x: number, y: number): boolean => map.exits.some((p) => p.x === x && p.y === y);
  const free: number[] = [];
  for (let i = 0; i < dist.length; i++) {
    if (dist[i]! <= 0 || map.props[i] !== Prop.None || map.ground[i] === Ground.ToxicPuddle) continue;
    if (isExit(i % w, (i / w) | 0)) continue;
    free.push(i);
  }
  const out: PoiPlacement[] = [];
  const taken: Point[] = [];
  for (const poi of pois) {
    const minDist = poi.minDist ?? Math.floor(maxD / 3);
    let chosen = -1;
    for (const [dMin, spacing] of [
      [minDist, 16],
      [minDist, 1],
      [0, 1],
      [0, 0],
    ] as const) {
      const cands = free.filter(
        (i) => dist[i]! >= dMin && taken.every((t) => dist2(t, { x: i % w, y: (i / w) | 0 }) >= spacing),
      );
      if (cands.length === 0) continue;
      // Предпочитаем дальнюю половину кандидатов: квестовые объекты — в глубине локации.
      cands.sort((a, b) => dist[b]! - dist[a]! || a - b);
      chosen = cands[rng.int(0, Math.max(0, Math.ceil(cands.length / 2) - 1))]!;
      break;
    }
    const p = chosen < 0 ? { ...map.entrance } : { x: chosen % w, y: (chosen / w) | 0 };
    taken.push(p);
    out.push({ id: poi.id, x: p.x, y: p.y });
  }
  return out;
}
