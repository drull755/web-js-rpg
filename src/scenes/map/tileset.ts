/**
 * Временный процедурный тайлсет 16×16 (canvas → текстура Phaser), пока нет готового пиксель-арта.
 * Приглушённая палитра (spec 12): охра, ржавчина, выцветший зелёный. Рисуется детерминированно
 * из фиксированного сида, так что картинка одна и та же при каждом запуске.
 *
 * Атлас: тайлы в сетке с отступом 1 px и промежутком 2 px; края каждого тайла продублированы
 * в отступ (extrude), чтобы при дробном зуме (DPR 1.5, 2.75…) между тайлами не было швов.
 */
import Phaser from 'phaser';
import { Rng } from '../../core/rng';
import { Ground, Prop, TILE_SIZE } from '../../worldgen/types';

export const TILESET_KEY = 'map-tiles';
export const PLAYER_KEY = 'map-player';
export const MARKER_KEY = 'map-marker';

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
const FRAME_COUNT = FOG_DIM + 1;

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

/** Создаёт текстуры тайлсета, игрока и маркера цели (один раз на игру). */
export function ensureMapTextures(scene: Phaser.Scene): void {
  const textures = scene.textures;
  if (textures.exists(TILESET_KEY)) return;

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

  for (let g = 0 as Ground; g < GROUND_COUNT; g++) {
    for (let v = 0; v < GROUND_VARIANTS; v++) put(groundFrame(g, v), (ctx) => drawGround(ctx, g, rng));
  }
  for (let p = 1 as Prop; p < PROP_COUNT; p++) put(propFrame(p), (ctx) => drawProp(ctx, p, rng));
  put(FOG_BLACK, (ctx) => fill(ctx, '#000000'));
  put(FOG_DIM, (ctx) => fill(ctx, 'rgba(0,0,0,0.55)'));
  textures.addCanvas(TILESET_KEY, atlas);

  const [player, pctx] = makeCanvas(S, S);
  drawPlayer(pctx);
  textures.addCanvas(PLAYER_KEY, player);

  const [marker, mctx] = makeCanvas(S, S);
  drawMarker(mctx);
  textures.addCanvas(MARKER_KEY, marker);
}
