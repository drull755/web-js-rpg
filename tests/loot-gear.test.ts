/** Оружие и броня в находках: редкие, потрёпанные, не больше одной за раз; у торговцев и с боссов — как в таблице. */
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { getItemDef } from '../src/model/content';
import { FOUND_CONDITION, GEAR_MAX, isGear, rollLoot } from '../src/model/loot';

const many = (id: string, plentiful?: boolean) => Array.from({ length: 1500 }, (_, i) => rollLoot(id, new Rng(i * 7 + 1), 6, { plentiful }).items.filter((s) => isGear(s.defId)));
const avg = (r: unknown[][]): number => r.reduce((n, x) => n + x.length, 0) / r.length;

describe('снаряжение в находках', () => {
  it('в одной находке не больше одной вещи, и она потрёпана', () => {
    for (let c = 2; c <= 10; c++)
      for (const id of [`ch${c}_crate`, `ch${c}_cache`])
        for (const found of many(id)) {
          expect(found.length, id).toBeLessThanOrEqual(GEAR_MAX);
          for (const s of found) {
            const max = (getItemDef(s.defId) as { maxCondition: number }).maxCondition;
            expect(s.condition! / max).toBeLessThanOrEqual(FOUND_CONDITION.max + 0.01);
          }
        }
  });

  it('ящики дают снаряжение заметно реже, чем без ограничений; тайники всё ещё стоят взлома', () => {
    for (const id of ['ch2_crate', 'ch3_crate', 'crate']) expect(avg(many(id)), id).toBeLessThan(avg(many(id, true)) * 0.6);
    for (const id of ['ch3_cache', 'ch7_cache']) expect(avg(many(id)), id).toBeGreaterThan(0.6);
  });
});
