/**
 * Генератор открытой пустоши (spec 4.3): simplex-шум высоты и влажности → рельеф,
 * старая дорога, трещины-провалы, токсичные лужи; объекты — кластерами по выборке Пуассона;
 * затем починка связности. Вся случайность — из сидируемого Rng, Math.random не используется.
 */
import { createNoise2D, type NoiseFunction2D } from 'simplex-noise';
import { Rng } from '../core/rng';
import { findCars } from './containers';
import { checkConnectivity, poissonDisk, repairConnectivity } from './grid';
import { wastelandTuning } from './presets';
import { Ground, isWalkable, Prop, type GenerateParams, type MapData, type Point } from './types';

/** Сколько раз пробуем seed, seed+1, … прежде чем отдать запасную карту. */
export const MAX_ATTEMPTS = 5;
/** Минимальная доля проходимых клеток, достижимых из входа. */
export const MIN_REACHABLE = 0.85;

type Side = 0 | 1 | 2 | 3; // 0 — верх, 1 — право, 2 — низ, 3 — лево

function fbm(noise: NoiseFunction2D, x: number, y: number, octaves: number): number {
  let sum = 0;
  let amp = 1;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += noise(x * freq, y * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm; // примерно [-1, 1]
}

export function generateWasteland(params: GenerateParams): MapData {
  for (let a = 0; a < MAX_ATTEMPTS; a++) {
    const map = attempt(params, (params.seed + a) >>> 0);
    const c = checkConnectivity(map);
    if (c.exitsOk && c.walkable > 0 && c.reachable / c.walkable >= MIN_REACHABLE) {
      map.seed = params.seed;
      return map;
    }
  }
  return fallbackWasteland(params);
}

/** Запасной генератор: ровная земля с редкими камнями вне коридоров — всегда связен. */
export function fallbackWasteland(params: GenerateParams): MapData {
  const { width: w, height: h, seed } = params;
  const rng = new Rng(seed ^ 0x9e3779b9);
  const ground = new Uint8Array(w * h).fill(Ground.Dirt);
  const props = new Uint8Array(w * h);
  const cx = w >> 1;
  const cy = h >> 1;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      // Камни только на нечётных клетках обеих осей: между ними всегда сплошная сетка проходов.
      if (x % 2 === 1 && y % 2 === 1 && rng.chance(0.08)) props[y * w + x] = Prop.Rock;
    }
  }
  const map: MapData = {
    width: w,
    height: h,
    seed,
    kind: 'wasteland',
    ground,
    props,
    entrance: { x: cx, y: cy },
    exits: [
      { x: cx, y: 0 },
      { x: cx, y: h - 1 },
    ],
  };
  props[cy * w + cx] = Prop.None;
  return map;
}

function attempt(params: GenerateParams, seed: number): MapData {
  const { width: w, height: h } = params;
  const danger = Math.max(0, Math.min(10, params.danger ?? 3));
  const density = 0.6 + (danger / 10) * 0.8; // 0.6 … 1.4
  const rng = new Rng(seed);
  const rand = (): number => rng.next();
  const nElev = createNoise2D(rand);
  const nMoist = createNoise2D(rand);
  const nDetail = createNoise2D(rand);
  const nRift = createNoise2D(rand);
  const n = w * h;
  const ground = new Uint8Array(n);
  const props = new Uint8Array(n);
  const elev = new Float32Array(n);
  /** 1 — клетку не трогают объекты (дороги, окрестности входа и выходов). */
  const reserved = new Uint8Array(n);

  // --- 1. Рельеф ---------------------------------------------------------------
  const sE = 1 / 28;
  const sM = 1 / 40;
  const tune = wastelandTuning(params.preset);
  const riftCut = (0.035 + danger * 0.002) * tune.riftMul;
  const toxicCut = 0.62 - danger * 0.015;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const e = fbm(nElev, x * sE, y * sE, 4);
      const m = fbm(nMoist, x * sM + 100, y * sM, 3);
      const d = nDetail(x / 5, y / 5);
      elev[i] = e;
      let g: Ground;
      if (m > tune.dirtMoist + d * 0.08) g = Ground.Dirt;
      else if (m < -0.25 + d * 0.08 && e > -0.1) g = Ground.CrackedEarth;
      else g = Ground.Sand;
      if (e > tune.rubbleElev && d > tune.rubbleDetail) g = Ground.Rubble; // осыпи на возвышенностях
      // Токсичные лужи — в низинах с повышенной влажностью.
      if (e < tune.puddleElev && m + d * 0.3 > toxicCut - 0.55) g = Ground.ToxicPuddle;
      // Провалы — тонкие разломы вдоль «гребня» отдельного шума, только местами.
      const rift = Math.abs(fbm(nRift, x / 34, y / 34, 2));
      if (rift < riftCut && nRift(x / 60 + 50, y / 60) > tune.riftGate) g = Ground.Chasm;
      ground[i] = g;
    }
  }

  // --- 2. Вход и выходы ---------------------------------------------------------
  const entranceSide: Side | -1 = rng.chance(0.7) ? (rng.int(0, 3) as Side) : -1;
  const entrance: Point =
    entranceSide === -1
      ? { x: (w >> 1) + rng.int(-w >> 3, w >> 3), y: (h >> 1) + rng.int(-h >> 3, h >> 3) }
      : edgePoint(entranceSide, rng, w, h, 2, 0, 1);
  const sides: Side[] = ([0, 1, 2, 3] as Side[]).filter((s) => s !== entranceSide);
  shuffle(sides, rng);
  const exitCount = rng.int(2, 4);
  const exits: Point[] = [];
  const perSide = new Map<Side, number>();
  for (let k = 0; k < exitCount; k++) {
    const side = sides[k % sides.length]!;
    const used = perSide.get(side) ?? 0;
    perSide.set(side, used + 1);
    // Второй выход на той же стороне — в другой её половине.
    exits.push(edgePoint(side, rng, w, h, 0, used, 2));
  }

  // --- 3. Старая дорога: от входа к самому дальнему выходу -----------------------
  const roadTo = exits.reduce((best, p) => (dist2(p, entrance) > dist2(best, entrance) ? p : best), exits[0]!);
  if (rng.chance(0.65)) {
    const mid: Point = {
      x: Math.round((entrance.x + roadTo.x) / 2 + rng.int(-w >> 3, w >> 3)),
      y: Math.round((entrance.y + roadTo.y) / 2 + rng.int(-h >> 3, h >> 3)),
    };
    const lay = (x: number, y: number): void => {
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const i = y * w + x;
      const d = nDetail(x / 3 + 20, y / 3);
      ground[i] = d > 0.45 ? Ground.Rubble : d > 0.3 ? Ground.CrackedEarth : Ground.Asphalt;
      reserved[i] = 1;
    };
    for (const [a, b] of [
      [entrance, mid],
      [mid, roadTo],
    ] as const) {
      line(a, b, (x, y) => {
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) lay(x + ox, y + oy);
      });
    }
  }

  // Окрестности входа и выходов — чистая проходимая земля.
  for (const p of [entrance, ...exits]) {
    for (let oy = -2; oy <= 2; oy++) {
      for (let ox = -2; ox <= 2; ox++) {
        const x = p.x + ox;
        const y = p.y + oy;
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const i = y * w + x;
        reserved[i] = 1;
        if (ground[i] === Ground.Chasm || ground[i] === Ground.ToxicPuddle) ground[i] = Ground.Dirt;
      }
    }
  }

  // --- 4. Объекты ---------------------------------------------------------------
  const canPlace = (x: number, y: number): boolean =>
    x > 0 && y > 0 && x < w - 1 && y < h - 1 && !reserved[y * w + x] && props[y * w + x] === Prop.None &&
    ground[y * w + x] !== Ground.Chasm && ground[y * w + x] !== Ground.ToxicPuddle;
  const put = (x: number, y: number, p: Prop): boolean => {
    if (!canPlace(x, y)) return false;
    props[y * w + x] = p;
    return true;
  };
  const isCar = (x: number, y: number): boolean => x >= 0 && x < w && props[y * w + x] === Prop.CarWreck;
  /**
   * Остов машины (спрайты крупнее клетки, см. scenes/map/tileset.ts): горизонтальная машина —
   * пара соседних клеток, вертикальная — одна клетка, но спрайт выше клетки, поэтому клетки
   * над и под ней должны быть свободны (они резервируются). Соседние машины не слипаются в ряд.
   */
  const putCar = (x: number, y: number, ok: (x: number, y: number) => boolean, preferH: boolean): boolean => {
    if (!ok(x, y) || isCar(x - 1, y)) return false;
    const hFits = ok(x + 1, y) && !isCar(x + 2, y);
    const vFits = !isCar(x + 1, y) && y > 0 && y < h - 1 &&
      props[(y - 1) * w + x] === Prop.None && props[(y + 1) * w + x] === Prop.None;
    if (hFits && (preferH || !vFits)) {
      props[y * w + x] = Prop.CarWreck;
      props[y * w + x + 1] = Prop.CarWreck;
      return true;
    }
    if (!vFits) return false;
    props[y * w + x] = Prop.CarWreck;
    reserved[(y - 1) * w + x] = 1;
    reserved[(y + 1) * w + x] = 1;
    return true;
  };
  const area = (w * h) / (64 * 64);

  // 4a. Руины: прямоугольные остовы бетонных стен с проломами.
  const ruinCount = Math.max(1, Math.round((rng.int(1, 3) * area * (0.5 + density)) / 1.2));
  const ruinSites = poissonDisk(rng, w, h, Math.max(12, Math.min(w, h) / 4));
  shuffle(ruinSites, rng);
  let ruins = 0;
  for (const s of ruinSites) {
    if (ruins >= ruinCount) break;
    const rw = rng.int(5, 9);
    const rh = rng.int(4, 7);
    const x0 = s.x - (rw >> 1);
    const y0 = s.y - (rh >> 1);
    if (!rectFree(x0 - 1, y0 - 1, rw + 2, rh + 2, w, h, reserved, ground)) continue;
    ruins++;
    for (let y = y0; y < y0 + rh; y++) {
      for (let x = x0; x < x0 + rw; x++) {
        const edge = x === x0 || y === y0 || x === x0 + rw - 1 || y === y0 + rh - 1;
        const i = y * w + x;
        ground[i] = rng.chance(0.6) ? Ground.Rubble : Ground.Asphalt; // старый бетонный пол
        if (edge) {
          if (rng.chance(0.68)) props[i] = Prop.ConcreteWall;
          else if (rng.chance(0.5)) props[i] = Prop.Debris;
        } else if (rng.chance(0.12)) props[i] = rng.pick([Prop.Debris, Prop.Debris, Prop.Crate, Prop.Barrel, Prop.Bones]);
      }
    }
    // Гарантированный дверной проём посередине случайной стены.
    const door = rng.int(0, 3) as Side;
    const dx = door === 1 ? x0 + rw - 1 : door === 3 ? x0 : x0 + (rw >> 1);
    const dy = door === 0 ? y0 : door === 2 ? y0 + rh - 1 : y0 + (rh >> 1);
    props[dy * w + dx] = Prop.None;
    // Обломки вокруг.
    for (let k = 0; k < rw + rh; k++) {
      const x = x0 - 2 + rng.int(0, rw + 3);
      const y = y0 - 2 + rng.int(0, rh + 3);
      if (canPlace(x, y)) {
        ground[y * w + x] = Ground.Rubble;
        if (rng.chance(0.3)) put(x, y, rng.chance(0.3) ? Prop.ConcreteWall : Prop.Debris);
      }
    }
  }

  // 4b. Кластеры: точки Пуассона, тип кластера — по рельефу.
  const clusterR = Math.max(3.5, 7 - density * 2);
  for (const c of poissonDisk(rng, w, h, clusterR)) {
    if (!canPlace(c.x, c.y) || !rng.chance(0.85)) continue;
    const i = c.y * w + c.x;
    const e = elev[i] ?? 0;
    const g = ground[i];
    const roll = rng.next();
    if (e > tune.rockElev || (g === Ground.CrackedEarth && roll < 0.35)) {
      // Группа камней с крупным валуном в центре.
      put(c.x, c.y, e > 0.4 ? Prop.BigRock : Prop.Rock);
      blob(rng, c, rng.int(3, 8), (x, y) => put(x, y, rng.chance(0.25) ? Prop.BigRock : Prop.Rock));
    } else if (g === Ground.Dirt && roll < 0.6) {
      // Мёртвая рощица: деревья и сухой кустарник.
      put(c.x, c.y, Prop.DeadTree);
      blob(rng, c, rng.int(2, 6), (x, y) => put(x, y, rng.chance(0.45) ? Prop.DeadTree : Prop.Bush));
    } else if (roll < 0.2 + danger * 0.02) {
      // Остов машины, рядом бочки или мусор.
      putCar(c.x, c.y, canPlace, rng.chance(0.75));
      blob(rng, c, rng.int(1, 3), (x, y) => put(x, y, rng.chance(0.5) ? Prop.Barrel : Prop.Debris));
    } else if (roll < 0.45) {
      // Бочки (часть — у токсичных луж, «протекли»).
      blob(rng, c, rng.int(1, 3), (x, y) => put(x, y, Prop.Barrel));
      if (rng.chance(0.3 + danger * 0.03)) {
        blob(rng, c, rng.int(2, 4), (x, y) => {
          if (canPlace(x, y)) ground[y * w + x] = Ground.ToxicPuddle;
        });
      }
    } else if (roll < 0.7) {
      put(c.x, c.y, Prop.Bush);
      blob(rng, c, rng.int(0, 2), (x, y) => put(x, y, Prop.Bush));
    } else {
      put(c.x, c.y, rng.chance(0.5) ? Prop.Rock : Prop.DeadTree);
    }
  }

  // 4c. Мелочь: кости и мусор, разреженно; кости гуще при высокой опасности.
  const litter = Math.round(n * (0.006 + danger * 0.0012));
  for (let k = 0; k < litter; k++) {
    const x = rng.int(1, w - 2);
    const y = rng.int(1, h - 2);
    const i = y * w + x;
    if (props[i] !== Prop.None || ground[i] === Ground.Chasm) continue;
    if (reserved[i] && !rng.chance(0.3)) continue;
    props[i] = rng.chance(0.35 + danger * 0.03) ? Prop.Bones : Prop.Debris;
  }
  // 4d. Брошенные машины на асфальте дороги (дорога шириной 3 — одна машина её не перекрывает).
  const onRoad = (x: number, y: number): boolean =>
    x > 0 && y > 0 && x < w - 1 && y < h - 1 && ground[y * w + x] === Ground.Asphalt && props[y * w + x] === Prop.None;
  const wreckTries = 40 * (1 + (danger >> 2));
  let wrecks = rng.int(0, 1 + (danger >> 2));
  for (let k = 0; k < wreckTries && wrecks > 0; k++) {
    const x = rng.int(2, w - 3);
    const y = rng.int(2, h - 3);
    const i = y * w + x;
    if (ground[i] !== Ground.Asphalt || props[i] !== Prop.None) continue;
    if (dist2({ x, y }, entrance) < 36 || exits.some((p) => dist2({ x, y }, p) < 36)) continue;
    if (putCar(x, y, onRoad, rng.chance(0.5))) wrecks--;
  }

  const map: MapData = { width: w, height: h, seed, kind: 'wasteland', ground, props, entrance, exits };

  // --- 5. Связность -------------------------------------------------------------
  props[entrance.y * w + entrance.x] = Prop.None;
  for (const p of exits) props[p.y * w + p.x] = Prop.None;
  repairConnectivity(map, 12, Prop.Rock);
  normalizeCars(map);
  if (!isWalkable(map, entrance.x, entrance.y)) ground[entrance.y * w + entrance.x] = Ground.Dirt;
  return map;
}

/**
 * Починка связности пробивает проходы и может срезать половину машины. Оставшиеся одиночные
 * клетки, которым не хватает места для вертикальной машины, убираются (это только добавляет
 * проходимости, связность не портит).
 */
export function normalizeCars(map: MapData): void {
  const { width: w, height: h, props } = map;
  const isCar = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < w && y < h && props[y * w + x] === Prop.CarWreck;
  for (const car of findCars(map)) {
    if (car.horizontal) continue;
    const { x, y } = car;
    if (y === 0 || y === h - 1 || isCar(x - 1, y) || isCar(x, y - 1) || isCar(x, y + 1)) props[y * w + x] = Prop.None;
  }
}

/** Точка на стороне `side`, `inset` клеток от края. `slot`/`slots` делят сторону на части. */
function edgePoint(side: Side, rng: Rng, w: number, h: number, inset: number, slot: number, slots: number): Point {
  const len = side === 0 || side === 2 ? w : h;
  const margin = 4;
  const span = (len - 2 * margin) / slots;
  const t = Math.floor(margin + span * slot + rng.next() * span);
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

function rectFree(
  x0: number, y0: number, rw: number, rh: number,
  w: number, h: number, reserved: Uint8Array, ground: Uint8Array,
): boolean {
  if (x0 < 1 || y0 < 1 || x0 + rw > w - 1 || y0 + rh > h - 1) return false;
  for (let y = y0; y < y0 + rh; y++) {
    for (let x = x0; x < x0 + rw; x++) {
      const i = y * w + x;
      if (reserved[i] || ground[i] === Ground.Chasm || ground[i] === Ground.ToxicPuddle) return false;
    }
  }
  return true;
}

/** Случайное блуждание от центра: `count` клеток кучкой. */
function blob(rng: Rng, c: Point, count: number, fn: (x: number, y: number) => void): void {
  let x = c.x;
  let y = c.y;
  for (let k = 0; k < count; k++) {
    x += rng.int(-1, 1);
    y += rng.int(-1, 1);
    if (Math.abs(x - c.x) > 2) x = c.x;
    if (Math.abs(y - c.y) > 2) y = c.y;
    fn(x, y);
  }
}

/** Брезенхэм. */
function line(a: Point, b: Point, fn: (x: number, y: number) => void): void {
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

function shuffle<T>(arr: T[], rng: Rng): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const t = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = t;
  }
}

const dist2 = (a: Point, b: Point): number => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
