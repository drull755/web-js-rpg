// Растровые помощники для пиксель-арта: буфер RGBA, рисование ASCII-шаблонов палитрой, автоконтур.
import fs from 'node:fs';
import path from 'node:path';
import { encodePng, upscale } from './png.mjs';

/** Цвет контура, как в листе CobraLad. */
export const OUTLINE = '#2b1114';

export function hex(c) {
  const v = c.replace('#', '');
  const n = parseInt(v.length === 3 ? [...v].map((ch) => ch + ch).join('') : v.slice(0, 6), 16);
  const a = v.length === 8 ? parseInt(v.slice(6), 16) : 255;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
}

export class Img {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.data = new Uint8Array(w * h * 4);
  }
  get(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return [0, 0, 0, 0];
    const i = (y * this.w + x) * 4;
    return [...this.data.subarray(i, i + 4)];
  }
  alpha(x, y) {
    return this.get(x, y)[3];
  }
  set(x, y, c) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || !c) return;
    const rgba = typeof c === 'string' ? hex(c) : c;
    const i = (y * this.w + x) * 4;
    if (rgba[3] === 255 || this.data[i + 3] === 0) this.data.set(rgba, i);
    else {
      const a = rgba[3] / 255;
      for (let k = 0; k < 3; k++) this.data[i + k] = Math.round(rgba[k] * a + this.data[i + k] * (1 - a));
      this.data[i + 3] = Math.max(this.data[i + 3], rgba[3]);
    }
  }
  /** Копия в `dst` со сдвигом. */
  blitTo(dst, ox, oy) {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const c = this.get(x, y);
        if (c[3]) dst.set(ox + x, oy + y, c);
      }
  }
  save(file, scale = 1) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const d = scale === 1 ? this.data : upscale(this.w, this.h, this.data, scale);
    fs.writeFileSync(file, encodePng(this.w * scale, this.h * scale, d));
  }
}

/**
 * Рисует ASCII-шаблон: каждая строка — ряд пикселей, символ → цвет из `pal` ('.' и пробел — пусто).
 * Шаблон центрируется в кадре w×h (сдвиг можно задать ox/oy).
 */
export function drawAscii(img, rows, pal, { ox, oy, w = img.w, h = img.h } = {}) {
  const rw = Math.max(...rows.map((r) => r.length));
  const x0 = ox ?? Math.floor((w - rw) / 2);
  const y0 = oy ?? Math.floor((h - rows.length) / 2);
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === '.' || ch === ' ') return;
      const c = pal[ch];
      if (c === undefined) throw new Error(`нет цвета для «${ch}» в шаблоне: ${row}`);
      if (c) img.set(x0 + x, y0 + y, c);
    }),
  );
}

/** Автоконтур: прозрачный пиксель рядом (по 4 сторонам) с непрозрачным становится цветом контура. */
export function outline(img, color = OUTLINE, diagonal = false) {
  const add = [];
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++) {
      if (img.alpha(x, y)) continue;
      const n = [
        [1, 0], [-1, 0], [0, 1], [0, -1],
        ...(diagonal ? [[1, 1], [-1, 1], [1, -1], [-1, -1]] : []),
      ].some(([dx, dy]) => img.alpha(x + dx, y + dy) > 128);
      if (n) add.push([x, y]);
    }
  for (const [x, y] of add) img.set(x, y, color);
}

/** Лист из кадров одинакового размера в сетке `cols` колонок. */
export function sheet(frames, size, cols) {
  const rows = Math.ceil(frames.length / cols);
  const out = new Img(cols * size, rows * size);
  frames.forEach((f, i) => f.blitTo(out, (i % cols) * size, Math.floor(i / cols) * size));
  return out;
}

// ── примитивы с освещением сверху-слева (для крупных кадров) ──

/** Прямоугольник: верх и левый край светлые, низ и правый тёмные. */
export function box(img, x, y, w, h, [l, m, d]) {
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const c = j === 0 || i === 0 ? l : j === h - 1 || i === w - 1 ? d : m;
      img.set(x + i, y + j, c);
    }
}

/** Эллипс с объёмом: свет сверху-слева, тень снизу-справа и по краю. */
export function ellipse(img, cx, cy, rx, ry, [l, m, d], { rim = 0.78 } = {}) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - cy) / ry;
      const dd = nx * nx + ny * ny;
      if (dd > 1) continue;
      const s = nx + ny;
      img.set(x, y, s < -0.7 && dd < 0.7 ? l : s > 0.55 || dd > rim ? d : m);
    }
}

/** Плоский эллипс одним цветом. */
export function disc(img, cx, cy, rx, ry, c) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - cy) / ry;
      if (nx * nx + ny * ny <= 1) img.set(x, y, c);
    }
}

/** Линия Брезенхэма. */
export function line(img, x0, y0, x1, y1, c, w = 1) {
  [x0, y0, x1, y1] = [x0, y0, x1, y1].map(Math.round);
  const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
  const dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    for (let a = 0; a < w; a++) for (let b = 0; b < w; b++) img.set(x0 + a, y0 + b, c);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

export function px(img, x, y, c) {
  img.set(x, y, c);
}

/** Зеркальная копия левой половины на правую (симметричные фигуры). */
export function mirrorX(img) {
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w >> 1; x++) {
      const c = img.get(x, y);
      if (c[3]) img.set(img.w - 1 - x, y, c);
    }
}
