import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { buildBunker } from '../src/worldgen/bunker';
import { buildCamp, campSpots } from '../src/worldgen/camp';
import { distanceField, placePois } from '../src/worldgen/common';
import { findCars } from '../src/worldgen/containers';
import { checkConnectivity, debugAscii, generateLocation } from '../src/worldgen/index';
import { Cell, PREFABS, transform } from '../src/worldgen/prefabs';
import { buildRuins } from '../src/worldgen/ruins';
import { fallbackWasteland, MIN_REACHABLE } from '../src/worldgen/wasteland';
import { isWalkable, Prop, type GenerateParams, type LocationKind, type MapData } from '../src/worldgen/types';

type Kind = Exclude<LocationKind, 'wasteland'>;
const KINDS: Kind[] = ['ruins', 'bunker', 'cave', 'camp'];
/** Диапазоны размеров из задачи: руины 64–96, остальные 48–64. */
const SIZE: Record<Kind, [number, number]> = { ruins: [64, 96], bunker: [48, 64], cave: [48, 64], camp: [48, 64] };

const params = (kind: Kind, seed: number, size: number, danger = 3): GenerateParams => ({
  kind,
  seed,
  width: size,
  height: size,
  danger,
});

const isFallback = (map: MapData, p: GenerateParams): boolean => {
  const f = fallbackWasteland(p);
  return f.props.every((v, i) => v === map.props[i]) && f.ground.every((v, i) => v === map.ground[i]);
};

function assertValid(map: MapData, kind: Kind): void {
  const { width: w, height: h } = map;
  expect(map.kind).toBe(kind);
  expect(map.ground.length).toBe(w * h);
  expect(map.props.length).toBe(w * h);
  expect(isWalkable(map, map.entrance.x, map.entrance.y)).toBe(true);
  expect(map.exits.length).toBeGreaterThanOrEqual(1);
  for (const e of map.exits) {
    expect(isWalkable(map, e.x, e.y)).toBe(true);
    expect(e.x === 0 || e.y === 0 || e.x === w - 1 || e.y === h - 1).toBe(true);
  }
  const c = checkConnectivity(map);
  expect(c.exitsOk).toBe(true);
  expect(c.reachable / c.walkable).toBeGreaterThanOrEqual(MIN_REACHABLE);
}

describe.each(KINDS)('%s: гарантии', (kind) => {
  const [lo, hi] = SIZE[kind];

  it('детерминизм: одинаковый сид — байт-в-байт та же карта; разные сиды — разные', () => {
    for (const seed of [0, 1, 42, 123456789, 0xffffffff]) {
      const a = generateLocation(params(kind, seed, hi, 5));
      const b = generateLocation(params(kind, seed, hi, 5));
      expect(b.ground).toEqual(a.ground);
      expect(b.props).toEqual(a.props);
      expect(b.entrance).toEqual(a.entrance);
      expect(b.exits).toEqual(a.exits);
      expect(b.seed).toBe(seed);
    }
    const a = generateLocation(params(kind, 1, lo));
    const b = generateLocation(params(kind, 2, lo));
    expect(a.props.every((v, i) => v === b.props[i])).toBe(false);
  });

  it('не использует Math.random', () => {
    const orig = Math.random;
    Math.random = () => {
      throw new Error('Math.random запрещён в генерации');
    };
    try {
      generateLocation(params(kind, 7, hi));
    } finally {
      Math.random = orig;
    }
  });

  it('500 сидов, размеры из диапазона: вход и выходы достижимы, ≥85 % проходимого достижимо, без запасной карты', () => {
    let fallbacks = 0;
    for (let s = 0; s < 500; s++) {
      const size = lo + (s % (hi - lo + 1));
      const p = params(kind, (s * 2654435761) >>> 0, size, s % 11);
      const map = generateLocation(p);
      assertValid(map, kind);
      if (isFallback(map, p)) fallbacks++;
    }
    expect(fallbacks).toBe(0);
  });

  it('прямоугольные карты тоже связны', () => {
    for (const [w, h] of [[lo, hi], [hi, lo]] as const) {
      for (let s = 0; s < 20; s++) assertValid(generateLocation({ kind, seed: s, width: w, height: h }), kind);
    }
  });

  it(`${hi}×${hi} генерируется быстрее 50 мс (медиана и 90-й перцентиль, Node)`, () => {
    generateLocation(params(kind, 1, hi)); // прогрев JIT
    const times: number[] = [];
    for (let s = 0; s < 21; s++) {
      const t0 = performance.now();
      generateLocation(params(kind, s + 100, hi, s % 11));
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    expect(times[10]!).toBeLessThan(50);
    expect(times[18]!).toBeLessThan(50);
  });

  it('машины — горизонтальные пары или вертикальные одиночные (как разбирает findCars)', () => {
    for (let s = 0; s < 100; s++) {
      const map = generateLocation(params(kind, s * 7919, hi, s % 11));
      const { width: w, height: h, props } = map;
      const isCar = (x: number, y: number): boolean =>
        x >= 0 && y >= 0 && x < w && y < h && props[y * w + x] === Prop.CarWreck;
      for (const car of findCars(map)) {
        const { x, y } = car;
        if (car.horizontal) expect(isCar(x - 1, y) || isCar(x + 2, y)).toBe(false);
        else {
          expect(y > 0 && y < h - 1).toBe(true);
          expect(isCar(x - 1, y) || isCar(x + 1, y) || isCar(x, y - 1) || isCar(x, y + 1)).toBe(false);
        }
      }
    }
  });
});

describe('ruins', () => {
  it('8–12 префабов размером 4…16, у каждого есть дверь; повороты сохраняют состав', () => {
    expect(PREFABS.length).toBeGreaterThanOrEqual(8);
    expect(PREFABS.length).toBeLessThanOrEqual(12);
    for (const p of PREFABS) {
      expect(p.w).toBeGreaterThanOrEqual(4);
      expect(p.h).toBeGreaterThanOrEqual(4);
      expect(Math.max(p.w, p.h)).toBeLessThanOrEqual(16);
      expect(p.cells.includes(Cell.Door)).toBe(true);
      const r = transform(p, 1, true);
      expect([r.w, r.h]).toEqual([p.h, p.w]);
      expect([...r.cells].sort()).toEqual([...p.cells].sort());
      expect(transform(p, 4, false).cells).toEqual(p.cells);
    }
  });

  it('здания разных префабов, асфальтовые улицы с машинами', () => {
    const names = new Set<string>();
    let cars = 0;
    for (let s = 0; s < 60; s++) {
      const { map, buildings } = buildRuins(params('ruins', s, 80), s);
      expect(buildings.length).toBeGreaterThanOrEqual(4);
      for (const b of buildings) names.add(b.name);
      cars += findCars(map).length;
    }
    expect(names.size).toBeGreaterThanOrEqual(8);
    expect(cars).toBeGreaterThan(60);
  });

  it('разрушение: часть стен осыпалась, но стены остаются', () => {
    for (let s = 0; s < 30; s++) {
      const map = generateLocation(params('ruins', s, 80, 5));
      const walls = map.props.filter((p) => p === Prop.ConcreteWall).length;
      expect(walls).toBeGreaterThan(150);
    }
  });
});

describe('bunker', () => {
  it('у комнат есть все четыре роли, обстановка соответствует ролям', () => {
    for (let s = 0; s < 100; s++) {
      const { map, rooms } = buildBunker(params('bunker', s, 56), s);
      expect(rooms.length).toBeGreaterThanOrEqual(4);
      const roles = new Set(rooms.map((r) => r.role));
      for (const r of ['storage', 'barracks', 'generator', 'lab'] as const) expect(roles.has(r)).toBe(true);
      const countIn = (role: string, prop: Prop): number => {
        let c = 0;
        for (const r of rooms.filter((q) => q.role === role)) {
          for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (map.props[y * map.width + x] === prop) c++;
        }
        return c;
      };
      expect(countIn('storage', Prop.Crate)).toBeGreaterThan(0);
      expect(countIn('generator', Prop.Barrel)).toBeGreaterThan(0);
    }
  });

  it('вход — в шлюзе у края, рядом с главным выходом', () => {
    for (let s = 0; s < 200; s++) {
      const map = generateLocation(params('bunker', s, 48 + (s % 17)));
      const gate = map.exits[0]!;
      expect(Math.abs(gate.x - map.entrance.x) + Math.abs(gate.y - map.entrance.y)).toBe(2);
    }
  });
});

describe('cave', () => {
  it('ширина ходов ≥ 2: каждая проходимая клетка входит в проходимый квадрат 2×2', () => {
    for (let s = 0; s < 300; s++) {
      const map = generateLocation(params('cave', s * 31, 48 + (s % 17), s % 11));
      const { width: w, height: h } = map;
      const walk = (x: number, y: number): boolean => isWalkable(map, x, y);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (!walk(x, y)) continue;
          let ok = false;
          for (const [ox, oy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]] as const) {
            const x0 = x + ox;
            const y0 = y + oy;
            if (walk(x0, y0) && walk(x0 + 1, y0) && walk(x0, y0 + 1) && walk(x0 + 1, y0 + 1)) ok = true;
          }
          if (!ok) throw new Error(`узкое место ${x},${y} seed ${s * 31}\n${debugAscii(map)}`);
        }
      }
    }
  });

  it('есть кости и немного токсичных луж', () => {
    let bones = 0;
    let toxic = 0;
    let cells = 0;
    for (let s = 0; s < 50; s++) {
      const map = generateLocation(params('cave', s, 56, 5));
      cells += map.ground.length;
      bones += map.props.filter((p) => p === Prop.Bones).length;
      toxic += map.ground.filter((g) => g === 5).length;
    }
    expect(bones / 50).toBeGreaterThan(10);
    expect(toxic / cells).toBeGreaterThan(0.002);
    expect(toxic / cells).toBeLessThan(0.06);
  });
});

describe('camp', () => {
  it('места для NPC: свободны, достижимы, различны; есть костёр, палатки, стража', () => {
    for (let s = 0; s < 300; s++) {
      const map = generateLocation(params('camp', s, 48 + (s % 17)));
      const spots = campSpots(map);
      const dist = distanceField(map, map.entrance);
      const roles = new Set(spots.map((p) => p.role));
      expect(roles.has('fire')).toBe(true);
      expect(roles.has('tent')).toBe(true);
      expect(roles.has('guard')).toBe(true);
      const keys = new Set<string>();
      for (const p of spots) {
        expect(isWalkable(map, p.x, p.y)).toBe(true);
        expect(map.props[p.y * map.width + p.x]).toBe(Prop.None);
        expect(dist[p.y * map.width + p.x]!).toBeGreaterThan(0);
        keys.add(`${p.x},${p.y}`);
      }
      expect(keys.size).toBe(spots.length);
      expect(spots.length).toBeGreaterThanOrEqual(8);
    }
  });

  it('campSpots совпадает с раскладкой генератора и не зависит от danger', () => {
    const a = generateLocation(params('camp', 5, 60, 0));
    const b = generateLocation(params('camp', 5, 60, 10));
    expect(b.props).toEqual(a.props);
    const built = buildCamp(params('camp', 5, 60), 5).spots;
    expect(campSpots(a).every((p) => built.some((q) => q.x === p.x && q.y === p.y))).toBe(true);
  });

  it('для карты другого типа — несколько мест у входа', () => {
    const map = generateLocation({ kind: 'wasteland', seed: 3, width: 64, height: 64 });
    for (const p of campSpots(map)) expect(isWalkable(map, p.x, p.y)).toBe(true);
  });
});

describe('placePois', () => {
  it('ставит POI на достижимые свободные клетки, не на вход и выходы, детерминированно', () => {
    for (const kind of KINDS) {
      for (let s = 0; s < 50; s++) {
        const map = generateLocation(params(kind, s, SIZE[kind][0]));
        const req = [{ id: 'terminal' }, { id: 'prisoner' }, { id: 'stash', minDist: 5 }];
        const a = placePois(map, req, new Rng(s));
        const b = placePois(map, req, new Rng(s));
        expect(b).toEqual(a);
        expect(a.map((p) => p.id)).toEqual(['terminal', 'prisoner', 'stash']);
        const dist = distanceField(map, map.entrance);
        const keys = new Set(a.map((p) => `${p.x},${p.y}`));
        expect(keys.size).toBe(3);
        for (const p of a) {
          expect(dist[p.y * map.width + p.x]!).toBeGreaterThan(0);
          expect(map.props[p.y * map.width + p.x]).toBe(Prop.None);
          expect(map.exits.some((e) => e.x === p.x && e.y === p.y)).toBe(false);
        }
      }
    }
  });
});
