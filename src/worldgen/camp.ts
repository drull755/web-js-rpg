/**
 * Генератор лагеря (spec 4.3): центральный костёр → кольцо палаток и прилавок торговца →
 * частокол с двумя воротами → дороги от ворот к краям карты. Будущий хаб для NPC:
 * свободные «места для NPC» возвращает `campSpots(map)` (в MapData нет поля для метаданных).
 *
 * Тайлы (своих в контракте пока нет): костёр — Debris на Rubble, палатки — U-образные навесы
 * из ConcreteWall с лежанкой (Debris), частокол — ConcreteWall с баррикадами из ящиков и бочек.
 * Лагерь не зависит от `danger`: это мирная локация, и места NPC должны совпадать при любом danger.
 */
import { createNoise2D } from 'simplex-noise';
import { Rng } from '../core/rng';
import { emptyMap, line, mapOk, putCar, type Side, withRetries } from './common';
import { repairConnectivity } from './grid';
import { MAX_ATTEMPTS } from './wasteland';
import { Ground, isWalkable, Prop, type GenerateParams, type MapData, type Point } from './types';

export type CampSpotRole = 'fire' | 'tent' | 'trader' | 'guard';

/** Свободная клетка, где сцена может поставить NPC. */
export interface CampSpot {
  x: number;
  y: number;
  role: CampSpotRole;
}

export function generateCamp(params: GenerateParams): MapData {
  return withRetries(params, 'camp', (seed) => buildCamp(params, seed).map);
}

/**
 * Места для NPC на карте лагеря: пересобирает раскладку тем же путём, что и `generateCamp`
 * (тот же сид → те же места), и оставляет только проходимые клетки без объектов, не вход и не выходы.
 * Для карты не-лагеря или запасной карты — несколько свободных клеток возле входа.
 */
export function campSpots(map: MapData): CampSpot[] {
  const params: GenerateParams = { kind: 'camp', seed: map.seed, width: map.width, height: map.height };
  let spots: CampSpot[] = [];
  if (map.kind === 'camp') {
    for (let a = 0; a < MAX_ATTEMPTS; a++) {
      const b = buildCamp(params, (map.seed + a) >>> 0);
      if (mapOk(b.map)) {
        if (b.map.ground.every((v, i) => v === map.ground[i]) && b.map.props.every((v, i) => v === map.props[i])) {
          spots = b.spots;
        }
        break;
      }
    }
  }
  const usable = (p: Point): boolean =>
    isWalkable(map, p.x, p.y) &&
    map.props[p.y * map.width + p.x] === Prop.None &&
    !(p.x === map.entrance.x && p.y === map.entrance.y) &&
    !map.exits.some((e) => e.x === p.x && e.y === p.y);
  const out = spots.filter(usable);
  if (out.length > 0) return out;
  // Запасной вариант: клетки на расстоянии 2 вокруг входа.
  const { x: ex, y: ey } = map.entrance;
  for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, -2]] as const) {
    const p = { x: ex + dx, y: ey + dy };
    if (usable(p)) out.push({ ...p, role: 'fire' });
  }
  return out;
}

const SIDE_VEC: Record<Side, Point> = { 0: { x: 0, y: -1 }, 1: { x: 1, y: 0 }, 2: { x: 0, y: 1 }, 3: { x: -1, y: 0 } };

export function buildCamp(params: GenerateParams, seed: number): { map: MapData; spots: CampSpot[] } {
  const { width: w, height: h } = params;
  const n = w * h;
  const rng = new Rng(seed);
  const noise = createNoise2D(() => rng.next());
  const map = emptyMap(w, h, seed, 'camp', Ground.Sand);
  const { ground, props } = map;
  /** 1 — клетку не трогает декор (дороги, двор, окрестности входа). */
  const reserved = new Uint8Array(n);
  const cx = w >> 1;
  const cy = h >> 1;
  const R = Math.floor(Math.min(w, h) / 2) - 6;
  const inside = (x: number, y: number): boolean => (x - cx) ** 2 + (y - cy) ** 2 < (R - 0.7) ** 2;

  // --- 1. Земля: снаружи пустошь, внутри утоптанная земля -----------------------------------
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const v = noise(x / 12, y / 12) + noise(x / 4 + 30, y / 4) * 0.3;
      ground[i] = inside(x, y) ? (v > 0.5 ? Ground.CrackedEarth : Ground.Dirt) : v > 0.2 ? Ground.Dirt : v > -0.3 ? Ground.Sand : Ground.CrackedEarth;
      if (inside(x, y)) reserved[i] = 1;
    }
  }

  // --- 2. Частокол с воротами ------------------------------------------------------------
  const mainSide = rng.int(0, 3) as Side;
  const backSide = (rng.chance(0.5) ? (mainSide + 2) % 4 : (mainSide + (rng.chance(0.5) ? 1 : 3)) % 4) as Side;
  const gateAt = (s: Side): Point => ({ x: cx + SIDE_VEC[s].x * R, y: cy + SIDE_VEC[s].y * R });
  const gates = [gateAt(mainSide), gateAt(backSide)];
  const inGate = (x: number, y: number): boolean => gates.some((g) => Math.abs(g.x - x) <= 1 && Math.abs(g.y - y) <= 1);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d < R - 0.7 || d >= R + 0.7) continue;
      const i = y * w + x;
      reserved[i] = 1;
      if (inGate(x, y)) {
        ground[i] = Ground.CrackedEarth;
        continue;
      }
      const r = rng.next();
      props[i] = r < 0.84 ? Prop.ConcreteWall : r < 0.92 ? Prop.Crate : Prop.Barrel;
    }
  }
  // Дороги: от каждых ворот к краю карты и к костру; ширина 3.
  const road = (a: Point, b: Point): void => {
    line(a, b, (x, y) => {
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const xx = x + ox;
          const yy = y + oy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const i = yy * w + xx;
          if (props[i] !== Prop.None && !inGate(xx, yy)) continue; // частокол рядом с воротами не трогаем
          props[i] = Prop.None;
          reserved[i] = 1;
          if (!inside(xx, yy) || Math.hypot(xx - cx, yy - cy) > R * 0.75) ground[i] = Ground.CrackedEarth;
        }
      }
    });
  };
  const edgeOf = (s: Side): Point => ({
    x: s === 1 ? w - 1 : s === 3 ? 0 : cx,
    y: s === 0 ? 0 : s === 2 ? h - 1 : cy,
  });
  for (const s of [mainSide, backSide]) road(gateAt(s), edgeOf(s));

  // --- 3. Костёр ---------------------------------------------------------------------
  props[cy * w + cx] = Prop.Debris;
  for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) ground[(cy + oy) * w + cx + ox] = Ground.Rubble;
  const spots: CampSpot[] = [];
  for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, -2], [2, -2], [-2, 2]] as const) {
    spots.push({ x: cx + dx, y: cy + dy, role: 'fire' });
  }

  // --- 4. Кольцо палаток и прилавок ---------------------------------------------------------
  const Rt = Math.round(R * 0.6);
  const gateAngles = [mainSide, backSide].map((s) => Math.atan2(SIDE_VEC[s].y, SIDE_VEC[s].x));
  const angDiff = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const count = Math.max(5, Math.round((2 * Math.PI * Rt) / 7));
  const base = rng.next() * Math.PI * 2;
  const tentCells = new Uint8Array(n);
  let stall = false;
  for (let k = 0; k < count; k++) {
    const a = base + (k / count) * Math.PI * 2 + (rng.next() - 0.5) * 0.25;
    // Проходы от ворот к костру оставляем свободными.
    if (gateAngles.some((g) => angDiff(a, g) < 0.45)) continue;
    const tx = Math.round(cx + Math.cos(a) * Rt);
    const ty = Math.round(cy + Math.sin(a) * Rt);
    // Ориентация — по главной оси к центру: проём смотрит на костёр.
    const fx = Math.abs(cx - tx) >= Math.abs(cy - ty) ? Math.sign(cx - tx) : 0;
    const fy = fx === 0 ? Math.sign(cy - ty) : 0;
    const px = fy !== 0 ? 1 : 0; // поперечная ось
    const py = fx !== 0 ? 1 : 0;
    let clash = false;
    for (let oy = -2; oy <= 2 && !clash; oy++) {
      for (let ox = -2; ox <= 2; ox++) {
        if (tentCells[(ty + oy) * w + tx + ox] || props[(ty + oy) * w + tx + ox] !== Prop.None) {
          clash = true;
          break;
        }
      }
    }
    if (clash) continue;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) tentCells[(ty + oy) * w + tx + ox] = 1;
    const set = (x: number, y: number, p: Prop): void => {
      props[y * w + x] = p;
    };
    if (!stall && rng.chance(0.35 + k / count)) {
      // Прилавок: три ящика поперёк, торговец за средним, ящик с товаром позади.
      stall = true;
      for (const o of [-1, 0, 1]) set(tx + px * o, ty + py * o, Prop.Crate);
      spots.push({ x: tx - fx, y: ty - fy, role: 'trader' });
      set(tx - fx * 2 + px, ty - fy * 2 + py, Prop.Barrel);
      continue;
    }
    // Палатка-навес: задняя стенка из трёх клеток и две боковые, внутри лежанка.
    for (const o of [-1, 0, 1]) set(tx - fx + px * o, ty - fy + py * o, Prop.ConcreteWall);
    set(tx + px, ty + py, Prop.ConcreteWall);
    set(tx - px, ty - py, Prop.ConcreteWall);
    set(tx, ty, Prop.Debris);
    spots.push({ x: tx + fx, y: ty + fy, role: 'tent' });
    // Сундук рядом с палаткой — снаружи, сбоку.
    if (rng.chance(0.5)) {
      const s = rng.chance(0.5) ? 1 : -1;
      const bx = tx + px * 2 * s;
      const by = ty + py * 2 * s;
      if (props[by * w + bx] === Prop.None) set(bx, by, Prop.Crate);
    }
  }

  // --- 5. Укрепления у ворот изнутри: бочки по бокам, стража ------------------------------
  for (const s of [mainSide, backSide]) {
    const v = SIDE_VEC[s];
    const g = gateAt(s);
    const ix = g.x - v.x * 2;
    const iy = g.y - v.y * 2;
    const px = v.y !== 0 ? 1 : 0;
    const py = v.x !== 0 ? 1 : 0;
    for (const o of [-2, 2]) {
      const bx = ix + px * o;
      const by = iy + py * o;
      if (props[by * w + bx] === Prop.None) props[by * w + bx] = Prop.Barrel;
    }
    spots.push({ x: ix + px * 1, y: iy + py * 1, role: 'guard' });
  }
  // Мелочь во дворе: мусор и пара бочек между палатками (проходимые не мешают).
  for (let k = 0; k < Math.round(R * 1.2); k++) {
    const x = cx + rng.int(-R + 2, R - 2);
    const y = cy + rng.int(-R + 2, R - 2);
    const i = y * w + x;
    if (!inside(x, y) || props[i] !== Prop.None || Math.hypot(x - cx, y - cy) < 4) continue;
    if (spots.some((s) => Math.abs(s.x - x) <= 1 && Math.abs(s.y - y) <= 1)) continue;
    props[i] = rng.chance(0.8) ? Prop.Debris : Prop.Bones;
  }

  // --- 6. Вход и выходы -----------------------------------------------------------------
  const mainEdge = edgeOf(mainSide);
  const mv = SIDE_VEC[mainSide];
  map.entrance = { x: mainEdge.x - mv.x * 2, y: mainEdge.y - mv.y * 2 };
  map.exits = [mainEdge, edgeOf(backSide)];
  for (const p of [map.entrance, ...map.exits]) {
    for (let oy = -2; oy <= 2; oy++) {
      for (let ox = -2; ox <= 2; ox++) {
        const x = p.x + ox;
        const y = p.y + oy;
        if (x >= 0 && y >= 0 && x < w && y < h) reserved[y * w + x] = 1;
      }
    }
  }

  // --- 7. Снаружи: камни, мёртвые деревья, кусты, брошенные машины --------------------------
  const outOk = (x: number, y: number): boolean =>
    x > 0 && y > 0 && x < w - 1 && y < h - 1 && !reserved[y * w + x] && props[y * w + x] === Prop.None &&
    Math.hypot(x - cx, y - cy) > R + 2;
  for (let k = 0; k < Math.round(n * 0.03); k++) {
    const x = rng.int(1, w - 2);
    const y = rng.int(1, h - 2);
    if (!outOk(x, y)) continue;
    const r = rng.next();
    props[y * w + x] = r < 0.3 ? Prop.Rock : r < 0.45 ? Prop.DeadTree : r < 0.75 ? Prop.Bush : r < 0.9 ? Prop.Debris : Prop.Bones;
  }
  for (let k = 0, tries = 0; k < 2 && tries < 60; tries++) {
    if (putCar(map, rng.int(2, w - 4), rng.int(2, h - 3), rng.chance(0.6), outOk)) k++;
  }

  repairConnectivity(map, 8, Prop.Rock);
  return { map, spots };
}
