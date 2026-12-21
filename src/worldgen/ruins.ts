/**
 * Генератор руин города (spec 4.3): сетка кварталов → улицы шириной 3 (асфальт с трещинами,
 * машины) → здания из префабов (prefabs.ts) с поворотами и отражениями → разрушение шумом
 * (часть стен — щебень и проломы). Внутри зданий ящики, бочки, мусор, кости.
 */
import { createNoise2D } from 'simplex-noise';
import { Rng } from '../core/rng';
import { clampDanger, dist2, putCar, shuffle, type Side, withRetries } from './common';
import { repairConnectivity } from './grid';
import { Cell, pickPrefab, type Prefab } from './prefabs';
import { ruinsRubbleCut } from './presets';
import { Ground, Prop, type GenerateParams, type MapData, type Point } from './types';
import { normalizeCars } from './wasteland';

export interface PlacedBuilding {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

const STREET = 3;

export function generateRuins(params: GenerateParams): MapData {
  return withRetries(params, 'ruins', (seed) => buildRuins(params, seed).map);
}

/** Линии улиц вдоль оси длиной `len`: левые/верхние координаты полос шириной STREET. */
function streetLines(rng: Rng, len: number): number[] {
  const out: number[] = [];
  let p = rng.int(10, 18);
  while (p + STREET < len - 8) {
    out.push(p);
    p += STREET + rng.int(16, 23);
  }
  if (out.length === 0) out.push((len >> 1) - 1);
  return out;
}

export function buildRuins(params: GenerateParams, seed: number): { map: MapData; buildings: PlacedBuilding[] } {
  const { width: w, height: h } = params;
  const n = w * h;
  const danger = clampDanger(params.danger);
  const rng = new Rng(seed);
  const noiseA = createNoise2D(() => rng.next());
  const noiseB = createNoise2D(() => rng.next());
  const rubbleCut = ruinsRubbleCut(params.preset);
  const ground = new Uint8Array(n);
  const props = new Uint8Array(n);
  /** 1 — улица, 2 — здание (стены и пол), 3 — проём двери. */
  const zone = new Uint8Array(n);

  // --- 1. Пустыри между зданиями ---------------------------------------------------------
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = noiseA(x / 14, y / 14) + noiseB(x / 4, y / 4) * 0.25;
      ground[y * w + x] = v > rubbleCut ? Ground.Rubble : v > -0.1 ? Ground.Dirt : v > -0.5 ? Ground.CrackedEarth : Ground.Sand;
    }
  }

  // --- 2. Улицы -------------------------------------------------------------------
  const vx = streetLines(rng, w);
  const hy = streetLines(rng, h);
  const lay = (x: number, y: number): void => {
    const i = y * w + x;
    zone[i] = 1;
    const c = noiseB(x / 3 + 17, y / 3);
    ground[i] = c > 0.55 ? Ground.Rubble : c > 0.35 ? Ground.CrackedEarth : Ground.Asphalt;
  };
  for (const sx of vx) for (let y = 0; y < h; y++) for (let k = 0; k < STREET; k++) lay(sx + k, y);
  for (const sy of hy) for (let x = 0; x < w; x++) for (let k = 0; k < STREET; k++) lay(x, sy + k);

  // --- 3. Кварталы и здания -------------------------------------------------------------
  const xs = [0, ...vx.map((v) => v + STREET), w];
  const ys = [0, ...hy.map((v) => v + STREET), h];
  const xEnds = [...vx, w];
  const yEnds = [...hy, h];
  const buildings: PlacedBuilding[] = [];
  const occupied = new Uint8Array(n);
  const free = (x0: number, y0: number, bw: number, bh: number): boolean => {
    for (let y = y0 - 1; y <= y0 + bh; y++) {
      for (let x = x0 - 1; x <= x0 + bw; x++) if (occupied[y * w + x]) return false;
    }
    return true;
  };
  const stamp = (p: Prefab, x0: number, y0: number): void => {
    for (let y = 0; y < p.h; y++) {
      for (let x = 0; x < p.w; x++) {
        const c = p.cells[y * p.w + x]!;
        if (c === Cell.Outside) continue;
        const i = (y0 + y) * w + (x0 + x);
        occupied[i] = 1;
        zone[i] = c === Cell.Door ? 3 : 2;
        ground[i] = noiseB(x0 + x, y0 + y) > 0.5 ? Ground.Rubble : Ground.Asphalt; // бетонный пол
        switch (c) {
          case Cell.Wall:
            props[i] = Prop.ConcreteWall;
            break;
          case Cell.Crate:
            props[i] = Prop.Crate;
            break;
          case Cell.Barrel:
            props[i] = Prop.Barrel;
            break;
          case Cell.Debris:
            props[i] = Prop.Debris;
            break;
          case Cell.Bones:
            props[i] = Prop.Bones;
            break;
          case Cell.Random: {
            const r = rng.next();
            props[i] = r < 0.3 ? Prop.Crate : r < 0.5 ? Prop.Barrel : r < 0.75 ? Prop.Debris : Prop.None;
            break;
          }
          default:
            props[i] = Prop.None;
        }
      }
    }
    // Мелочь на полу.
    for (let k = 0; k < Math.round((p.w * p.h) / 14); k++) {
      const x = x0 + rng.int(1, p.w - 2);
      const y = y0 + rng.int(1, p.h - 2);
      const i = y * w + x;
      if (zone[i] === 2 && props[i] === Prop.None) props[i] = rng.chance(0.25 + danger * 0.03) ? Prop.Bones : Prop.Debris;
    }
  };
  for (let by = 0; by < ys.length - 1; by++) {
    for (let bx = 0; bx < xs.length - 1; bx++) {
      // Квартал с тротуаром в клетку от улицы и краёв карты.
      const x0 = xs[bx]! + 1;
      const y0 = ys[by]! + 1;
      const x1 = xEnds[bx]! - 2;
      const y1 = yEnds[by]! - 2;
      const bw = x1 - x0 + 1;
      const bh = y1 - y0 + 1;
      if (bw < 5 || bh < 5) continue;
      const tries = Math.max(6, Math.round((bw * bh) / 18));
      for (let t = 0; t < tries; t++) {
        // Сначала пробуем крупное здание, потом добиваем квартал мелкими.
        const p = pickPrefab(rng, bw, bh, t < 3 ? Math.min(80, (bw * bh) >> 2) : 0);
        if (!p) break;
        const px = x0 + rng.int(0, bw - p.w);
        const py = y0 + rng.int(0, bh - p.h);
        if (!free(px, py, p.w, p.h)) continue;
        stamp(p, px, py);
        buildings.push({ name: p.name, x: px, y: py, w: p.w, h: p.h });
      }
    }
  }

  // --- 4. Разрушение шумом: стены осыпаются в щебень, местами проломы ---------------------
  const ruin = 0.42 - danger * 0.015;
  for (let i = 0; i < n; i++) {
    const x = i % w;
    const y = (i / w) | 0;
    const d = noiseA(x / 6 + 50, y / 6) + noiseB(x / 2, y / 2 + 70) * 0.35;
    if (props[i] === Prop.ConcreteWall && d > ruin) {
      ground[i] = Ground.Rubble;
      props[i] = d > ruin + 0.25 ? Prop.None : rng.chance(0.45) ? Prop.Debris : Prop.None;
    } else if (zone[i] === 2 && d > ruin + 0.15 && props[i] === Prop.None) {
      ground[i] = Ground.Rubble;
    } else if (zone[i] === 0 && d > ruin + 0.2 && rng.chance(0.08)) {
      // Обломки, вынесенные на пустыри.
      ground[i] = Ground.Rubble;
      if (rng.chance(0.4)) props[i] = rng.chance(0.25) ? Prop.ConcreteWall : Prop.Debris;
    }
  }
  // Растительность и камни на пустырях.
  for (let k = 0; k < Math.round(n * 0.012); k++) {
    const x = rng.int(1, w - 2);
    const y = rng.int(1, h - 2);
    const i = y * w + x;
    if (zone[i] !== 0 || props[i] !== Prop.None) continue;
    props[i] = rng.pick([Prop.Bush, Prop.Bush, Prop.DeadTree, Prop.Rock, Prop.Debris, Prop.Barrel]);
  }

  // --- 5. Вход и выходы — концы улиц на краях карты ----------------------------------------
  const ends: { p: Point; side: Side }[] = [];
  for (const sx of vx) {
    ends.push({ p: { x: sx + 1, y: 0 }, side: 0 });
    ends.push({ p: { x: sx + 1, y: h - 1 }, side: 2 });
  }
  for (const sy of hy) {
    ends.push({ p: { x: 0, y: sy + 1 }, side: 3 });
    ends.push({ p: { x: w - 1, y: sy + 1 }, side: 1 });
  }
  shuffle(ends, rng);
  const start = ends[0]!;
  const step: Point = start.side === 0 ? { x: 0, y: 1 } : start.side === 2 ? { x: 0, y: -1 } : start.side === 3 ? { x: 1, y: 0 } : { x: -1, y: 0 };
  const entrance: Point = { x: start.p.x + step.x * 2, y: start.p.y + step.y * 2 };
  // Выходы: сам въезд и ещё 1–3 конца, по возможности с других сторон.
  const exits: Point[] = [start.p];
  const want = rng.int(2, 4);
  const sidesUsed = new Set<Side>([start.side]);
  for (const pass of [0, 1]) {
    for (const e of ends.slice(1)) {
      if (exits.length >= want) break;
      if (exits.some((p) => p.x === e.p.x && p.y === e.p.y)) continue;
      if (pass === 0 && sidesUsed.has(e.side)) continue;
      exits.push(e.p);
      sidesUsed.add(e.side);
    }
  }

  // --- 6. Машины на улицах: во внешних полосах, не на перекрёстках и не у входа/выходов ------
  const map: MapData = { width: w, height: h, seed, kind: 'ruins', ground, props, entrance, exits };
  const onStreet = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && zone[y * w + x] === 1;
  const inV = (x: number): boolean => vx.some((s) => x >= s && x < s + STREET);
  const inH = (y: number): boolean => hy.some((s) => y >= s && y < s + STREET);
  const carOk = (x: number, y: number): boolean => {
    if (!onStreet(x, y) || props[y * w + x] !== Prop.None || (inV(x) && inH(y))) return false;
    const q = { x, y };
    return dist2(q, entrance) >= 49 && exits.every((e) => dist2(q, e) >= 49);
  };
  const cars = Math.round(((w * h) / (64 * 64)) * (3 + danger * 0.6));
  for (let k = 0, tries = 0; k < cars && tries < cars * 30; tries++) {
    if (rng.chance(0.5) && hy.length > 0) {
      const sy = rng.pick(hy);
      const y = sy + (rng.chance(0.5) ? 0 : STREET - 1);
      if (putCar(map, rng.int(1, w - 3), y, true, carOk)) k++;
    } else {
      const sx = rng.pick(vx);
      const x = sx + (rng.chance(0.5) ? 0 : STREET - 1);
      if (putCar(map, x, rng.int(2, h - 3), false, carOk)) k++;
    }
  }
  // Мусор на улицах.
  for (let i = 0; i < n; i++) {
    if (zone[i] === 1 && props[i] === Prop.None && rng.chance(0.012)) props[i] = rng.chance(0.3) ? Prop.Barrel : Prop.Debris;
  }

  // --- 7. Связность ---------------------------------------------------------------
  for (let i = 0; i < n; i++) if (zone[i] === 3) props[i] = Prop.None;
  for (const p of [entrance, ...exits]) props[p.y * w + p.x] = Prop.None;
  repairConnectivity(map, 10, Prop.ConcreteWall);
  normalizeCars(map);
  return { map, buildings };
}
