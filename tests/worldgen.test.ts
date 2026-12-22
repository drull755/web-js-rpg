import { describe, expect, it } from 'vitest';
import {
  checkConnectivity,
  debugAscii,
  generateLocation,
  generateLocationAsync,
} from '../src/worldgen/index';
import { fallbackWasteland, MIN_REACHABLE } from '../src/worldgen/wasteland';
import { findCars } from '../src/worldgen/containers';
import { poissonDisk } from '../src/worldgen/grid';
import { Rng } from '../src/core/rng';
import { Ground, isWalkable, Prop, PROP_PROPS, type GenerateParams, type MapData } from '../src/worldgen/types';

const params = (seed: number, size = 64, danger = 3): GenerateParams => ({
  kind: 'wasteland',
  seed,
  width: size,
  height: size,
  danger,
});

function assertValid(map: MapData): void {
  const { width: w, height: h } = map;
  expect(map.ground.length).toBe(w * h);
  expect(map.props.length).toBe(w * h);
  expect(isWalkable(map, map.entrance.x, map.entrance.y)).toBe(true);
  expect(map.exits.length).toBeGreaterThanOrEqual(2);
  expect(map.exits.length).toBeLessThanOrEqual(4);
  for (const e of map.exits) {
    expect(isWalkable(map, e.x, e.y)).toBe(true);
    expect(e.x === 0 || e.y === 0 || e.x === w - 1 || e.y === h - 1).toBe(true);
  }
  const c = checkConnectivity(map);
  expect(c.exitsOk).toBe(true);
  expect(c.reachable / c.walkable).toBeGreaterThanOrEqual(MIN_REACHABLE);
}

describe('wasteland: детерминизм', () => {
  it('одинаковый сид — байт-в-байт одинаковая карта', () => {
    for (const seed of [0, 1, 42, 123456789, 0xffffffff]) {
      const a = generateLocation(params(seed, 80, 5));
      const b = generateLocation(params(seed, 80, 5));
      expect(b.ground).toEqual(a.ground);
      expect(b.props).toEqual(a.props);
      expect(b.entrance).toEqual(a.entrance);
      expect(b.exits).toEqual(a.exits);
      expect(b.seed).toBe(seed);
    }
  });

  it('разные сиды — разные карты', () => {
    const a = generateLocation(params(1));
    const b = generateLocation(params(2));
    expect(a.ground.every((v, i) => v === b.ground[i])).toBe(false);
  });

  it('не использует Math.random', () => {
    const orig = Math.random;
    Math.random = () => {
      throw new Error('Math.random запрещён в генерации');
    };
    try {
      generateLocation(params(7));
    } finally {
      Math.random = orig;
    }
  });
});

describe('wasteland: связность', () => {
  it('1000 сидов 64×64: вход и выходы проходимы, выходы достижимы, ≥85 % проходимого достижимо', () => {
    for (let s = 0; s < 1000; s++) {
      const map = generateLocation(params(s * 2654435761, 64, s % 11));
      assertValid(map);
    }
  }, 30_000);

  it('нестандартные размеры: от 40×40 до 96×96, прямоугольные', () => {
    for (const [w, h] of [[40, 40], [48, 32], [96, 96], [72, 50]] as const) {
      for (let s = 0; s < 20; s++) assertValid(generateLocation({ kind: 'wasteland', seed: s, width: w, height: h }));
    }
  });

  it('запасной генератор связен', () => {
    for (let s = 0; s < 50; s++) assertValid(fallbackWasteland(params(s, 40 + s)));
  });
});

describe('wasteland: состав карты', () => {
  it('доли типов клеток в разумных пределах', () => {
    const N = 200;
    const ground = new Array<number>(7).fill(0);
    let blocking = 0;
    let anyProps = 0;
    for (let s = 0; s < N; s++) {
      const map = generateLocation(params(s + 5000));
      let walk = 0;
      let localChasm = 0;
      for (let i = 0; i < map.ground.length; i++) {
        const g = map.ground[i]!;
        ground[g]!++;
        if (g === Ground.Chasm) localChasm++;
        const p = map.props[i] as Prop;
        if (p !== Prop.None) anyProps++;
        if (PROP_PROPS[p].blocksMove) blocking++;
        if (isWalkable(map, i % 64, Math.floor(i / 64))) walk++;
      }
      // На каждой карте: в основном проходима, но не пустое поле.
      expect(walk / map.ground.length).toBeGreaterThan(0.75);
      expect(walk / map.ground.length).toBeLessThan(0.995);
      expect(localChasm / map.ground.length).toBeLessThan(0.15);
    }
    const total = N * 64 * 64;
    const share = (g: Ground): number => ground[g]! / total;
    // Основа — песок, земля и трещины.
    expect(share(Ground.Sand) + share(Ground.Dirt) + share(Ground.CrackedEarth)).toBeGreaterThan(0.7);
    expect(share(Ground.Sand)).toBeGreaterThan(0.2);
    expect(share(Ground.Dirt)).toBeGreaterThan(0.08);
    // Провалы и лужи есть, но их немного.
    expect(share(Ground.Chasm)).toBeGreaterThan(0.005);
    expect(share(Ground.Chasm)).toBeLessThan(0.08);
    expect(share(Ground.ToxicPuddle)).toBeGreaterThan(0.005);
    expect(share(Ground.ToxicPuddle)).toBeLessThan(0.08);
    expect(share(Ground.Asphalt)).toBeLessThan(0.15);
    // Объекты: заметно, но не забивают карту.
    expect(anyProps / total).toBeGreaterThan(0.03);
    expect(anyProps / total).toBeLessThan(0.2);
    expect(blocking / total).toBeGreaterThan(0.015);
    expect(blocking / total).toBeLessThan(0.12);
  });

  it('встречаются все виды объектов', () => {
    const seen = new Set<number>();
    for (let s = 0; s < 50; s++) for (const p of generateLocation(params(s, 64, 6)).props) seen.add(p);
    for (const p of [Prop.Rock, Prop.BigRock, Prop.DeadTree, Prop.Bush, Prop.CarWreck, Prop.Barrel, Prop.ConcreteWall, Prop.Debris, Prop.Bones]) {
      expect(seen.has(p)).toBe(true);
    }
  });

  it('плотность объектов растёт с опасностью', () => {
    const count = (danger: number): number => {
      let c = 0;
      for (let s = 0; s < 60; s++) for (const p of generateLocation(params(s, 64, danger)).props) if (p !== Prop.None) c++;
      return c;
    };
    expect(count(10)).toBeGreaterThan(count(0) * 1.2);
  });
});

describe('wasteland: машины', () => {
  it('остовы — горизонтальные пары или вертикальные одиночные с местом сверху и снизу', () => {
    let horizontal = 0;
    let vertical = 0;
    for (let s = 0; s < 300; s++) {
      const map = generateLocation(params(s * 7919, 64, s % 11));
      const { width: w, height: h, props } = map;
      const isCar = (x: number, y: number): boolean =>
        x >= 0 && y >= 0 && x < w && y < h && props[y * w + x] === Prop.CarWreck;
      for (const car of findCars(map)) {
        const { x, y } = car;
        if (car.horizontal) {
          horizontal++;
          // Не слипается с соседями в ряд из трёх и более клеток.
          expect(isCar(x - 1, y) || isCar(x + 2, y)).toBe(false);
        } else {
          vertical++;
          expect(y > 0 && y < h - 1).toBe(true);
          expect(isCar(x - 1, y) || isCar(x + 1, y) || isCar(x, y - 1) || isCar(x, y + 1)).toBe(false);
        }
      }
    }
    expect(horizontal).toBeGreaterThan(50);
    expect(vertical).toBeGreaterThan(5);
    // Основной вид — пары: для них в тайлсете больше моделей.
    expect(horizontal).toBeGreaterThan(vertical);
  });
});

describe('wasteland: производительность', () => {
  it('96×96 генерируется быстрее 50 мс (медиана, Node)', () => {
    generateLocation(params(1, 96)); // прогрев JIT
    const times: number[] = [];
    for (let s = 0; s < 21; s++) {
      const t0 = performance.now();
      generateLocation(params(s + 100, 96, s % 11));
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    expect(times[10]!).toBeLessThan(50);
  });
});

describe('worldgen: API', () => {
  it('generateLocationAsync без Worker (Node) совпадает с синхронным', async () => {
    const a = await generateLocationAsync(params(99));
    const b = generateLocation(params(99));
    expect(a.ground).toEqual(b.ground);
    expect(a.props).toEqual(b.props);
  });

  it('debugAscii: по строке на ряд, вход и выходы отмечены', () => {
    const map = generateLocation({ kind: 'wasteland', seed: 3, width: 50, height: 30 });
    const rows = debugAscii(map).split('\n');
    expect(rows).toHaveLength(30);
    for (const r of rows) expect(r).toHaveLength(50);
    expect(rows[map.entrance.y]![map.entrance.x]).toBe('@');
    for (const e of map.exits) expect(rows[e.y]![e.x]).toBe('E');
  });

  it('poissonDisk: точки не ближе r', () => {
    const pts = poissonDisk(new Rng(5), 64, 64, 6);
    expect(pts.length).toBeGreaterThan(40);
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i]!;
        const b = pts[j]!;
        // Координаты округлены вниз — допуск на 1.5 клетки.
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(6 - 1.5);
      }
    }
  });
});
