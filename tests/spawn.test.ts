import { describe, expect, it } from 'vitest';
import { generateLocation } from '../src/worldgen/index';
import { MIN_ENTRANCE_DIST, defaultSpawnTable, locationSpawns, parseSpawnTable, type SpawnTable } from '../src/worldgen/spawn';
import { isWalkable, type GenerateParams } from '../src/worldgen/types';

const params = (seed: number, danger = 3): GenerateParams => ({ kind: 'wasteland', seed, width: 64, height: 64, danger });

const TABLE: SpawnTable = {
  groups: { base: 2, perDanger: 0.5, max: 6 },
  entries: [
    { id: 'raiders', minDanger: 0, maxDanger: 10, weight: 2, members: [{ enemy: 'raider', count: { min: 2, max: 3 } }] },
    { id: 'dogs', maxDanger: 6, members: [{ enemy: 'dog', count: { min: 1, max: 3 } }] },
    { id: 'boss', minDanger: 8, members: [{ enemy: 'boss' }, { enemy: 'raider', count: { min: 2, max: 2 } }] },
  ],
};

const cheb = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

describe('locationSpawns', () => {
  it('детерминизм: тот же сид и опасность — те же враги', () => {
    for (const seed of [1, 42, 777]) {
      const map = generateLocation(params(seed));
      expect(locationSpawns(map, 3, seed, TABLE)).toEqual(locationSpawns(generateLocation(params(seed)), 3, seed, TABLE));
    }
  });

  it('враги на проходимых клетках, далеко от входа, клетки не повторяются', () => {
    for (const seed of [3, 9, 1234, 0xbeef]) {
      for (const danger of [0, 3, 7, 10]) {
        const map = generateLocation(params(seed, danger));
        const spawns = locationSpawns(map, danger, seed, TABLE);
        expect(spawns.length).toBeGreaterThan(0);
        const cells = new Set<string>();
        for (const s of spawns) {
          expect(isWalkable(map, s.pos.x, s.pos.y)).toBe(true);
          expect(cheb(s.pos, map.entrance)).toBeGreaterThanOrEqual(MIN_ENTRANCE_DIST);
          const key = `${s.pos.x},${s.pos.y}`;
          expect(cells.has(key)).toBe(false);
          cells.add(key);
        }
      }
    }
  });

  it('учитывает опасность: группы вне диапазона не появляются', () => {
    for (const seed of [5, 6, 7, 8]) {
      const low = locationSpawns(generateLocation(params(seed, 1)), 1, seed, TABLE);
      expect(low.some((s) => s.enemyDefId === 'boss')).toBe(false);
      const high = locationSpawns(generateLocation(params(seed, 9)), 9, seed, TABLE);
      expect(high.some((s) => s.enemyDefId === 'dog')).toBe(false);
    }
  });

  it('участники группы держатся кучкой', () => {
    const map = generateLocation(params(11));
    const spawns = locationSpawns(map, 5, 11, TABLE);
    const byGroup = new Map<string, typeof spawns>();
    for (const s of spawns) byGroup.set(s.groupId, [...(byGroup.get(s.groupId) ?? []), s]);
    for (const members of byGroup.values()) {
      for (const a of members) for (const b of members) expect(cheb(a.pos, b.pos)).toBeLessThanOrEqual(6);
    }
  });

  it('пустая таблица — никого', () => {
    expect(locationSpawns(generateLocation(params(1)), 3, 1, { entries: [] })).toEqual([]);
  });

  it('разбор: массив групп и строки-участники', () => {
    const t = parseSpawnTable([{ id: 'x', enemies: ['a', { id: 'b', count: 2 }] }]);
    expect(t.entries).toEqual([
      { id: 'x', minDanger: undefined, maxDanger: undefined, weight: undefined, members: [{ enemy: 'a' }, { enemy: 'b', count: { min: 2, max: 2 } }] },
    ]);
  });

  it('таблица из content/enemies/spawns.json разбирается', () => {
    expect(() => defaultSpawnTable()).not.toThrow();
  });
});

describe('spawns.json движка', () => {
  it('таблицы по порогу опасности: берётся последняя с danger <= опасности', () => {
    const t = parseSpawnTable({
      tables: [
        { danger: 0, groups: [{ weight: 1, enemies: [{ id: 'rat', count: { min: 1, max: 1 } }] }] },
        { danger: 5, groups: [{ weight: 1, enemies: [{ id: 'boss', count: { min: 1, max: 1 } }] }] },
      ],
    });
    const map = generateLocation(params(21));
    expect(new Set(locationSpawns(map, 4, 21, t).map((s) => s.enemyDefId))).toEqual(new Set(['rat']));
    expect(new Set(locationSpawns(map, 5, 21, t).map((s) => s.enemyDefId))).toEqual(new Set(['boss']));
  });

  it('реальная таблица даёт врагов на опасности 3', () => {
    const map = generateLocation(params(6));
    expect(locationSpawns(map, 3, 6).length).toBeGreaterThan(0);
  });
});
