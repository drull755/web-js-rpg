#!/usr/bin/env node
// Лист персонажей: героиня, новые враги 16×16 и боссы 32×32/48×48.
//   node tools/art/actors.mjs [--preview F]
// Выход: public/assets/sprites/actors.png и src/art/actorFrames.ts (ключ кадра → прямоугольник в листе).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Img, drawAscii, outline, OUTLINE } from './raster.mjs';
import { ACTORS16 } from './actors16.mjs';
import { BOSSES } from './bosses.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHEET_W = 256;

export function renderActor(a) {
  const size = a.size ?? 16;
  const img = new Img(size, size);
  if (a.draw) {
    a.draw(img);
    if (!a.noOutline) outline(img);
    return img;
  }
  const rows = a.rows;
  const rw = Math.max(...rows.map((r) => r.length));
  for (const r of rows) if (r.length !== rw) throw new Error(`${a.key}: строка длины ${r.length}, а не ${rw}: «${r}»`);
  const pal = { o: OUTLINE, k: '#000000', ...a.pal };
  // ноги на предпоследнем ряду, нижний — под контур
  drawAscii(img, rows, pal, { oy: size - 1 - rows.length });
  if (!a.noOutline) outline(img);
  return img;
}

function main() {
  const args = process.argv.slice(2);
  const all = [...ACTORS16, ...BOSSES];
  // полочная укладка: по убыванию высоты
  const sorted = [...all].sort((a, b) => (a.size ?? 16) - (b.size ?? 16));
  const frames = {};
  const placed = [];
  let x = 0;
  let y = 0;
  let shelf = 0;
  for (const a of sorted) {
    const s = a.size ?? 16;
    if (x + s > SHEET_W) {
      x = 0;
      y += shelf;
      shelf = 0;
    }
    placed.push([a, x, y]);
    frames[a.key] = { x, y, w: s, h: s };
    x += s;
    shelf = Math.max(shelf, s);
  }
  const out = new Img(SHEET_W, y + shelf);
  for (const [a, px, py] of placed) renderActor(a).blitTo(out, px, py);
  out.save(path.join(ROOT, 'public/assets/sprites/actors.png'));
  const ts = `// Сгенерировано tools/art/actors.mjs — не править вручную.
/** Лист своих кадров персонажей: public/assets/sprites/actors.png. */
export const ACTOR_SHEET = 'assets/sprites/actors.png';
/** Ключ кадра → прямоугольник в листе (пиксели). */
export const ACTOR_FRAMES: Record<string, { x: number; y: number; w: number; h: number }> = ${JSON.stringify(frames, null, 2)};
`;
  fs.mkdirSync(path.join(ROOT, 'src/art'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'src/art/actorFrames.ts'), ts);
  console.log(`кадров: ${all.length}, лист ${out.w}×${out.h}`);
  const pv = args.indexOf('--preview');
  if (pv >= 0) {
    const bg = new Img(out.w, out.h);
    for (let i = 0; i < bg.w * bg.h; i++) bg.data.set([150, 130, 100, 255], i * 4);
    out.blitTo(bg, 0, 0);
    bg.save(args[pv + 1], 5);
  }
}

main();
