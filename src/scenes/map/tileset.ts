/**
 * Тайлсет локальной карты 16×16: атлас собирается на canvas при запуске из двух источников.
 *
 * - Готовый пиксель-арт (лицензии — в CREDITS.md):
 *   - CobraLad, «Post-apocalyptic 16x16 tileset» (CC-BY-SA 3.0): игрок, камни, бочка, кактус, ящик,
 *     покрышка, остовы машин;
 *   - Tri-Tachyon, «Road Tiles» (CC-BY 4.0): асфальт.
 *   Кадры вырезаются из листов и приглушаются тинтом на canvas при сборке атласа; файлы листов не меняются.
 * - Процедурная графика для того, чего в наборах нет: земля, кроме асфальта, сухое дерево,
 *   бетонная стена, кости, туман. Приглушённая палитра (spec 12), тёмный контур в стиле CobraLad;
 *   рисуется детерминированно из фиксированного сида.
 *
 * Если лист не загрузился, соответствующие кадры рисуются процедурно — карта не ломается.
 *
 * Атлас: тайлы в сетке с отступом 1 px и промежутком 2 px; края каждого тайла продублированы
 * в отступ (extrude), чтобы при дробном зуме (DPR 1.5, 2.75…) между тайлами не было швов.
 */
import Phaser from 'phaser';
import { Rng } from '../../core/rng';
import { Ground, Prop, TILE_SIZE } from '../../worldgen/types';
import { ACTOR_FRAMES, ACTOR_SHEET } from '../../art/actorFrames';

export const TILESET_KEY = 'map-tiles';
export const PLAYER_KEY = 'map-player';
/** Женский вариант героя: свой кадр `hero-f` из листа actors (если лист не загрузился — перекрашенный герой). */
export const PLAYER_F_KEY = 'map-player-f';

/** Текстура героя по полу. */
export function playerTextureKey(gender: 'm' | 'f' | undefined): string {
  return gender === 'f' ? PLAYER_F_KEY : PLAYER_KEY;
}
export const MARKER_KEY = 'map-marker';

const COBRALAD_KEY = 'src-cobralad';
const ROADS_KEY = 'src-tritachyon-roads';
/** Свой лист персонажей (tools/art/actors.mjs): героиня, враги и боссы глав 2–10. */
const ACTORS_KEY = 'src-actors';

/** Ставит в очередь загрузки листы пиксель-арта. Вызывать из preload() сцены. */
export function preloadMapAssets(scene: Phaser.Scene): void {
  if (!scene.textures.exists(COBRALAD_KEY)) scene.load.image(COBRALAD_KEY, 'assets/tiles/cobralad-apocalypse.png');
  if (!scene.textures.exists(ROADS_KEY)) scene.load.image(ROADS_KEY, 'assets/tiles/tritachyon-road-tiles.png');
  if (!scene.textures.exists(ACTORS_KEY)) scene.load.image(ACTORS_KEY, ACTOR_SHEET);
}

interface Crop {
  sheet: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
const cell = (sheet: string, x: number, y: number): Crop => ({ sheet, x, y, w: TILE_SIZE, h: TILE_SIZE });

/** Кадры объектов 16×16 из листа CobraLad (координаты в пикселях листа). */
const PROP_CROPS: Partial<Record<Prop, Crop>> = {
  [Prop.Rock]: cell(COBRALAD_KEY, 240, 288),
  [Prop.BigRock]: cell(COBRALAD_KEY, 16, 64),
  [Prop.Barrel]: cell(COBRALAD_KEY, 0, 48),
  [Prop.Bush]: cell(COBRALAD_KEY, 32, 48), // кактус
  [Prop.Crate]: cell(COBRALAD_KEY, 48, 112),
  [Prop.Debris]: cell(COBRALAD_KEY, 48, 96), // покрышка
};

/** Асфальт: 4 варианта из листа дорог Tri-Tachyon (чистый, мелкий мусор, трещина, выбоина). */
const ASPHALT_CROPS: Crop[] = [
  cell(ROADS_KEY, 0, 384),
  cell(ROADS_KEY, 32, 32),
  cell(ROADS_KEY, 0, 96),
  cell(ROADS_KEY, 32, 160),
];

const PLAYER_CROP = cell(COBRALAD_KEY, 32, 16);

/**
 * Остовы машин крупнее клетки, поэтому рисуются отдельными спрайтами поверх слоя объектов:
 * две соседние по горизонтали клетки CarWreck — одна горизонтальная машина (32×~22),
 * одиночная клетка — вертикальная (19×28). Спрайт центрируется на своих клетках.
 */
export const CAR_H_KEYS = ['map-car-h0', 'map-car-h1', 'map-car-h2'] as const;
export const CAR_V_KEY = 'map-car-v';
const CAR_H_CROPS: Crop[] = [
  { sheet: COBRALAD_KEY, x: 0, y: 195, w: 32, h: 24 },
  { sheet: COBRALAD_KEY, x: 48, y: 197, w: 32, h: 21 },
  { sheet: COBRALAD_KEY, x: 112, y: 196, w: 32, h: 21 },
];
const CAR_V_CROP: Crop = { sheet: COBRALAD_KEY, x: 87, y: 194, w: 19, h: 28 };

export const TILE_MARGIN = 1;
export const TILE_SPACING = 2;

/** Вариантов рисунка для каждого типа земли — разбивает повторяемость. */
export const GROUND_VARIANTS = 4;
const GROUND_COUNT = 7;
const PROP_COUNT = 11;
const COLUMNS = 8;

/** Индексы кадров в атласе. */
export const groundFrame = (g: Ground, variant: number): number => g * GROUND_VARIANTS + (variant % GROUND_VARIANTS);
const PROP_BASE = GROUND_COUNT * GROUND_VARIANTS;
/** Кадр объекта; для Prop.None — -1 (пусто). */
export const propFrame = (p: Prop): number => (p === Prop.None ? -1 : PROP_BASE + p - 1);
export const FOG_BLACK = PROP_BASE + PROP_COUNT - 1;
export const FOG_DIM = FOG_BLACK + 1;
/**
 * Провалы рисуются с учётом соседей: 16 кадров по маске сторон, где рядом НЕ провал
 * (бит 1 — север, 2 — восток, 4 — юг, 8 — запад). Так видна кромка, обрыв и глубина.
 */
const CHASM_BASE = FOG_DIM + 1;
export const CHASM_N = 1;
export const CHASM_E = 2;
export const CHASM_S = 4;
export const CHASM_W = 8;
export const chasmFrame = (openMask: number): number => CHASM_BASE + (openMask & 15);
const FRAME_COUNT = CHASM_BASE + 16;

type Ctx = CanvasRenderingContext2D;
const S = TILE_SIZE;

function px(ctx: Ctx, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 1, 1);
}

function fill(ctx: Ctx, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, S, S);
}

/** Россыпь точек случайными цветами из списка. */
function speckle(ctx: Ctx, rng: Rng, colors: string[], count: number): void {
  for (let i = 0; i < count; i++) px(ctx, rng.int(0, S - 1), rng.int(0, S - 1), rng.pick(colors));
}

/** Неровный эллипс с освещением сверху-слева: светлый / основной / тёмный тон. */
function blob(
  ctx: Ctx,
  rng: Rng,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  [light, base, dark]: [string, string, string],
): void {
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - cy) / ry;
      const d = nx * nx + ny * ny;
      if (d > 1 + (rng.next() - 0.5) * 0.25) continue;
      const shade = nx + ny; // свет сверху-слева
      px(ctx, x, y, shade < -0.6 ? light : shade > 0.5 || d > 0.8 ? dark : base);
    }
  }
}

function crackLine(ctx: Ctx, rng: Rng, color: string, steps: number): void {
  let x = rng.int(0, S - 1);
  let y = rng.int(0, S - 1);
  for (let i = 0; i < steps; i++) {
    px(ctx, x, y, color);
    x = Phaser.Math.Clamp(x + rng.int(-1, 1), 0, S - 1);
    y = Phaser.Math.Clamp(y + rng.pick([-1, 1]), 0, S - 1);
  }
}

function drawGround(ctx: Ctx, g: Ground, rng: Rng): void {
  switch (g) {
    case Ground.Sand:
      fill(ctx, '#b0905a');
      speckle(ctx, rng, ['#a08050', '#c0a068', '#9a7a48'], 22);
      break;
    case Ground.Dirt:
      fill(ctx, '#7a5c3c');
      speckle(ctx, rng, ['#6a4e32', '#8a6a46', '#5e452c'], 26);
      break;
    case Ground.CrackedEarth:
      fill(ctx, '#9c7c50');
      speckle(ctx, rng, ['#8e6e46', '#aa8a5c'], 12);
      crackLine(ctx, rng, '#5c4430', 9);
      crackLine(ctx, rng, '#5c4430', 6);
      break;
    case Ground.Asphalt:
      fill(ctx, '#4a4642');
      speckle(ctx, rng, ['#3e3a37', '#56524c', '#423e3a'], 30);
      if (rng.chance(0.5)) crackLine(ctx, rng, '#2e2b28', 7);
      if (rng.chance(0.35)) {
        ctx.fillStyle = '#8c7c48'; // выцветшая разметка
        ctx.fillRect(7, rng.int(1, 6), 2, 5);
      }
      break;
    case Ground.Rubble:
      fill(ctx, '#6e6256');
      for (let i = 0; i < 7; i++) {
        const x = rng.int(0, S - 3);
        const y = rng.int(0, S - 3);
        ctx.fillStyle = rng.pick(['#8a8278', '#9a9286', '#5a524a']);
        ctx.fillRect(x, y, rng.int(1, 3), rng.int(1, 2));
      }
      speckle(ctx, rng, ['#5e544a', '#7e7468'], 14);
      break;
    case Ground.ToxicPuddle:
      fill(ctx, '#a08a52');
      speckle(ctx, rng, ['#927c4a'], 10);
      blob(ctx, rng, 8 + rng.int(-1, 1), 8 + rng.int(-1, 1), 6.5, 5, ['#a8c050', '#7e9a3a', '#5a7028']);
      px(ctx, rng.int(5, 7), rng.int(5, 7), '#d0e078');
      break;
    case Ground.Chasm:
      fill(ctx, '#181310');
      speckle(ctx, rng, ['#221b16', '#120e0c'], 20);
      break;
  }
}

/**
 * Провал с видом сверху: тёмная глубина, на северной стороне — освещённая стена обрыва со слоями
 * грунта, на остальных — неровная осыпающаяся кромка и тень под ней.
 */
function drawChasm(ctx: Ctx, open: number, rng: Rng): void {
  // глубина: чем дальше от северного края, тем темнее
  for (let y = 0; y < S; y++) {
    const t = y / (S - 1);
    ctx.fillStyle = t < 0.35 ? '#2a1e16' : t < 0.7 ? '#1c140f' : '#120d0a';
    ctx.fillRect(0, y, S, 1);
  }
  speckle(ctx, rng, ['#30231a', '#0c0907', '#241a13'], 14);

  if (open & CHASM_N) {
    // стена обрыва: слои грунта, сверху светлая кромка
    const wall = ['#b39466', '#8a6a44', '#6e5034', '#5a4029', '#47321f', '#35261a'];
    for (let x = 0; x < S; x++) {
      const jag = rng.int(0, 1);
      for (let y = 0; y < wall.length + jag; y++) px(ctx, x, y, wall[Math.min(y, wall.length - 1)]!);
    }
    for (let i = 0; i < 5; i++) px(ctx, rng.int(0, S - 1), rng.int(2, 5), '#3a2a1c'); // камешки в стене
  }
  if (open & CHASM_S) {
    // южная кромка нависает: полоса земли и густая тень под ней
    for (let x = 0; x < S; x++) {
      const lip = 2 + rng.int(0, 1);
      for (let y = S - lip; y < S; y++) px(ctx, x, y, y === S - lip ? '#7c6446' : '#9c7f52');
      px(ctx, x, S - lip - 1, '#080605');
    }
  }
  const side = (x0: number, dir: 1 | -1) => {
    for (let y = 0; y < S; y++) {
      const w = 1 + rng.int(0, 1);
      for (let k = 0; k < w; k++) px(ctx, x0 + dir * k, y, k === w - 1 ? '#7c6446' : '#9c7f52');
      px(ctx, x0 + dir * w, y, '#0c0907');
    }
  };
  if (open & CHASM_W) side(0, 1);
  if (open & CHASM_E) side(S - 1, -1);
}

function drawProp(ctx: Ctx, p: Prop, rng: Rng): void {
  switch (p) {
    case Prop.None:
      break;
    case Prop.Rock:
      blob(ctx, rng, 8, 9, 5, 4, ['#a09684', '#7c7264', '#50483e']);
      break;
    case Prop.BigRock:
      blob(ctx, rng, 8, 8, 7.5, 7, ['#9a907e', '#746a5c', '#4a4238']);
      crackLine(ctx, rng, '#3e372f', 5);
      break;
    case Prop.DeadTree: {
      ctx.fillStyle = '#3e2e20';
      ctx.fillRect(7, 6, 2, 9);
      const branches: [number, number][] = [
        [6, 5], [5, 4], [4, 3], [9, 5], [10, 4], [11, 3], [11, 2], [7, 4], [7, 3], [8, 2], [8, 1], [5, 6], [4, 6], [10, 7], [11, 7],
      ];
      for (const [x, y] of branches) px(ctx, x, y, '#4e3a28');
      px(ctx, 6, 14, '#2a2018');
      px(ctx, 9, 14, '#2a2018');
      break;
    }
    case Prop.Bush:
      blob(ctx, rng, 8, 9, 6, 5, ['#8a9450', '#6a7640', '#4a5430']);
      speckle(ctx, rng, ['#9aa060'], 3);
      break;
    case Prop.CarWreck:
      ctx.fillStyle = '#2a201a'; // тень
      ctx.fillRect(1, 4, 15, 10);
      ctx.fillStyle = '#7e4426';
      ctx.fillRect(0, 3, 15, 10);
      ctx.fillStyle = '#9a5a30';
      ctx.fillRect(1, 3, 13, 2);
      ctx.fillStyle = '#2c3434'; // стёкла
      ctx.fillRect(4, 5, 3, 6);
      ctx.fillRect(9, 5, 2, 6);
      ctx.fillStyle = '#5a5048';
      ctx.fillRect(7, 5, 2, 6);
      speckle(ctx, rng, ['#5e3220', '#b06a38'], 8);
      px(ctx, 0, 4, '#c8b060');
      px(ctx, 0, 11, '#c8b060');
      break;
    case Prop.Barrel:
      ctx.fillStyle = '#5a3a1e';
      ctx.fillRect(4, 3, 8, 11);
      ctx.fillStyle = '#9a5a2a';
      ctx.fillRect(5, 3, 6, 11);
      ctx.fillStyle = '#b87038';
      ctx.fillRect(5, 3, 2, 11);
      ctx.fillStyle = '#4a2e18';
      ctx.fillRect(4, 6, 8, 1);
      ctx.fillRect(4, 10, 8, 1);
      ctx.fillStyle = '#c8b048'; // знак опасности
      ctx.fillRect(8, 8, 2, 1);
      break;
    case Prop.ConcreteWall:
      fill(ctx, '#7e7a74');
      ctx.fillStyle = '#5e5a54';
      ctx.fillRect(0, 7, S, 1);
      ctx.fillRect(0, 15, S, 1);
      ctx.fillRect(5, 0, 1, 7);
      ctx.fillRect(11, 8, 1, 7);
      ctx.fillStyle = '#96928a';
      ctx.fillRect(0, 0, S, 1);
      ctx.fillRect(0, 8, S, 1);
      speckle(ctx, rng, ['#6a665e', '#8a867e'], 14);
      crackLine(ctx, rng, '#4a4640', 4);
      break;
    case Prop.Debris:
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = rng.pick(['#5a524a', '#7a6a58', '#8a4a2a', '#6a6460']);
        ctx.fillRect(rng.int(1, 13), rng.int(1, 13), rng.int(1, 3), rng.int(1, 2));
      }
      break;
    case Prop.Bones:
      for (const [x, y] of [[4, 8], [5, 8], [6, 8], [7, 8], [8, 8], [3, 7], [3, 9], [9, 7], [9, 9]] as const) {
        px(ctx, x, y, '#d6ccb2');
      }
      blob(ctx, rng, 11.5, 5.5, 2.2, 2, ['#e8e0c8', '#cfc4a8', '#a89c80']);
      px(ctx, 11, 5, '#3a3028');
      break;
    case Prop.Crate:
      ctx.fillStyle = '#4e3a22';
      ctx.fillRect(2, 2, 12, 12);
      ctx.fillStyle = '#8a6a3a';
      ctx.fillRect(3, 3, 10, 10);
      ctx.fillStyle = '#6e5230';
      ctx.fillRect(3, 6, 10, 1);
      ctx.fillRect(3, 9, 10, 1);
      for (let i = 0; i < 10; i++) px(ctx, 3 + i, 3 + i, '#5a4228');
      break;
  }
}

function drawPlayer(ctx: Ctx): void {
  // Странник в капюшоне и плаще, вид сверху-спереди.
  const rows = [
    '................',
    '.....HHHHHH.....',
    '....HHhhhhHH....',
    '....HhFFFFhH....',
    '....HhFeFeFH....',
    '....HHFFFFHH....',
    '...BBCCCCCCBB...',
    '..BBCcCCCCcCBB..',
    '..BbCcCSSCcCbB..',
    '..BbCcCCCCcCbB..',
    '...bCcCCCCcCb...',
    '....CcCCCCcC....',
    '....CC.CC.CC....',
    '....LL....LL....',
    '....KK....KK....',
    '................',
  ];
  const colors: Record<string, string> = {
    H: '#4a3e30',
    h: '#5e4e3a',
    F: '#c89a72',
    e: '#1e1a16',
    C: '#7a6a42',
    c: '#665838',
    S: '#c8a040',
    B: '#5a4a32',
    b: '#3e3224',
    L: '#3a3a36',
    K: '#2a2420',
  };
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      const color = colors[ch];
      if (color) px(ctx, x, y, color);
    }),
  );
}

function drawMarker(ctx: Ctx): void {
  const c = '#e8c060';
  for (let i = 0; i < 4; i++) {
    px(ctx, i, 0, c);
    px(ctx, 0, i, c);
    px(ctx, S - 1 - i, 0, c);
    px(ctx, S - 1, i, c);
    px(ctx, i, S - 1, c);
    px(ctx, 0, S - 1 - i, c);
    px(ctx, S - 1 - i, S - 1, c);
    px(ctx, S - 1, S - 1 - i, c);
  }
  ctx.fillStyle = c;
  ctx.fillRect(7, 7, 2, 2);
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas недоступен');
  ctx.imageSmoothingEnabled = false;
  return [canvas, ctx];
}

/** Копирует тайл в атлас и дублирует его края в отступы. */
function blitExtruded(atlas: Ctx, tile: HTMLCanvasElement, x: number, y: number): void {
  atlas.drawImage(tile, x, y);
  atlas.drawImage(tile, 0, 0, S, 1, x, y - 1, S, 1);
  atlas.drawImage(tile, 0, S - 1, S, 1, x, y + S, S, 1);
  atlas.drawImage(tile, 0, 0, 1, S, x - 1, y, 1, S);
  atlas.drawImage(tile, S - 1, 0, 1, S, x + S, y, 1, S);
  atlas.drawImage(tile, 0, 0, 1, 1, x - 1, y - 1, 1, 1);
  atlas.drawImage(tile, S - 1, 0, 1, 1, x + S, y - 1, 1, 1);
  atlas.drawImage(tile, 0, S - 1, 1, 1, x - 1, y + S, 1, 1);
  atlas.drawImage(tile, S - 1, S - 1, 1, 1, x + S, y + S, 1, 1);
}

/** Тёмная обводка непрозрачных пикселей — процедурные объекты в одном стиле с листом CobraLad. */
function outline(ctx: Ctx, color = '#2c2226'): void {
  const img = ctx.getImageData(0, 0, S, S);
  const a = (x: number, y: number) => (x < 0 || y < 0 || x >= S || y >= S ? 0 : img.data[(y * S + x) * 4 + 3]!);
  const edge: [number, number][] = [];
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      if (a(x, y) === 0 && (a(x - 1, y) || a(x + 1, y) || a(x, y - 1) || a(x, y + 1))) edge.push([x, y]);
    }
  }
  for (const [x, y] of edge) px(ctx, x, y, color);
}

/** Исходное изображение листа, если он загрузился. */
function sheetImage(scene: Phaser.Scene, key: string): CanvasImageSource | null {
  if (!scene.textures.exists(key)) return null;
  return scene.textures.get(key).getSourceImage() as CanvasImageSource;
}

/**
 * Приглушение палитры листа при отрисовке (spec 12: охра, ржавчина, выцветший зелёный).
 * saturation — доля исходной насыщенности, brightness — множитель яркости,
 * warm — подмешивание охристого тона (0…1). Файлы листов не меняются.
 */
interface Tint {
  saturation: number;
  brightness: number;
  warm: number;
}
const WARM = [176, 144, 90] as const; // охра, как песок процедурной земли
const SHEET_TINT: Record<string, Tint> = {
  [COBRALAD_KEY]: { saturation: 0.55, brightness: 0.92, warm: 0.12 },
  [ROADS_KEY]: { saturation: 0.8, brightness: 0.72, warm: 0.08 },
  // свой лист нарисован в палитре CobraLad, поэтому приглушается так же
  [ACTORS_KEY]: { saturation: 0.55, brightness: 0.92, warm: 0.12 },
};

function applyTint(ctx: Ctx, w: number, h: number, t: Tint): void {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const r = d[i]!;
    const g = d[i + 1]!;
    const b = d[i + 2]!;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const ch = [r, g, b].map((v, k) => {
      const desat = lum + (v - lum) * t.saturation;
      const warm = desat * (1 - t.warm) + (WARM[k]! * lum) / 160 * t.warm;
      return Math.max(0, Math.min(255, Math.round(warm * t.brightness)));
    });
    d[i] = ch[0]!;
    d[i + 1] = ch[1]!;
    d[i + 2] = ch[2]!;
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * Женский вариант героя: у листа нет отдельного кадра, поэтому сдвигаем оттенок «одежды» (всё, кроме
 * тёплых тонов кожи и тёмных контуров) в сторону бордового/пурпурного и чуть светлим.
 */
function recolorClothes(ctx: Ctx, w: number, h: number): void {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const r = d[i]!;
    const g = d[i + 1]!;
    const b = d[i + 2]!;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (max < 40 || max - min < 18) continue; // контур и серые детали
    const warmSkin = r >= g && g >= b && r - b < 110 && g - b > 6; // охра/кожа
    if (warmSkin && r > 120) continue;
    // повернуть каналы: тёмно-красно-фиолетовая одежда
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    d[i] = Math.min(255, Math.round(lum * 1.15 + 38));
    d[i + 1] = Math.round(lum * 0.55);
    d[i + 2] = Math.min(255, Math.round(lum * 0.95 + 20));
  }
  ctx.putImageData(img, 0, 0);
}

function drawCrop(ctx: Ctx, img: CanvasImageSource, c: Crop): void {
  ctx.drawImage(img, c.x, c.y, c.w, c.h, 0, 0, c.w, c.h);
  const tint = SHEET_TINT[c.sheet];
  if (tint) applyTint(ctx, c.w, c.h, tint);
}

/** Есть ли спрайты машин (лист CobraLad загрузился). Иначе CarWreck рисуется тайлом. */
export function hasCarSprites(scene: Phaser.Scene): boolean {
  return scene.textures.exists(CAR_V_KEY);
}

/** Создаёт текстуры тайлсета, игрока, машин и маркера цели (один раз на игру). */
export function ensureMapTextures(scene: Phaser.Scene): void {
  const textures = scene.textures;
  if (textures.exists(TILESET_KEY)) return;

  const sheet = (key: string) => sheetImage(scene, key);
  const pitch = S + TILE_SPACING;
  const rows = Math.ceil(FRAME_COUNT / COLUMNS);
  const [atlas, actx] = makeCanvas(TILE_MARGIN * 2 + COLUMNS * pitch - TILE_SPACING, TILE_MARGIN * 2 + rows * pitch - TILE_SPACING);
  const [tile, tctx] = makeCanvas(S, S);
  const rng = new Rng(0x5eed_d057);

  const put = (frame: number, draw: (ctx: Ctx) => void) => {
    tctx.clearRect(0, 0, S, S);
    draw(tctx);
    const col = frame % COLUMNS;
    const row = Math.floor(frame / COLUMNS);
    blitExtruded(actx, tile, TILE_MARGIN + col * pitch, TILE_MARGIN + row * pitch);
  };
  /** Кадр из листа, если он есть, иначе процедурный. */
  const putFrom = (frame: number, crop: Crop | undefined, fallback: (ctx: Ctx) => void) => {
    const img = crop && sheet(crop.sheet);
    put(frame, img && crop ? (ctx) => drawCrop(ctx, img, crop) : fallback);
  };

  for (let g = 0 as Ground; g < GROUND_COUNT; g++) {
    for (let v = 0; v < GROUND_VARIANTS; v++) {
      const crop = g === Ground.Asphalt ? ASPHALT_CROPS[v] : undefined;
      putFrom(groundFrame(g, v), crop, (ctx) => drawGround(ctx, g, rng));
    }
  }
  for (let p = 1 as Prop; p < PROP_COUNT; p++) {
    putFrom(propFrame(p), PROP_CROPS[p], (ctx) => {
      drawProp(ctx, p, rng);
      if (p !== Prop.ConcreteWall) outline(ctx); // стена — сплошной тайл, ей контур не нужен
    });
  }
  put(FOG_BLACK, (ctx) => fill(ctx, '#000000'));
  put(FOG_DIM, (ctx) => fill(ctx, 'rgba(0,0,0,0.55)'));
  for (let m = 0; m < 16; m++) put(chasmFrame(m), (ctx) => drawChasm(ctx, m, rng));
  textures.addCanvas(TILESET_KEY, atlas);

  const [player, pctx] = makeCanvas(S, S);
  const cob = sheet(COBRALAD_KEY);
  if (cob) drawCrop(pctx, cob, PLAYER_CROP);
  else drawPlayer(pctx);
  textures.addCanvas(PLAYER_KEY, player);
  const [playerF, pfctx] = makeCanvas(S, S);
  const actors = sheet(ACTORS_KEY);
  const heroF = ACTOR_FRAMES['hero-f'];
  if (actors && heroF) drawCrop(pfctx, actors, { sheet: ACTORS_KEY, ...heroF });
  else {
    pfctx.drawImage(player, 0, 0);
    recolorClothes(pfctx, S, S);
  }
  textures.addCanvas(PLAYER_F_KEY, playerF);

  if (cob) {
    CAR_H_CROPS.forEach((crop, i) => {
      const [car, cctx] = makeCanvas(crop.w, crop.h);
      drawCrop(cctx, cob, crop);
      textures.addCanvas(CAR_H_KEYS[i]!, car);
    });
    const [car, cctx] = makeCanvas(CAR_V_CROP.w, CAR_V_CROP.h);
    drawCrop(cctx, cob, CAR_V_CROP);
    textures.addCanvas(CAR_V_KEY, car);
  }

  const [marker, mctx] = makeCanvas(S, S);
  drawMarker(mctx);
  textures.addCanvas(MARKER_KEY, marker);
}

/** Кадр из листа CobraLad или своего листа персонажей (координаты в пикселях листа). */
export interface SheetCrop {
  x: number;
  y: number;
  w?: number;
  h?: number;
  /** 'actors' — свой лист `assets/sprites/actors.png`; иначе CobraLad. */
  sheet?: 'actors';
}

/**
 * Текстура спрайта из листа CobraLad или своего листа actors с тем же тинтом, что у тайлов (враги, трупы).
 * Если лист не загрузился или кадра нет — процедурная фигура цвета `fallbackColor`.
 * Возвращает ключ текстуры; повторный вызов с тем же ключом ничего не делает.
 */
export function ensureSheetSprite(scene: Phaser.Scene, key: string, crop: SheetCrop | undefined, fallbackColor = '#8a4a3a'): string {
  if (scene.textures.exists(key)) return key;
  const sheetKey = crop?.sheet === 'actors' ? ACTORS_KEY : COBRALAD_KEY;
  const src = sheetImage(scene, sheetKey);
  if (src && crop) {
    const c: Crop = { sheet: sheetKey, x: crop.x, y: crop.y, w: crop.w ?? TILE_SIZE, h: crop.h ?? TILE_SIZE };
    const [canvas, ctx] = makeCanvas(c.w, c.h);
    drawCrop(ctx, src, c);
    scene.textures.addCanvas(key, canvas);
    return key;
  }
  const [canvas, ctx] = makeCanvas(S, S);
  drawEnemyStub(ctx, fallbackColor);
  outline(ctx);
  scene.textures.addCanvas(key, canvas);
  return key;
}

/** Заглушка врага: фигура в плаще с тёмным лицом. */
function drawEnemyStub(ctx: Ctx, body: string): void {
  const rows = [
    '................',
    '................',
    '......HHHH......',
    '.....HFFFFH.....',
    '.....HFeeFH.....',
    '......FFFF......',
    '....BBBBBBBB....',
    '...BBbBBBBbBB...',
    '...BbbBBBBbbB...',
    '...F.bBBBBb.F...',
    '.....bBBBBb.....',
    '.....BB..BB.....',
    '.....LL..LL.....',
    '.....LL..LL.....',
    '.....KK..KK.....',
    '................',
  ];
  const colors: Record<string, string> = { H: '#3a2e26', F: '#a87e5e', e: '#d03020', B: body, b: '#3e2a22', L: '#383430', K: '#221c18' };
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      const color = colors[ch];
      if (color) px(ctx, x, y, color);
    }),
  );
}
