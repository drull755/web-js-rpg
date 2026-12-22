/** Баланс M6–M7: стартовый персонаж против групп из spawns.json по опасности и типу локации (см. enemies-sim). */
import { describe, expect, it } from 'vitest';
import { hashSeed, Rng } from '../src/core/rng';
import { rollSpawnGroup } from '../src/rules/combat/enemies';
import { aggregate, fight, line, SCALE, starter, winRate, type SimResult } from './sim';

describe('баланс: группы по опасности', () => {
  it('стартовый персонаж против групп по опасности: danger 1–3 — побед ≥ 85 %, danger 5 — опасно', () => {
    const N = Math.max(10, Math.round(160 * SCALE));
    const out: string[] = [];
    const win: Record<string, number> = {};
    for (const kind of [undefined, 'cave', 'bunker'] as const) {
      for (const danger of [1, 2, 3, 4, 5]) {
        const res: SimResult[] = [];
        for (let i = 0; i < N; i++) {
          const group = rollSpawnGroup(danger, new Rng(hashSeed('group', i, danger, kind ?? 'any')), kind);
          res.push(fight(i, group, starter));
        }
        const a = aggregate(res);
        win[`${kind ?? 'any'}:${danger}`] = winRate(a);
        out.push(line(`${kind ?? 'пустошь'} danger ${danger}`, a));
        expect(a.errors).toBe(0);
      }
    }
    console.log(`[enemies-sim] стартовый персонаж, N=${N} на клетку\n${out.join('\n')}`);
    for (const kind of ['any', 'cave', 'bunker'])
      for (const d of [1, 2, 3]) expect(win[`${kind}:${d}`], `${kind} danger ${d}`).toBeGreaterThanOrEqual(0.85);
    // Дальние зоны остаются опасными для новичка.
    for (const kind of ['any', 'cave', 'bunker']) expect(win[`${kind}:5`], `${kind} danger 5`).toBeLessThan(0.75);
  }, 300_000);
});
