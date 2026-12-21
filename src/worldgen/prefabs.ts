/**
 * Префабы зданий для руин (spec 4.3: «маленькие шаблоны 6×6…16×16»). Записаны ASCII-шаблонами,
 * разбираются один раз при загрузке модуля; при расстановке поворачиваются и отражаются.
 *
 * Символы:
 *   `#` стена        `.` пол           `+` дверной проём (пол, гарантированно свободен)
 *   `c` ящик         `b` бочка         `%` мусор          `&` кости
 *   `?` случайно: ящик, бочка, мусор или пусто
 *   ` ` вне здания (клетка не меняется)
 */
import { Rng } from '../core/rng';

export enum Cell {
  Outside = 0,
  Wall = 1,
  Floor = 2,
  Door = 3,
  Crate = 4,
  Barrel = 5,
  Debris = 6,
  Bones = 7,
  Random = 8,
}

export interface Prefab {
  name: string;
  w: number;
  h: number;
  cells: Cell[];
}

const CH: Record<string, Cell> = {
  ' ': Cell.Outside,
  '#': Cell.Wall,
  '.': Cell.Floor,
  '+': Cell.Door,
  c: Cell.Crate,
  b: Cell.Barrel,
  '%': Cell.Debris,
  '&': Cell.Bones,
  '?': Cell.Random,
};

const SOURCES: Record<string, string> = {
  // Будка / киоск.
  kiosk: `
######
#?..c#
#....#
#b...#
###+##`,
  // Гараж с широкими воротами.
  garage: `
########
#b....?#
#......#
#......#
#c.....#
##+++###`,
  // Маленький дом с двумя комнатами.
  house: `
#########
#c..#..?#
#...#...#
#...+...#
#...#..&#
##+######`,
  // Магазин: прилавок поперёк, склад сзади.
  shop: `
###########
#cc?#..?cc#
#...+.....#
#####.....#
#.........#
#.?.###.?.#
#.........#
#####+#####`,
  // Г-образный дом.
  lhouse: `
#######
#?...c#
#.....#
#.....######
#..........#
#?...#....?#
####+#######`,
  // Склад с рядами ящиков.
  warehouse: `
##############
#c.c.c..c.c.c#
#c.c.c..c.c.c#
#............+
#c.c.c..c.c.c#
#?...........#
#######++#####`,
  // Многоквартирный дом: коридор и комнаты.
  apartments: `
###############
#..?#.&.#..?..#
#...#...#.....#
#...#...#.....#
##+###+###+####
+.............+
##+###+###+####
#...#...#c...?#
#?..#..b#.....#
###############`,
  // Заправка: навес из колонн и будка.
  station: `
############
#?.c#......#
#...+......#
#####......#
#..........#
#.#..#..#..#
#..........#
#####++#####`,
  // Двор с П-образным зданием.
  courtyard: `
############
#c.?#..#?.c#
#...#..#...#
#.###..###.#
#..........#
#..........#
####++++####`,
  // Большой цех с колоннами.
  factory: `
################
#b.b..?...?..b.#
#..............#
#..#...##...#..#
#..............+
#?.....cc.....?#
#..............#
#..#...##...#..#
#..............#
#b.?........c.b#
#######++#######`,
  // Крошечная трансформаторная.
  booth: `
#####
#b?b#
#...#
##+##`,
};

function parse(name: string, src: string): Prefab {
  const rows = src.split('\n').filter((r) => r.length > 0);
  const w = Math.max(...rows.map((r) => r.length));
  const h = rows.length;
  const cells: Cell[] = [];
  for (const r of rows) {
    for (let x = 0; x < w; x++) {
      const c = CH[r[x] ?? ' '];
      if (c === undefined) throw new Error(`prefab ${name}: unknown char '${r[x]}'`);
      cells.push(c);
    }
  }
  return { name, w, h, cells };
}

export const PREFABS: readonly Prefab[] = Object.entries(SOURCES).map(([name, src]) => parse(name, src));

/** Поворот на 90°·`rot` по часовой и отражение по горизонтали (до поворота). */
export function transform(p: Prefab, rot: number, flip: boolean): Prefab {
  let w = p.w;
  let h = p.h;
  let cells = p.cells.slice();
  if (flip) {
    const out: Cell[] = new Array<Cell>(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = cells[y * w + (w - 1 - x)]!;
    cells = out;
  }
  for (let r = 0; r < (rot & 3); r++) {
    const nw = h;
    const nh = w;
    const out: Cell[] = new Array<Cell>(nw * nh);
    // (x, y) → (h-1-y, x)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[x * nw + (h - 1 - y)] = cells[y * w + x]!;
    cells = out;
    w = nw;
    h = nh;
  }
  return { name: p.name, w, h, cells };
}

/** Все повороты и отражения всех префабов (88 вариантов), считаются один раз. */
const VARIANTS: readonly Prefab[] = PREFABS.flatMap((p) =>
  [0, 1, 2, 3].flatMap((rot) => [transform(p, rot, false), transform(p, rot, true)]),
);

/**
 * Случайный вариант случайного префаба, влезающий в `maxW`×`maxH`, площадью не меньше `minArea`;
 * null — ни один не влез.
 */
export function pickPrefab(rng: Rng, maxW: number, maxH: number, minArea = 0): Prefab | null {
  const fits = VARIANTS.filter((v) => v.w <= maxW && v.h <= maxH && v.w * v.h >= minArea);
  return fits.length === 0 ? null : rng.pick(fits);
}
