/**
 * Ручные карты (M6): хабы и сюжетные места, нарисованные текстом. Формат — JSON в `content/maps/<id>.json`
 * с ASCII-слоями (по строке на ряд карты), см. content/maps/README.md:
 *
 *   ground  — символ → Ground (`.` песок, `,` земля, `=` асфальт …);
 *   objects — символ → Prop (`#` стена, `c` ящик …) или метка (`E` вход, `X` выход, буква NPC из `marks`).
 *
 * Метки NPC: `marks: { "M": "@elder_marta" }` — клетка, где стоит NPC (сама клетка остаётся проходимой).
 * `signs` — подписи на карте (вывески), `spawns` — нужен ли спавн врагов (по умолчанию нет).
 *
 * Результат — `MapData` по контракту src/worldgen/types.ts: карта неотличима от сгенерированной,
 * контейнеры (ящики, бочки) выводятся из объектов как обычно. Чистый TS, без Phaser.
 */
import { hashSeed } from '../core/rng';
import { checkConnectivity } from '../worldgen/grid';
import { Ground, Prop, isWalkable, type MapData, type Point } from '../worldgen/types';

/** Символы слоя ground по умолчанию. */
export const GROUND_LEGEND: Readonly<Record<string, Ground>> = {
  '.': Ground.Sand,
  ',': Ground.Dirt,
  ':': Ground.CrackedEarth,
  '=': Ground.Asphalt,
  '%': Ground.Rubble,
  '~': Ground.ToxicPuddle,
  w: Ground.Chasm,
};

/** Символы слоя objects по умолчанию (пробел и `.` — пусто). */
export const OBJECT_LEGEND: Readonly<Record<string, Prop>> = {
  ' ': Prop.None,
  '.': Prop.None,
  o: Prop.Rock,
  O: Prop.BigRock,
  T: Prop.DeadTree,
  '*': Prop.Bush,
  C: Prop.CarWreck,
  b: Prop.Barrel,
  '#': Prop.ConcreteWall,
  '+': Prop.Debris,
  x: Prop.Bones,
  c: Prop.Crate,
};

/** Встроенные метки слоя objects. */
export const MARK_ENTRANCE = 'E';
export const MARK_EXIT = 'X';

/** Подпись на карте (вывеска над домом). */
export interface MapSign {
  x: number;
  y: number;
  text: string;
  /** Английская подпись; нет — показывается `text`. */
  en?: string;
}

/** Файл ручной карты (content/maps/<id>.json). */
export interface HandmadeMapFile {
  id: string;
  width: number;
  height: number;
  ground: string[];
  objects: string[];
  /** Дополнительные символы ground/objects поверх стандартных: имя значения enum Ground/Prop. */
  legend?: { ground?: Record<string, keyof typeof Ground>; objects?: Record<string, keyof typeof Prop> };
  /** Символ слоя objects → `@npcId` (клетка NPC) или `entrance` / `exit`. */
  marks?: Record<string, string>;
  /** Земля под метками и пустыми клетками слоя objects берётся из ground — отдельно не задаётся. */
  signs?: MapSign[];
  /** Спавнить врагов по обычным правилам (по умолчанию — нет). */
  spawns?: boolean;
}

/** Разобранная ручная карта: MapData + то, чего в MapData нет. */
export interface HandmadeMap {
  map: MapData;
  /** npcId → клетка. */
  npcs: Record<string, Point>;
  signs: MapSign[];
  spawns: boolean;
}

/** Символ слоя objects, выпавший за легенду (ошибка в файле). */
export class HandmadeMapError extends Error {}

/** Разбор файла ручной карты; бросает HandmadeMapError с перечнем ошибок. Экспортирован для тестов. */
export function parseHandmadeMap(file: HandmadeMapFile): HandmadeMap {
  const errors: string[] = [];
  const { id, width: w, height: h } = file;
  const groundLegend: Record<string, Ground> = { ...GROUND_LEGEND };
  const objectLegend: Record<string, Prop> = { ...OBJECT_LEGEND };
  for (const [ch, name] of Object.entries(file.legend?.ground ?? {})) groundLegend[ch] = Ground[name];
  for (const [ch, name] of Object.entries(file.legend?.objects ?? {})) objectLegend[ch] = Prop[name];
  const marks: Record<string, string> = { [MARK_ENTRANCE]: 'entrance', [MARK_EXIT]: 'exit', ...(file.marks ?? {}) };

  if (file.ground.length !== h) errors.push(`ground: ${file.ground.length} строк вместо ${h}`);
  if (file.objects.length !== h) errors.push(`objects: ${file.objects.length} строк вместо ${h}`);

  const ground = new Uint8Array(w * h);
  const props = new Uint8Array(w * h);
  const npcs: Record<string, Point> = {};
  const exits: Point[] = [];
  let entrance: Point | undefined;

  for (let y = 0; y < h; y++) {
    const gRow = file.ground[y] ?? '';
    const oRow = file.objects[y] ?? '';
    if (gRow.length !== w) errors.push(`ground[${y}]: длина ${gRow.length} вместо ${w}`);
    if (oRow.length !== w) errors.push(`objects[${y}]: длина ${oRow.length} вместо ${w}`);
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const g = groundLegend[gRow[x] ?? '.'];
      if (g === undefined) errors.push(`ground (${x},${y}): неизвестный символ «${gRow[x]}»`);
      ground[i] = g ?? Ground.Sand;
      const ch = oRow[x] ?? ' ';
      const prop = objectLegend[ch];
      if (prop !== undefined) {
        props[i] = prop;
        continue;
      }
      const mark = marks[ch];
      if (mark === undefined) {
        errors.push(`objects (${x},${y}): неизвестный символ «${ch}»`);
        continue;
      }
      if (mark === 'entrance') {
        if (entrance) errors.push(`второй вход в (${x},${y})`);
        entrance = { x, y };
      } else if (mark === 'exit') exits.push({ x, y });
      else if (mark.startsWith('@')) {
        const npcId = mark.slice(1);
        if (npcs[npcId]) errors.push(`NPC ${npcId} отмечен дважды`);
        npcs[npcId] = { x, y };
      } else errors.push(`метка «${ch}»: неизвестное значение «${mark}»`);
    }
  }
  if (!entrance) errors.push('нет входа (E)');
  if (exits.length === 0) errors.push('нет выходов (X)');

  const map: MapData = {
    width: w,
    height: h,
    seed: hashSeed('handmade', id),
    kind: 'handmade',
    ground,
    props,
    entrance: entrance ?? { x: 0, y: 0 },
    exits,
  };
  if (errors.length === 0) {
    for (const p of [map.entrance, ...exits, ...Object.values(npcs)])
      if (!isWalkable(map, p.x, p.y)) errors.push(`клетка (${p.x},${p.y}) метки непроходима`);
    if (!checkConnectivity(map).exitsOk) errors.push('не все выходы достижимы от входа');
  }
  for (const s of file.signs ?? []) if (s.x < 0 || s.y < 0 || s.x >= w || s.y >= h) errors.push(`вывеска «${s.text}» вне карты`);
  if (errors.length > 0) throw new HandmadeMapError(`Ручная карта ${id}:\n- ${errors.slice(0, 20).join('\n- ')}`);
  return { map, npcs, signs: file.signs ?? [], spawns: !!file.spawns };
}

const files = import.meta.glob('../../content/maps/*.json', { eager: true, import: 'default' }) as Record<string, HandmadeMapFile>;
const byId = new Map<string, HandmadeMapFile>();
for (const f of Object.values(files)) byId.set(f.id, f);
const cache = new Map<string, HandmadeMap>();

/** Есть ли ручная карта с таким id. */
export function hasHandmadeMap(id: string): boolean {
  return byId.has(id);
}

export function handmadeMapIds(): string[] {
  return [...byId.keys()].sort();
}

/** Ручная карта целиком (с NPC и вывесками). Разбирается один раз; MapData каждый раз — свежая копия. */
export function loadHandmade(id: string): HandmadeMap {
  let hm = cache.get(id);
  if (!hm) {
    const file = byId.get(id);
    if (!file) throw new HandmadeMapError(`Нет ручной карты «${id}» в content/maps`);
    hm = parseHandmadeMap(file);
    cache.set(id, hm);
  }
  const m = hm.map;
  return {
    ...hm,
    map: { ...m, ground: m.ground.slice(), props: m.props.slice(), entrance: { ...m.entrance }, exits: m.exits.map((p) => ({ ...p })) },
  };
}

/** Ручная карта по контракту генераторов: MapData (копия — её можно менять). */
export function loadHandmadeMap(id: string): MapData {
  return loadHandmade(id).map;
}

/** Клетки NPC ручной карты (npcId → клетка); для неизвестной карты — пусто. */
export function handmadeNpcSpots(id: string): Record<string, Point> {
  if (!byId.has(id)) return {};
  return loadHandmade(id).npcs;
}
