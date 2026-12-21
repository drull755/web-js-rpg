import { describe, expect, it } from 'vitest';
import { combatMapFrom } from '../src/rules/combat/map';
import type { CombatMap } from '../src/rules/combat/types';
import { bresenham, chebyshev, lineOfFire } from '../src/rules/los';
import { Ground, Prop, type MapData } from '../src/worldgen/types';

/** Карта из строк: `.` пол, `#` стена (непрозрачна, полное укрытие), `b` бочка (половинное, прозрачна). */
function grid(rows: string[]): CombatMap {
  const h = rows.length;
  const w = rows[0]!.length;
  const at = (x: number, y: number): string => (x >= 0 && y >= 0 && x < w && y < h ? rows[y]![x]! : '#');
  return {
    width: w,
    height: h,
    isWalkable: (x, y) => at(x, y) === '.',
    isOpaque: (x, y) => at(x, y) === '#',
    coverAt: (x, y) => (at(x, y) === '#' ? 2 : at(x, y) === 'b' ? 1 : 0),
  };
}

describe('bresenham', () => {
  it('без стартовой клетки, до цели включительно, непрерывно', () => {
    expect(bresenham({ x: 0, y: 0 }, { x: 3, y: 0 })).toEqual([{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }]);
    expect(bresenham({ x: 0, y: 0 }, { x: 2, y: 2 })).toEqual([{ x: 1, y: 1 }, { x: 2, y: 2 }]);
    expect(bresenham({ x: 1, y: 1 }, { x: 1, y: 1 })).toEqual([]);
    const line = bresenham({ x: 0, y: 0 }, { x: 7, y: 3 });
    expect(line.length).toBe(7);
    let prev = { x: 0, y: 0 };
    for (const c of line) {
      expect(chebyshev(prev, c)).toBe(1);
      prev = c;
    }
  });
});

describe('lineOfFire', () => {
  it('чистая линия без укрытия', () => {
    const m = grid(['.......', '.......']);
    const r = lineOfFire(m, { x: 0, y: 0 }, { x: 6, y: 0 });
    expect(r).toMatchObject({ clear: true, cover: 0 });
    expect(r.cells.at(-1)).toEqual({ x: 6, y: 0 });
  });

  it('стена между стрелком и целью блокирует', () => {
    const m = grid(['...#...']);
    expect(lineOfFire(m, { x: 0, y: 0 }, { x: 6, y: 0 })).toMatchObject({ clear: false, cover: 0 });
  });

  it('бочка у цели — половинное укрытие, бочка у стрелка — нет', () => {
    expect(lineOfFire(grid(['.....b.']), { x: 0, y: 0 }, { x: 6, y: 0 }).cover).toBe(1);
    expect(lineOfFire(grid(['.b.....']), { x: 0, y: 0 }, { x: 6, y: 0 }).cover).toBe(0);
  });

  it('стена позади цели или сбоку не мешает', () => {
    const m = grid(['......#', '.......']);
    expect(lineOfFire(m, { x: 0, y: 1 }, { x: 5, y: 1 })).toMatchObject({ clear: true, cover: 0 });
  });

  it('вплотную укрытия нет', () => {
    expect(lineOfFire(grid(['..b']), { x: 0, y: 0 }, { x: 1, y: 0 })).toMatchObject({ clear: true, cover: 0 });
  });
});

describe('combatMapFrom', () => {
  it('проходимость, прозрачность и укрытие из MapData', () => {
    const width = 5;
    const height = 3;
    const ground = new Uint8Array(width * height).fill(Ground.Sand);
    const props = new Uint8Array(width * height);
    props[1] = Prop.Barrel;
    props[2] = Prop.ConcreteWall;
    ground[3] = Ground.Chasm;
    const map: MapData = { width, height, seed: 1, kind: 't', ground, props, entrance: { x: 0, y: 1 }, exits: [{ x: 4, y: 1 }] };
    const cm = combatMapFrom(map);
    expect(cm.coverAt(1, 0)).toBe(1);
    expect(cm.coverAt(2, 0)).toBe(2);
    expect(cm.coverAt(0, 0)).toBe(0);
    expect(cm.isWalkable(1, 0)).toBe(false);
    expect(cm.isOpaque(1, 0)).toBe(false);
    expect(cm.isOpaque(2, 0)).toBe(true);
    expect(cm.isWalkable(3, 0)).toBe(false);
    expect(cm.isOpaque(3, 0)).toBe(false);
    expect(cm.isOpaque(-1, 0)).toBe(true);
    expect(cm.coverAt(99, 0)).toBe(0);
    expect(cm.exits).toEqual([{ x: 4, y: 1 }]);
  });
});
