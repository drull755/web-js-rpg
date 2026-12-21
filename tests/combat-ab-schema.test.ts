import { describe, expect, it } from 'vitest';
import { sanitizeAbilities } from '../src/rules/combat/abilitySchema';

const nat = { name: 'x', damage: { min: 20, max: 30 }, damageType: 'explosive', apCost: 5, range: 12 };

describe('синонимы параметров из chN.json', () => {
  it('aura/ambush/net/evasion/mark/dash', () => {
    const o: Record<string, unknown> = {
      aura: { kind: 'hit', value: -15, radius: 4, target: 'player' },
      ambush: { revealRange: 3 },
      net: { range: 4, apLoss: 3, perBattle: 2 },
      evasion: { value: 30, except: ['fire'] },
      mark: { hitBonus: 15 },
      dash: { freeCells: 2 },
    };
    expect(sanitizeAbilities(o, 't')).toEqual([]);
    expect(o.aura).toEqual({ radius: 4, hit: -15, affects: 'enemies' });
    expect(o.ambush).toEqual({ reveal: 3 });
    expect((o.net as { uses: number }).uses).toBe(2);
    expect(o.evasion).toBe(30);
    expect(o.mark).toEqual({ hit: 15 });
    expect(o.dash).toEqual({ cells: 2 });
  });

  it('cellZone, burrow, telegraph+area, deathCloud size', () => {
    const o: Record<string, unknown> = {
      naturalAttack: nat,
      cellZone: { kind: 'burning', size: 3, turns: 2, damagePerTurn: 8, damageType: 'fire' },
      burrow: { everyTurns: 3, emergeDamage: { min: 5, max: 9 }, area: 3 },
      telegraph: { turns: 1 },
      deathCloud: { size: 5, turns: 2, hit: -10 },
    };
    const w = sanitizeAbilities(o, 't');
    expect(w.filter((x) => !x.includes('area'))).toEqual([]);
    expect(o.zone).toEqual({ radius: 1, turns: 2, every: 1, damage: 8, damageType: 'fire' });
    expect(o.burrow).toEqual({ every: 3, damage: { min: 5, max: 9 }, radius: 1 });
    expect(o.telegraph).toEqual({ every: 2, radius: 1, range: 12, damage: nat.damage, damageType: 'explosive' });
    expect((o.deathCloud as { radius: number }).radius).toBe(2);
  });

  it('фазы: atHpPct и пулы ОЗ, атака фазы наследует цену', () => {
    const a: Record<string, unknown> = { naturalAttack: nat, phases: [{ atHpPct: 50, ap: 10 }] };
    expect(sanitizeAbilities(a, 't')).toEqual([]);
    expect(a.phases).toEqual([{ hpBelow: 0.5, ap: 10 }]);
    const b: Record<string, unknown> = {
      naturalAttack: nat,
      phases: [{ phase: 1, hp: 100 }, { phase: 2, hp: 100, attack: { name: 'Луч', damage: { min: 1, max: 2 } } }, { phase: 3, hp: 100 }],
    };
    expect(sanitizeAbilities(b, 't')).toEqual([]);
    const ph = b.phases as { hpBelow: number; attack?: { apCost: number } }[];
    expect(ph.map((p) => p.hpBelow)).toEqual([2 / 3, 1 / 3]);
    expect(ph[0]?.attack?.apCost).toBe(5);
  });

  it('scale/alpha/slowOnHit и пометки глав проходят без предупреждений', () => {
    const o: Record<string, unknown> = { scale: 1.5, alpha: 0.5, slowOnHit: { apLoss: 2 }, boss: true, finalBoss: true, flying: true, newSprite: 'x' };
    expect(sanitizeAbilities(o, 't')).toEqual([]);
    const bad: Record<string, unknown> = { alpha: 3 };
    expect(sanitizeAbilities(bad, 't')).toHaveLength(1);
    expect(bad.alpha).toBeUndefined();
  });

  it('allyUnit-объект — только пометка', () => {
    const o: Record<string, unknown> = { allyUnit: { when: 'flag', chapter: 7 } };
    expect(sanitizeAbilities(o, 't')).toEqual([]);
  });
});
