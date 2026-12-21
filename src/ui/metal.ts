/**
 * Программная текстура «грубого железа» (spec 10.3): шлифованный металл, потёртости, ржавчина,
 * заклёпки, швы и утопленные окна. Рисуется 2D-canvas один раз на размер (при старте и повороте),
 * так что на кадр это одна картинка без лишних draw call.
 */
import Phaser from 'phaser';
import { getDpr } from '../platform/display';
import { METAL } from './theme';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MetalOptions {
  /** Сид потёртостей и ржавчины — одинаковый вид при каждом пересоздании. */
  seed?: number;
  /** Скругление углов корпуса, CSS px. */
  radius?: number;
  /** Заклёпки по периметру. */
  rivets?: boolean;
  /** Доля «ржавых» пятен, 0…1. */
  rust?: number;
  /** Вертикальные швы между секциями (x в CSS px). */
  seams?: number[];
  /** Утопленные окна (лог, индикаторы, экран КПК). */
  wells?: Rect[];
}

function mulberry(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function rivet(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath();
  ctx.arc(x + 1, y + 1.2, r + 0.6, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  g.addColorStop(0, METAL.highlight.css);
  g.addColorStop(0.5, METAL.rivet.css);
  g.addColorStop(1, METAL.dark.css);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** Утопленное окно: тёмная ниша с внутренней тенью сверху-слева и бликом фаски снизу-справа. */
export function paintWell(ctx: CanvasRenderingContext2D, rect: Rect, radius = 3): void {
  const { x, y, w, h } = rect;
  ctx.save();
  // фаска вокруг ниши
  roundRect(ctx, x - 2, y - 2, w + 4, h + 4, radius + 2);
  const bevel = ctx.createLinearGradient(x, y - 2, x, y + h + 2);
  bevel.addColorStop(0, 'rgba(0,0,0,0.6)');
  bevel.addColorStop(1, 'rgba(255,255,255,0.18)');
  ctx.fillStyle = bevel;
  ctx.fill();
  roundRect(ctx, x, y, w, h, radius);
  ctx.fillStyle = METAL.well.css;
  ctx.fill();
  ctx.clip();
  // внутренняя тень
  const shade = ctx.createLinearGradient(x, y, x, y + Math.min(14, h / 2));
  shade.addColorStop(0, 'rgba(0,0,0,0.85)');
  shade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = shade;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

/** Рисует металлическую пластину размером w×h (CSS px) в 2D-контекст. */
export function paintMetal(ctx: CanvasRenderingContext2D, w: number, h: number, opts: MetalOptions = {}): void {
  const rnd = mulberry(opts.seed ?? 7);
  const r = opts.radius ?? 0;

  ctx.save();
  roundRect(ctx, 0, 0, w, h, r);
  ctx.clip();

  // основа: вертикальный градиент
  const base = ctx.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, METAL.light.css);
  base.addColorStop(0.18, METAL.base.css);
  base.addColorStop(1, METAL.dark.css);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  // шлифовка: тонкие горизонтальные штрихи
  for (let i = 0, n = Math.round(h * 1.6); i < n; i++) {
    const y = rnd() * h;
    const light = rnd() < 0.5;
    ctx.fillStyle = light ? `rgba(255,255,255,${0.015 + rnd() * 0.035})` : `rgba(0,0,0,${0.03 + rnd() * 0.06})`;
    const x = rnd() * w * 0.6;
    ctx.fillRect(x, y, w * (0.2 + rnd() * 0.6), 1);
  }

  // ржавчина: пятна у краёв и разводы снизу
  const rustSpots = Math.round((opts.rust ?? 0.5) * (w * h) / 9000);
  for (let i = 0; i < rustSpots; i++) {
    const nearBottom = rnd() < 0.6;
    const x = rnd() * w;
    const y = nearBottom ? h - rnd() * h * 0.35 : rnd() * h;
    const rad = 6 + rnd() * 26;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, `rgba(122,59,26,${0.25 + rnd() * 0.3})`);
    g.addColorStop(0.6, 'rgba(90,45,20,0.12)');
    g.addColorStop(1, 'rgba(90,45,20,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    // крапины
    for (let k = 0; k < rad; k++) {
      ctx.fillStyle = rnd() < 0.5 ? METAL.rust.css : METAL.rustLight.css;
      ctx.globalAlpha = 0.2 + rnd() * 0.4;
      ctx.fillRect(x + (rnd() - 0.5) * rad * 1.6, y + (rnd() - 0.5) * rad * 1.6, 1 + rnd() * 1.5, 1 + rnd() * 1.5);
    }
    ctx.globalAlpha = 1;
  }

  // царапины
  ctx.lineWidth = 1;
  for (let i = 0, n = Math.round((w * h) / 4000); i < n; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const len = 6 + rnd() * 30;
    const a = (rnd() - 0.5) * 0.9;
    ctx.strokeStyle = `rgba(255,255,255,${0.05 + rnd() * 0.1})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }

  // швы между секциями
  for (const sx of opts.seams ?? []) {
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(Math.round(sx) - 1, 0, 2, h);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(Math.round(sx) + 1, 0, 1, h);
  }

  // фаска по периметру: светлый верх, тёмный низ
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(0, 0, w, 2);
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(0, h - 2, w, 2);
  ctx.restore();

  for (const well of opts.wells ?? []) paintWell(ctx, well);

  if (opts.rivets) {
    const inset = 7;
    const rr = 3.2;
    const pts: [number, number][] = [
      [inset, inset],
      [w - inset, inset],
      [inset, h - inset],
      [w - inset, h - inset],
    ];
    for (const sx of opts.seams ?? []) {
      pts.push([sx - inset, inset], [sx + inset, inset], [sx - inset, h - inset], [sx + inset, h - inset]);
    }
    for (const [px, py] of pts) rivet(ctx, px, py, rr);
  }
}

/**
 * Создаёт (или пересоздаёт) canvas-текстуру с металлом. Текстура в DPR раз крупнее CSS-размера,
 * поэтому картинку нужно показывать через `setDisplaySize(w, h)`.
 */
export function makeMetalTexture(scene: Phaser.Scene, key: string, w: number, h: number, opts: MetalOptions = {}): string {
  const dpr = getDpr();
  const tw = Math.max(1, Math.round(w * dpr));
  const th = Math.max(1, Math.round(h * dpr));
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.createCanvas(key, tw, th);
  if (!tex) return key;
  const ctx = tex.getContext();
  ctx.scale(dpr, dpr);
  paintMetal(ctx, w, h, opts);
  tex.refresh();
  tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
  return key;
}
