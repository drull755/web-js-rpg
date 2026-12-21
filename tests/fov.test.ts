import { describe, expect, it } from 'vitest';
import { DEFAULT_FOV_RADIUS, computeFov } from '../src/rules/fov';
import { Ground, type MapData, Prop } from '../src/worldgen/types';

/** Карта из ASCII: `.` песок, `#` бетонная стена, `~` провал, `r` камень (прозрачный), `@` песок. */
function mapFrom(rows: string[]): MapData {
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  const ground = new Uint8Array(width * height);
  const props = new Uint8Array(width * height);
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      const i = y * width + x;
      if (ch === '#') props[i] = Prop.ConcreteWall;
      if (ch === 'r') props[i] = Prop.Rock;
      if (ch === '~') ground[i] = Ground.Chasm;
    }),
  );
  return { width, height, seed: 0, kind: 'test', ground, props, entrance: { x: 0, y: 0 }, exits: [] };
}

const open = (w: number, h: number) => mapFrom(Array.from({ length: h }, () => '.'.repeat(w)));
const vis = (map: MapData, fov: Uint8Array, x: number, y: number) => fov[y * map.width + x] === 1;

describe('computeFov', () => {
  it('на открытой карте видно круг радиуса и не дальше', () => {
    const map = open(41, 41);
    const o = { x: 20, y: 20 };
    const fov = computeFov(map, o);
    expect(DEFAULT_FOV_RADIUS).toBe(10);
    expect(vis(map, fov, 20, 20)).toBe(true);
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const dx = x - o.x;
        const dy = y - o.y;
        const inside = dx * dx + dy * dy <= 10 * 10 + 10;
        expect(vis(map, fov, x, y), `${x},${y}`).toBe(inside);
      }
    }
  });

  it('радиус задаётся параметром', () => {
    const map = open(21, 21);
    const fov = computeFov(map, { x: 10, y: 10 }, 3);
    expect(vis(map, fov, 13, 10)).toBe(true);
    expect(vis(map, fov, 14, 10)).toBe(false);
    expect(vis(map, fov, 10, 6)).toBe(false);
  });

  it('стена видна, клетки за ней — нет', () => {
    const map = mapFrom([
      '.........', //
      '.........',
      '....#....',
      '.........',
      '....@....',
    ]);
    const fov = computeFov(map, { x: 4, y: 4 });
    expect(vis(map, fov, 4, 2)).toBe(true); // сама стена
    expect(vis(map, fov, 4, 1)).toBe(false); // прямо за ней
    expect(vis(map, fov, 4, 0)).toBe(false);
    expect(vis(map, fov, 0, 0)).toBe(true); // в стороне всё видно
  });

  it('из закрытой комнаты видны только её стены', () => {
    const map = mapFrom([
      '.........', //
      '..#####..',
      '..#...#..',
      '..#...#..',
      '..#####..',
      '.........',
    ]);
    const fov = computeFov(map, { x: 4, y: 2 });
    for (let x = 2; x <= 6; x++) {
      expect(vis(map, fov, x, 1)).toBe(true);
      expect(vis(map, fov, x, 4)).toBe(true);
    }
    expect(vis(map, fov, 2, 3)).toBe(true);
    expect(vis(map, fov, 6, 3)).toBe(true);
    expect(vis(map, fov, 0, 0)).toBe(false);
    expect(vis(map, fov, 4, 5)).toBe(false);
    expect(vis(map, fov, 8, 2)).toBe(false);
  });

  it('провал и камень не загораживают обзор', () => {
    const map = mapFrom(['@.~r....']);
    const fov = computeFov(map, { x: 0, y: 0 });
    expect(vis(map, fov, 7, 0)).toBe(true);
  });

  it('видимость симметрична относительно осей на открытой карте', () => {
    const map = mapFrom([
      '.........', //
      '.........',
      '..#...#..',
      '.........',
      '....@....',
      '.........',
      '..#...#..',
      '.........',
      '.........',
    ]);
    const fov = computeFov(map, { x: 4, y: 4 });
    for (let y = 0; y < 9; y++) {
      for (let x = 0; x < 9; x++) {
        expect(vis(map, fov, x, y)).toBe(vis(map, fov, 8 - x, y));
        expect(vis(map, fov, x, y)).toBe(vis(map, fov, x, 8 - y));
      }
    }
    expect(vis(map, fov, 0, 0)).toBe(false); // тень от угловых стен
  });

  it('переиспользует буфер и очищает его; точка вне карты — пусто', () => {
    const map = open(5, 5);
    const buf = new Uint8Array(25).fill(1);
    const fov = computeFov(map, { x: -1, y: 0 }, 10, buf);
    expect(fov).toBe(buf);
    expect(fov.every((v) => v === 0)).toBe(true);
  });
});
