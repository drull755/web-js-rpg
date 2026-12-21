import { describe, expect, it } from 'vitest';
import { generateLocation } from '../src/worldgen/index';
import {
  containerCells,
  containerId,
  findCars,
  indexContainers,
  isEmptied,
  locationContainers,
} from '../src/worldgen/containers';
import { idx, Prop, type GenerateParams } from '../src/worldgen/types';

const params = (seed: number, danger = 3): GenerateParams => ({ kind: 'wasteland', seed, width: 64, height: 64, danger });

const TABLE_BY_PROP: Record<number, string> = {
  [Prop.Crate]: 'crate',
  [Prop.Barrel]: 'barrel',
  [Prop.Bones]: 'remains',
  [Prop.CarWreck]: 'car',
};

describe('locationContainers', () => {
  it('детерминизм: та же карта — те же контейнеры', () => {
    for (const seed of [1, 42, 777, 0xdeadbeef]) {
      const map = generateLocation(params(seed, 5));
      expect(locationContainers(map, 5)).toEqual(locationContainers(generateLocation(params(seed, 5)), 5));
    }
  });

  it('id стабильные `c:x:y`, уникальные, таблица и имя по типу объекта', () => {
    for (let s = 0; s < 40; s++) {
      const map = generateLocation(params(s, s % 11));
      const list = locationContainers(map, s % 11);
      const ids = new Set<string>();
      for (const c of list) {
        expect(c.id).toBe(containerId(c.x, c.y));
        expect(ids.has(c.id)).toBe(false);
        ids.add(c.id);
        const prop = map.props[idx(map, c.x, c.y)]!;
        expect(c.lootTable).toBe(TABLE_BY_PROP[prop]);
        expect(c.name.length).toBeGreaterThan(0);
        expect(c.items).toBeUndefined(); // лут — при первом открытии
        if (c.locked) {
          expect(prop).toBe(Prop.Crate);
          expect(c.locked.difficulty).toBeGreaterThan(0);
          expect(c.locked.difficulty).toBeLessThanOrEqual(100);
        }
      }
    }
  });

  it('один контейнер на машину, обе клетки пары ведут к нему', () => {
    let pairs = 0;
    for (let s = 0; s < 60; s++) {
      const map = generateLocation(params(s * 31, 6));
      const list = locationContainers(map, 6);
      const byCell = indexContainers(map, list);
      for (const car of findCars(map)) {
        const right = car.horizontal ? list.find((c) => c.x === car.x + 1 && c.y === car.y) : undefined;
        expect(right).toBeUndefined();
        const c = byCell.get(idx(map, car.x, car.y));
        if (!c) continue;
        expect(c.lootTable).toBe('car');
        expect(c.name).toBe('Остов машины');
        if (car.horizontal) {
          pairs++;
          expect(byCell.get(idx(map, car.x + 1, car.y))).toBe(c);
          expect(containerCells(map, c)).toHaveLength(2);
        } else {
          expect(containerCells(map, c)).toHaveLength(1);
        }
      }
    }
    expect(pairs).toBeGreaterThan(5);
  });

  it('не каждый объект — контейнер, но все виды встречаются; часть ящиков заперта', () => {
    const tables = new Map<string, number>();
    let crates = 0;
    let crateContainers = 0;
    let locked = 0;
    for (let s = 0; s < 100; s++) {
      const map = generateLocation(params(s + 900, 6));
      for (const p of map.props) if (p === Prop.Crate) crates++;
      for (const c of locationContainers(map, 6)) {
        tables.set(c.lootTable, (tables.get(c.lootTable) ?? 0) + 1);
        if (c.lootTable === 'crate') crateContainers++;
        if (c.locked) locked++;
      }
    }
    for (const t of ['crate', 'barrel', 'remains', 'car']) expect(tables.get(t) ?? 0).toBeGreaterThan(0);
    expect(crateContainers).toBeLessThan(crates);
    expect(locked).toBeGreaterThan(0);
    expect(locked).toBeLessThan(crateContainers);
  });

  it('решение о контейнере не зависит от опасности, кроме замка', () => {
    const map = generateLocation(params(55, 4));
    const a = locationContainers(map, 0).map((c) => c.id);
    const b = locationContainers(map, 10).map((c) => c.id);
    expect(b).toEqual(a);
  });

  it('isEmptied: только открытый и пустой', () => {
    const base = { id: 'c:1:1', x: 1, y: 1, name: 'Ящик', lootTable: 'crate' };
    expect(isEmptied(base)).toBe(false);
    expect(isEmptied({ ...base, items: [] })).toBe(true);
    expect(isEmptied({ ...base, items: [], money: 3 })).toBe(false);
    expect(isEmptied({ ...base, items: [{ uid: 'u', defId: 'x', count: 1 }] })).toBe(false);
  });
});
