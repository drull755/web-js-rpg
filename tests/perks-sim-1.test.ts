/** Баланс боевых перков, часть 1 из 8 (общий код — perks-sim.ts). */
import { describe, expect, it } from 'vitest';
import { allPerks } from '../src/model/perks';
import { checkPerks, PARTS, perksOf } from './perks-sim';

describe('боевые перки (1/8)', () => {
  it('части вместе покрывают все боевые перки, без повторов', () => {
    const ids = Array.from({ length: PARTS }, (_, i) => perksOf(i)).flat().map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of allPerks()) if (p.category === 'combat') expect(ids).toContain(p.id);
  });

  it('каждый заметно помогает, ни один не ломает баланс', () => checkPerks(0), 300_000);
});
