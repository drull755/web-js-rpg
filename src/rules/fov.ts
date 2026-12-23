/**
 * Поле зрения: рекурсивный shadowcasting (Björn Bergström) по 8 октантам, spec 4.5.
 * Чистый TS, без Phaser. Непрозрачность — `isOpaque` из контракта карты.
 *
 * Сами загораживающие клетки (стены, крупные валуны, остовы машин) видны, клетки за ними — нет.
 * Плюс все клетки, с которыми есть взаимная линия огня (`los.ts`).
 * Форма области — круг: клетка видна, если dx² + dy² ≤ r² + r (округлый, без «шипов» по осям).
 */
import { lineOfFire } from './los';
import { type MapData, type Point, inBounds, isOpaque } from '../worldgen/types';

export const DEFAULT_FOV_RADIUS = 10;

/** Множители преобразования координат октанта (xx, xy, yx, yy) для 8 октантов. */
const OCTANTS: readonly (readonly [number, number, number, number])[] = [
  [1, 0, 0, 1],
  [0, 1, 1, 0],
  [0, -1, 1, 0],
  [-1, 0, 0, 1],
  [-1, 0, 0, -1],
  [0, -1, -1, 0],
  [0, 1, -1, 0],
  [1, 0, 0, -1],
];

/**
 * Видимые из `origin` клетки. Возвращает маску размера width×height (1 — видно).
 * Можно передать `out` для переиспользования буфера: он будет очищен.
 */
export function computeFov(
  map: MapData,
  origin: Point,
  radius = DEFAULT_FOV_RADIUS,
  out?: Uint8Array,
): Uint8Array {
  const size = map.width * map.height;
  const visible = out && out.length === size ? out.fill(0) : new Uint8Array(size);
  if (!inBounds(map, origin.x, origin.y)) return visible;

  visible[origin.y * map.width + origin.x] = 1;
  const r2 = radius * radius + radius;
  for (const [xx, xy, yx, yy] of OCTANTS) {
    castLight(map, visible, origin.x, origin.y, 1, 1, 0, radius, r2, xx, xy, yx, yy);
  }
  revealLines(map, visible, origin, radius, r2);
  return visible;
}

/** Откуда можно выстрелить в наблюдателя, то ему и видно: иначе стрелок у края стены остаётся в тумане. */
function revealLines(map: MapData, visible: Uint8Array, o: Point, radius: number, r2: number): void {
  const lof = { isOpaque: (x: number, y: number) => isOpaque(map, x, y), coverAt: (): 0 => 0 };
  const x1 = Math.min(map.width - 1, o.x + radius);
  const y1 = Math.min(map.height - 1, o.y + radius);
  for (let y = Math.max(0, o.y - radius); y <= y1; y++)
    for (let x = Math.max(0, o.x - radius); x <= x1; x++) {
      const i = y * map.width + x;
      if (visible[i] || (x - o.x) ** 2 + (y - o.y) ** 2 > r2 || isOpaque(map, x, y)) continue;
      if (lineOfFire(lof, o, { x, y }).clear) visible[i] = 1;
    }
}

function castLight(
  map: MapData,
  visible: Uint8Array,
  cx: number,
  cy: number,
  row: number,
  startSlope: number,
  endSlope: number,
  radius: number,
  r2: number,
  xx: number,
  xy: number,
  yx: number,
  yy: number,
): void {
  if (startSlope < endSlope) return;
  let start = startSlope;
  let newStart = 0;

  for (let j = row; j <= radius; j++) {
    let blocked = false;
    const dy = -j;
    for (let dx = -j; dx <= 0; dx++) {
      const x = cx + dx * xx + dy * xy;
      const y = cy + dx * yx + dy * yy;
      const leftSlope = (dx - 0.5) / (dy + 0.5);
      const rightSlope = (dx + 0.5) / (dy - 0.5);
      if (start < rightSlope) continue;
      if (endSlope > leftSlope) break;

      if (dx * dx + dy * dy <= r2 && inBounds(map, x, y)) visible[y * map.width + x] = 1;

      const opaque = isOpaque(map, x, y);
      if (blocked) {
        if (opaque) {
          newStart = rightSlope;
        } else {
          blocked = false;
          start = newStart;
        }
      } else if (opaque && j < radius) {
        blocked = true;
        castLight(map, visible, cx, cy, j + 1, start, leftSlope, radius, r2, xx, xy, yx, yy);
        newStart = rightSlope;
      }
    }
    if (blocked) break;
  }
}
