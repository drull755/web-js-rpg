import { describe, expect, it } from 'vitest';
import { DEFAULT_MAX_NODES, findPath, findPathToNearest, octile } from '../src/rules/pathfinding';
import { Ground, type MapData, type Point, Prop, isWalkable } from '../src/worldgen/types';

/** Карта из ASCII: `.` песок, `#` бетонная стена, `~` провал, `r` камень. */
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

function open(w: number, h: number): MapData {
  return mapFrom(Array.from({ length: h }, () => '.'.repeat(w)));
}

/** Длина пути с учётом диагоналей и проверка, что он непрерывный, проходимый и без срезания углов. */
function checkPath(map: MapData, start: Point, path: Point[]): number {
  let prev = start;
  let len = 0;
  for (const p of path) {
    const dx = p.x - prev.x;
    const dy = p.y - prev.y;
    expect(Math.max(Math.abs(dx), Math.abs(dy))).toBe(1);
    expect(isWalkable(map, p.x, p.y)).toBe(true);
    if (dx !== 0 && dy !== 0) {
      expect(isWalkable(map, prev.x + dx, prev.y)).toBe(true);
      expect(isWalkable(map, prev.x, prev.y + dy)).toBe(true);
      len += Math.SQRT2;
    } else {
      len += 1;
    }
    prev = p;
  }
  return len;
}

describe('findPath', () => {
  it('start === goal даёт пустой путь', () => {
    expect(findPath(open(5, 5), { x: 2, y: 2 }, { x: 2, y: 2 })).toEqual([]);
  });

  it('прямая и диагональ на открытой карте оптимальны', () => {
    const map = open(10, 10);
    const straight = findPath(map, { x: 0, y: 0 }, { x: 7, y: 0 });
    expect(straight).toHaveLength(7);
    const diag = findPath(map, { x: 0, y: 0 }, { x: 5, y: 5 })!;
    expect(diag).toHaveLength(5);
    expect(diag.at(-1)).toEqual({ x: 5, y: 5 });
    const mixed = findPath(map, { x: 1, y: 2 }, { x: 8, y: 6 })!;
    expect(checkPath(map, { x: 1, y: 2 }, mixed)).toBeCloseTo(octile(1, 2, 8, 6));
  });

  it('обходит стену', () => {
    const map = mapFrom([
      '.......', //
      '...#...',
      '...#...',
      '...#...',
      '.......',
    ]);
    const path = findPath(map, { x: 1, y: 2 }, { x: 5, y: 2 })!;
    expect(path).not.toBeNull();
    expect(path.at(-1)).toEqual({ x: 5, y: 2 });
    checkPath(map, { x: 1, y: 2 }, path);
  });

  it('не срезает углы через непроходимые клетки', () => {
    // Диагональный проход между двумя стенами закрыт.
    const map = mapFrom([
      '.#.', //
      '#..',
      '...',
    ]);
    const path = findPath(map, { x: 0, y: 0 }, { x: 1, y: 1 });
    expect(path).toBeNull();

    const map2 = mapFrom([
      '...', //
      '.#.',
      '...',
    ]);
    const p2 = findPath(map2, { x: 0, y: 1 }, { x: 1, y: 0 })!;
    // Диагональ (0,1)→(1,0) запрещена: её ортогональный сосед (1,1) — стена.
    expect(p2).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ]);
  });

  it('провал и камни непроходимы', () => {
    const map = mapFrom([
      '..~..', //
      '..r..',
      '..~..',
    ]);
    expect(findPath(map, { x: 0, y: 1 }, { x: 4, y: 1 })).toBeNull();
  });

  it('непроходимая цель и цель вне карты — null', () => {
    const map = mapFrom(['..#']);
    expect(findPath(map, { x: 0, y: 0 }, { x: 2, y: 0 })).toBeNull();
    expect(findPath(map, { x: 0, y: 0 }, { x: 5, y: 0 })).toBeNull();
  });

  it('учитывает дополнительный фильтр passable', () => {
    const map = mapFrom(['...', '...', '...']);
    const path = findPath(map, { x: 0, y: 1 }, { x: 2, y: 1 }, { passable: (x) => x !== 1 });
    expect(path).toBeNull();
  });

  it('лимит узлов обрывает поиск', () => {
    const map = open(64, 64);
    expect(findPath(map, { x: 0, y: 0 }, { x: 63, y: 63 }, { maxNodes: 10 })).toBeNull();
    expect(findPath(map, { x: 0, y: 0 }, { x: 63, y: 63 })).toHaveLength(63);
    expect(DEFAULT_MAX_NODES).toBeGreaterThan(64 * 64);
  });

  it('находит путь через лабиринт', () => {
    const map = mapFrom([
      '.#.......', //
      '.#.#####.',
      '.#.#...#.',
      '.#.#.#.#.',
      '...#.#...',
      '####.####',
      '.........',
    ]);
    const start = { x: 0, y: 0 };
    const path = findPath(map, start, { x: 4, y: 3 })!;
    expect(path).not.toBeNull();
    checkPath(map, start, path);
    expect(path.at(-1)).toEqual({ x: 4, y: 3 });
  });
});

describe('findPathToNearest', () => {
  it('для непроходимой цели ведёт к ближайшей клетке рядом', () => {
    const map = mapFrom([
      '.....', //
      '.....',
      '...#.',
      '.....',
    ]);
    const res = findPathToNearest(map, { x: 0, y: 2 }, { x: 3, y: 2 })!;
    expect(res).not.toBeNull();
    expect(res.goal).toEqual({ x: 2, y: 2 });
    expect(res.path.at(-1)).toEqual(res.goal);
  });

  it('для недостижимой замкнутой области ведёт к её границе снаружи', () => {
    const map = mapFrom([
      '.......', //
      '..###..',
      '..#.#..',
      '..###..',
      '.......',
    ]);
    const res = findPathToNearest(map, { x: 0, y: 2 }, { x: 3, y: 2 })!;
    expect(res).not.toBeNull();
    expect(octile(res.goal.x, res.goal.y, 3, 2)).toBeCloseTo(2);
    expect(res.goal).toEqual({ x: 1, y: 2 });
  });

  it('проходимая достижимая цель — обычный путь', () => {
    const map = open(4, 4);
    const res = findPathToNearest(map, { x: 0, y: 0 }, { x: 3, y: 3 })!;
    expect(res.goal).toEqual({ x: 3, y: 3 });
    expect(res.path).toHaveLength(3);
  });
});
