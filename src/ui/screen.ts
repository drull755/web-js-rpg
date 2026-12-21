/** Общие куски «экрана» терминала: фон люминофора и статичная пустошь на нём. */
import Phaser from 'phaser';
import type { Rect } from './metal';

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

/**
 * Силуэт пустоши у нижнего края экрана: холмы, остовы зданий, столбы ЛЭП с провисшими проводами.
 * Линии одного цвета — как векторная картинка на старом мониторе.
 */
export function drawWasteland(g: Phaser.GameObjects.Graphics, r: Rect, color: number, seed = 42): void {
  const rnd = mulberry(seed);
  const baseY = r.y + r.h * 0.86;
  const hillsY = r.y + r.h * 0.74;

  // дальние холмы
  g.lineStyle(1, color, 0.7);
  g.beginPath();
  g.moveTo(r.x, hillsY + 10);
  for (let x = r.x; x <= r.x + r.w; x += 14) {
    const y = hillsY + Math.sin(x * 0.012) * 12 + Math.sin(x * 0.031 + 1.7) * 6 + rnd() * 3;
    g.lineTo(x, y);
  }
  g.strokePath();

  // руины: прямоугольные остовы с выбитыми окнами
  g.lineStyle(1, color, 0.9);
  const ruins = Math.max(3, Math.round(r.w / 160));
  for (let i = 0; i < ruins; i++) {
    const bw = 22 + rnd() * 40;
    const bh = 24 + rnd() * r.h * 0.16;
    const bx = r.x + r.w * (0.45 + (i / ruins) * 0.55) + rnd() * 20 - bw;
    const by = baseY - bh;
    g.beginPath();
    g.moveTo(bx, baseY);
    g.lineTo(bx, by + 6);
    g.lineTo(bx + bw * 0.4, by);
    g.lineTo(bx + bw * 0.55, by + 10 + rnd() * 10); // обломанный край
    g.lineTo(bx + bw, by + 4 + rnd() * 12);
    g.lineTo(bx + bw, baseY);
    g.strokePath();
    for (let wy = by + 14; wy < baseY - 8; wy += 12) {
      for (let wx = bx + 5; wx < bx + bw - 8; wx += 10) {
        if (rnd() < 0.6) g.strokeRect(wx, wy, 4, 5);
      }
    }
  }

  // столбы ЛЭП с проводами
  const poles = 4;
  let prev: [number, number] | undefined;
  for (let i = 0; i < poles; i++) {
    const px = r.x + r.w * (0.06 + i * 0.12);
    const ph = 40 - i * 7;
    const top = baseY - ph;
    g.lineBetween(px, baseY, px + (i === 2 ? 4 : 0), top);
    g.lineBetween(px - 7, top + 4, px + 7, top + 4);
    if (prev) {
      const [qx, qy] = prev;
      const curve = new Phaser.Curves.QuadraticBezier(
        new Phaser.Math.Vector2(qx, qy),
        new Phaser.Math.Vector2((qx + px) / 2, Math.max(qy, top) + 10),
        new Phaser.Math.Vector2(px, top + 4),
      );
      curve.draw(g, 12);
    }
    prev = [px, top + 4];
  }

  // земля с редкой штриховкой
  g.lineStyle(1, color, 1);
  g.lineBetween(r.x, baseY, r.x + r.w, baseY);
  g.lineStyle(1, color, 0.5);
  for (let i = 0; i < r.w / 9; i++) {
    const x = r.x + rnd() * r.w;
    const y = baseY + 4 + rnd() * (r.y + r.h - baseY - 6);
    g.lineBetween(x, y, x + 3 + rnd() * 8, y);
  }
}
