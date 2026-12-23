/**
 * Линия огня (spec 6.4): Брезенхэм по клеткам от стрелка до цели. Чистый TS, без Phaser.
 *
 * - Линия взаимна: кто простреливает цель, того простреливает и она.
 * - Непрозрачные клетки (стены, крупные валуны, остовы машин) между стрелком и целью блокируют выстрел.
 * - Укрытие считается по клеткам линии, соседним с целью (Чебышёв 1, не считая клеток стрелка и цели):
 *   берётся максимальное `coverAt`. Бочка в двух шагах перед целью укрывает, бочка у стрелка — нет.
 * - Существа на линии пулю не ловят (spec 6.4 [решить]) — это решает движок, а не линия.
 */
import type { CombatMap } from './combat/types';
import type { Point } from '../worldgen/types';

/** Что линии нужно знать о карте. */
export type LineMap = Pick<CombatMap, 'isOpaque' | 'coverAt'>;

export interface LineOfFire {
  /** Нет непрозрачных клеток между стрелком и целью. */
  clear: boolean;
  /** Укрытие цели: 0 — нет, 1 — половинное, 2 — полное. */
  cover: 0 | 1 | 2;
  /** Клетки линии после стрелка до цели включительно. */
  cells: Point[];
}

/** Клетки отрезка по Брезенхэму без начальной клетки, до `to` включительно. */
export function bresenham(from: Point, to: Point): Point[] {
  const out: Point[] = [];
  let x = from.x;
  let y = from.y;
  const dx = Math.abs(to.x - x);
  const dy = -Math.abs(to.y - y);
  const sx = x < to.x ? 1 : -1;
  const sy = y < to.y ? 1 : -1;
  let err = dx + dy;
  while (x !== to.x || y !== to.y) {
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
    out.push({ x, y });
  }
  return out;
}

/** Расстояние в шагах по 8 направлениям (Чебышёв) — им меряются дальность и ОД. */
export function chebyshev(a: Point, b: Point): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/**
 * Линия взаимна: если A простреливает B, то и B простреливает A. Брезенхэм туда и обратно идёт через разные
 * клетки, поэтому у края стены прямая линия могла быть закрыта, а обратная открыта — берём любую открытую.
 */
export function lineOfFire(map: LineMap, from: Point, to: Point): LineOfFire {
  const direct = trace(map, bresenham(from, to), to);
  if (direct.clear) return direct;
  const back = trace(map, [...bresenham(to, from).slice(0, -1).reverse(), { x: to.x, y: to.y }], to);
  return back.clear ? back : direct;
}

function trace(map: LineMap, cells: Point[], to: Point): LineOfFire {
  let clear = true;
  let cover: 0 | 1 | 2 = 0;
  for (let i = 0; i < cells.length - 1; i++) {
    const c = cells[i] as Point;
    if (map.isOpaque(c.x, c.y)) {
      clear = false;
      break;
    }
    if (chebyshev(c, to) <= 1) {
      const cv = map.coverAt(c.x, c.y);
      if (cv > cover) cover = cv;
    }
  }
  return { clear, cover: clear ? cover : 0, cells };
}
