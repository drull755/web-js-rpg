#!/usr/bin/env node
// Атлас иконок предметов 16×16.
//   node tools/art/items.mjs            — собрать атлас, src/art/itemIcons.ts и проставить поле icon в content/items/*.json
//   node tools/art/items.mjs --preview F — ещё и увеличенный предпросмотр в файл F
// Выход: public/assets/icons/items.png, src/art/itemIcons.ts.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Img, drawAscii, outline, sheet, OUTLINE } from './raster.mjs';
import { SHAPES } from './iconShapes.mjs';
import { RAMPS, ACCENTS } from './palette.mjs';
import { DEFAULTS, ITEM_RECIPES, fallbackRecipe } from './itemRecipes.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ITEMS_DIR = path.join(ROOT, 'content/items');
const SIZE = 16;
const COLS = 16;
const HIGHLIGHT = '#fff8e8';

/** Разобрать рецепт и подставить значения по умолчанию. */
export function parseRecipe(r) {
  const parts = r.trim().split(/\s+/);
  const out = [parts[0]];
  for (let i = 0; i < DEFAULTS.length; i++) {
    const v = parts[i + 1];
    out.push(!v || v === '-' ? DEFAULTS[i] : v);
  }
  return out;
}

/** Ключ иконки: форма и гаммы через дефис, хвостовые значения по умолчанию опускаются. */
export function recipeKey(r) {
  const p = parseRecipe(r);
  let n = p.length;
  while (n > 1 && p[n - 1] === DEFAULTS[n - 2]) n--;
  return p.slice(0, n).join('-');
}

function accent(name) {
  if (ACCENTS[name]) return ACCENTS[name];
  if (RAMPS[name]) return RAMPS[name][1];
  throw new Error(`неизвестный акцент «${name}»`);
}

function ramp(name) {
  const r = RAMPS[name];
  if (!r) throw new Error(`неизвестная гамма «${name}»`);
  return r;
}

export function renderIcon(r) {
  const [shape, p, s, t, x, y] = parseRecipe(r);
  const rows = SHAPES[shape];
  if (!rows) throw new Error(`нет формы «${shape}»`);
  const [p1, p2, p3] = ramp(p);
  const [s1, s2, s3] = ramp(s);
  const [t1, t2, t3] = ramp(t);
  const pal = { 1: p1, 2: p2, 3: p3, 4: s1, 5: s2, 6: s3, 7: t1, 8: t2, 9: t3, w: HIGHLIGHT, o: OUTLINE, x: accent(x), y: accent(y) };
  const img = new Img(SIZE, SIZE);
  drawAscii(img, rows, pal);
  outline(img);
  return img;
}

function readItems() {
  const files = fs.readdirSync(ITEMS_DIR).filter((f) => f.endsWith('.json')).sort();
  return files.map((f) => ({ file: path.join(ITEMS_DIR, f), items: JSON.parse(fs.readFileSync(path.join(ITEMS_DIR, f), 'utf8')) }));
}

/** Проставляет `"icon": key` у предмета в тексте JSON, сохраняя форматирование файла. */
function patchIcon(text, id, key) {
  const idRe = new RegExp(`"id":\\s*"${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`);
  const m = idRe.exec(text);
  if (!m) throw new Error(`не найден предмет ${id}`);
  const start = m.index;
  const nextId = text.indexOf('"id":', start + m[0].length);
  const end = nextId < 0 ? text.length : nextId;
  const body = text.slice(start, end);
  const iconRe = /"icon":\s*"[^"]*"/;
  let nb;
  if (iconRe.test(body)) nb = body.replace(iconRe, `"icon": "${key}"`);
  else {
    const kindRe = /("kind":\s*"[^"]*",)(\s*)/;
    if (!kindRe.test(body)) throw new Error(`у ${id} нет поля kind`);
    nb = body.replace(kindRe, (_all, kind, ws) => `${kind}${ws}"icon": "${key}",${ws}`);
  }
  return text.slice(0, start) + nb + text.slice(end);
}

function main() {
  const args = process.argv.slice(2);
  const previewAt = args.indexOf('--preview');
  const data = readItems();
  const frames = new Map(); // key → Img
  const assign = []; // [file, id, key]
  for (const { file, items } of data) {
    for (const it of items) {
      const recipe = ITEM_RECIPES[it.id] ?? fallbackRecipe(it);
      if (!ITEM_RECIPES[it.id]) console.warn(`нет рецепта для ${it.id}, по правилам: ${recipe}`);
      const key = recipeKey(recipe);
      if (!frames.has(key)) frames.set(key, renderIcon(recipe));
      assign.push([file, it.id, key]);
    }
  }
  const keys = [...frames.keys()].sort();
  const atlas = sheet(keys.map((k) => frames.get(k)), SIZE, COLS);
  atlas.save(path.join(ROOT, 'public/assets/icons/items.png'));

  const index = Object.fromEntries(keys.map((k, i) => [k, i]));
  const ts = `// Сгенерировано tools/art/items.mjs — не править вручную.
/** Атлас иконок предметов: public/assets/icons/items.png, кадры ${SIZE}×${SIZE}, ${COLS} в ряд. */
export const ITEM_ICON_SHEET = 'assets/icons/items.png';
export const ITEM_ICON_SIZE = ${SIZE};
/** Ключ иконки (поле \`icon\` предмета) → номер кадра. */
export const ITEM_ICON_FRAMES: Record<string, number> = ${JSON.stringify(index, null, 2)};
`;
  fs.mkdirSync(path.join(ROOT, 'src/art'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'src/art/itemIcons.ts'), ts);

  if (!args.includes('--no-patch')) {
    const byFile = new Map();
    for (const [file, id, key] of assign) {
      if (!byFile.has(file)) byFile.set(file, fs.readFileSync(file, 'utf8'));
      byFile.set(file, patchIcon(byFile.get(file), id, key));
    }
    for (const [file, text] of byFile) {
      JSON.parse(text); // проверка
      fs.writeFileSync(file, text);
    }
  }
  console.log(`предметов: ${assign.length}, уникальных иконок: ${keys.length}`);

  if (previewAt >= 0) {
    // предпросмотр: на тёмно-зелёном фоне терминала, ×4
    const bg = new Img(atlas.w, atlas.h);
    for (let i = 0; i < bg.w * bg.h; i++) bg.data.set([8, 28, 14, 255], i * 4);
    atlas.blitTo(bg, 0, 0);
    bg.save(args[previewAt + 1], 4);
  }
}

main();
