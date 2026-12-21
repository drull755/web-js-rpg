/**
 * Генератор пещеры (spec 4.3): клеточный автомат (4-5) → «открытие» квадратом 2×2, чтобы ходы
 * были не уже двух клеток → остаётся крупнейшая область → устье тоннелем от края.
 * Обстановка: кости, «гнёзда» (кучи костей и мусора в тупиках), немного токсичных луж.
 *
 * Тайлы: стены — BigRock, пол — Rubble / CrackedEarth по шуму.
 */
import { createNoise2D } from 'simplex-noise';
import { Rng } from '../core/rng';
import { carveTo, clampDanger, distanceField, emptyMap, inward, sidePoint, type Side, withRetries } from './common';
import { labelComponents, repairConnectivity } from './grid';
import { Ground, Prop, type GenerateParams, type MapData, type Point } from './types';

export function generateCave(params: GenerateParams): MapData {
  return withRetries(params, 'cave', (seed) => buildCave(params, seed));
}

function buildCave(params: GenerateParams, seed: number): MapData {
  const { width: w, height: h } = params;
  const n = w * h;
  const danger = clampDanger(params.danger);
  const rng = new Rng(seed);
  const noise = createNoise2D(() => rng.next());

  // --- 1. Клеточный автомат: 1 — скала ---------------------------------------------------
  let rock = new Uint8Array(n);
  let next = new Uint8Array(n);
  const border = (x: number, y: number): boolean => x < 2 || y < 2 || x >= w - 2 || y >= h - 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) rock[y * w + x] = border(x, y) || rng.chance(0.52) ? 1 : 0;
  }
  const neighbours = (g: Uint8Array, x: number, y: number, r: number): number => {
    let c = 0;
    for (let oy = -r; oy <= r; oy++) {
      for (let ox = -r; ox <= r; ox++) {
        if (ox === 0 && oy === 0) continue;
        const nx = x + ox;
        const ny = y + oy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || g[ny * w + nx]) c++;
      }
    }
    return c;
  };
  for (let it = 0; it < 5; it++) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (border(x, y)) {
          next[i] = 1;
          continue;
        }
        const n1 = neighbours(rock, x, y, 1);
        // Первые итерации дополнительно «рвут» большие пустоты, чтобы не было огромных залов.
        const n2 = it < 3 ? neighbours(rock, x, y, 2) : 99;
        next[i] = n1 >= 5 || n2 <= 2 ? 1 : 0;
      }
    }
    [rock, next] = [next, rock];
  }

  // --- 2. Открытие 2×2: пол остаётся, только если входит в квадрат 2×2 из пола ---------------
  const opened = openFloor(rock, w, h);

  // --- 3. Карта и крупнейшая область -------------------------------------------------------
  const map = emptyMap(w, h, seed, 'cave', Ground.CrackedEarth, Prop.BigRock);
  const { ground, props } = map;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const v = noise(x / 9, y / 9) + noise(x / 3 + 40, y / 3) * 0.3;
      ground[i] = v > 0.05 ? Ground.Rubble : Ground.CrackedEarth;
      if (!opened[i]) props[i] = Prop.None;
    }
  }
  const { labels, sizes } = labelComponents(map);
  let main = 0;
  for (let c = 1; c < sizes.length; c++) if ((sizes[c] ?? 0) > (sizes[main] ?? 0)) main = c;
  for (let i = 0; i < n; i++) if (labels[i]! >= 0 && labels[i] !== main) props[i] = Prop.BigRock;

  // --- 4. Устье и второй выход: тоннели кистью 3×3 от края до основной пещеры -----------------
  const inMain = (i: number): boolean => labels[i] === main;
  const tunnel = (side: Side): Point | null => {
    const along = side === 0 || side === 2 ? w : h;
    const p = sidePoint(side, rng.int(6, along - 7), 0, w, h);
    const ok = carveTo(map, p, inMain, 1, (i) => {
      if (ground[i] === Ground.ToxicPuddle) ground[i] = Ground.Rubble;
    });
    return ok ? p : null;
  };
  const side = rng.int(0, 3) as Side;
  const mouth = tunnel(side);
  if (!mouth) return map; // не прошло проверку — withRetries возьмёт следующий сид
  const exits: Point[] = [mouth];
  if (rng.chance(0.55)) {
    const other = tunnel(((side + 2) % 4) as Side);
    if (other) exits.push(other);
  }
  map.exits = exits;
  // Тоннели могли открыть клетки краевой рамки, не входящие в 2×2: подчищаем повторным открытием.
  const rock2 = new Uint8Array(n);
  for (let i = 0; i < n; i++) rock2[i] = props[i] === Prop.BigRock ? 1 : 0;
  const reopened = openFloor(rock2, w, h);
  for (let i = 0; i < n; i++) if (reopened[i]) props[i] = Prop.BigRock;
  for (const e of exits) props[e.y * w + e.x] = Prop.None;
  // Вход — в тоннеле устья, в двух шагах от края (тоннель может свернуть, поэтому по BFS).
  map.entrance = mouth;
  const fromMouth = distanceField(map, mouth);
  const dir = inward(side);
  let best = -1;
  let bestScore = Infinity;
  for (let i = 0; i < n; i++) {
    const d = fromMouth[i]!;
    if (d < 1 || d > 3) continue;
    const x = i % w;
    const y = (i / w) | 0;
    // Ближе к «двум шагам по прямой внутрь» — лучше.
    const score = Math.abs(d - 2) * 10 + Math.abs(x - (mouth.x + dir.x * 2)) + Math.abs(y - (mouth.y + dir.y * 2));
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }
  if (best >= 0) map.entrance = { x: best % w, y: (best / w) | 0 };

  // --- 5. Обстановка ---------------------------------------------------------------
  const dist = distanceField(map, map.entrance);
  const floorCell = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < w && y < h && props[y * w + x] === Prop.None;
  const openness = (x: number, y: number, r: number): number => {
    let c = 0;
    for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) if (floorCell(x + ox, y + oy)) c++;
    return c;
  };
  const nearEdge = (x: number, y: number): boolean =>
    exits.some((e) => Math.abs(e.x - x) + Math.abs(e.y - y) < 6) ||
    Math.abs(map.entrance.x - x) + Math.abs(map.entrance.y - y) < 4;

  // Токсичные лужи — в низинах шума.
  const toxicCut = 0.74 - danger * 0.015;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (props[i] !== Prop.None || nearEdge(x, y)) continue;
      if (noise(x / 7 + 90, y / 7 - 30) > toxicCut) ground[i] = Ground.ToxicPuddle;
    }
  }
  // Гнёзда: тупики (клетки с одним-двумя открытыми соседями в радиусе) далеко от входа.
  let maxD = 0;
  for (let i = 0; i < n; i++) if (dist[i]! > maxD) maxD = dist[i]!;
  const nestCands: number[] = [];
  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      const i = y * w + x;
      if (props[i] !== Prop.None || dist[i]! < maxD * 0.35 || nearEdge(x, y)) continue;
      if (openness(x, y, 2) <= 11) nestCands.push(i);
    }
  }
  const nests = Math.min(nestCands.length, 2 + (danger >> 2));
  const nestAt: Point[] = [];
  for (let k = 0, tries = 0; k < nests && tries < 60; tries++) {
    const i = nestCands[rng.int(0, nestCands.length - 1)];
    if (i === undefined) break;
    const c = { x: i % w, y: (i / w) | 0 };
    if (nestAt.some((p) => Math.abs(p.x - c.x) + Math.abs(p.y - c.y) < 10)) continue;
    nestAt.push(c);
    k++;
    for (let oy = -2; oy <= 2; oy++) {
      for (let ox = -2; ox <= 2; ox++) {
        const x = c.x + ox;
        const y = c.y + oy;
        if (!floorCell(x, y) || !rng.chance(0.55)) continue;
        props[y * w + x] = rng.chance(0.6) ? Prop.Bones : Prop.Debris;
      }
    }
  }
  // Россыпь костей и мусора.
  const litter = Math.round(n * (0.006 + danger * 0.001));
  for (let k = 0; k < litter; k++) {
    const x = rng.int(1, w - 2);
    const y = rng.int(1, h - 2);
    if (!floorCell(x, y) || nearEdge(x, y)) continue;
    props[y * w + x] = rng.chance(0.6) ? Prop.Bones : Prop.Debris;
  }
  // Одиночные камни и бочки старых экспедиций — только посреди открытого пространства 5×5,
  // чтобы не сузить ходы меньше двух клеток.
  const solids = 3 + (danger >> 1);
  for (let k = 0, tries = 0; k < solids && tries < 200; tries++) {
    const x = rng.int(3, w - 4);
    const y = rng.int(3, h - 4);
    if (nearEdge(x, y)) continue;
    let ok = true;
    for (let oy = -2; oy <= 2 && ok; oy++) {
      for (let ox = -2; ox <= 2; ox++) {
        const p = props[(y + oy) * w + x + ox];
        if (p !== Prop.None && p !== Prop.Bones && p !== Prop.Debris) {
          ok = false;
          break;
        }
      }
    }
    if (!ok) continue;
    props[y * w + x] = rng.chance(0.75) ? Prop.Rock : Prop.Barrel;
    k++;
  }

  props[map.entrance.y * w + map.entrance.x] = Prop.None;
  repairConnectivity(map, 64, Prop.BigRock);
  return map;
}

/** 1 — клетка пола входит хотя бы в один квадрат 2×2 из пола (rock = 0). Возвращает новую «скалу». */
function openFloor(rock: Uint8Array, w: number, h: number): Uint8Array {
  const keep = new Uint8Array(w * h);
  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) {
      const i = y * w + x;
      if (!rock[i] && !rock[i + 1] && !rock[i + w] && !rock[i + w + 1]) {
        keep[i] = keep[i + 1] = keep[i + w] = keep[i + w + 1] = 1;
      }
    }
  }
  const out = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = keep[i] ? 0 : 1;
  return out;
}
