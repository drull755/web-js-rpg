import { describe, expect, it } from 'vitest';
import { t } from '../src/core/i18n';
import { derivedStats, newCharacter } from '../src/model/character';
import { getNpcDef } from '../src/npcs/content';
import { healPerHour, hoursToHeal, MAX_SLEEP_HOURS, restBlocked, restBlockFor, setRestGate, SLEEP_HOURS, sleepHeal } from '../src/rules/rest';

describe('сон', () => {
  it('восстанавливает ОЗ по 2 + Вын/2 в час, не выше максимума', () => {
    const c = newCharacter('Тест');
    const max = derivedStats(c).maxHp;
    c.hp = 1;
    const rate = healPerHour(c);
    expect(rate).toBe(2 + Math.floor(c.attributes.end / 2));
    const h = hoursToHeal(c);
    expect(h).toBe(Math.min(MAX_SLEEP_HOURS, Math.ceil((max - 1) / rate)));
    expect(sleepHeal(c, 1)).toBe(rate);
    sleepHeal(c, 100);
    expect(c.hp).toBe(max);
    expect(hoursToHeal(c)).toBe(0);
  });

  it('сон на 1, 6, 12 и 24 часа: лечит по часам, у каждого варианта есть подпись', () => {
    expect([...SLEEP_HOURS]).toEqual([1, 6, 12, 24]);
    for (const h of SLEEP_HOURS) {
      const c = newCharacter('Тест');
      c.level = 40;
      c.hp = 1;
      expect(sleepHeal(c, h)).toBe(h * healPerHour(c));
      expect(t(`pda.sleep.for.${h}`)).toContain(String(h));
    }
  });

  it('карта может запретить сон', () => {
    expect(restBlocked()).toBeNull();
    setRestGate(() => 'pda.sleep.enemies');
    expect(restBlocked()).toBe('pda.sleep.enemies');
    setRestGate(null);
    expect(restBlocked()).toBeNull();
  });
});

describe('спать можно только в зачищенной локации', () => {
  const unit = (x: number, over: { alive?: boolean; faction?: string } = {}) => ({ alive: true, faction: 'hostile', pos: { x, y: 0 }, ...over });
  const near = (x: number): boolean => x < 5;

  it('живой враг мешает, даже если его не видно', () => {
    expect(restBlockFor(false, [unit(20)], near)).toBe('pda.sleep.uncleared');
    expect(restBlockFor(false, [unit(20), unit(2)], near)).toBe('pda.sleep.enemies');
  });

  it('в бою нельзя', () => {
    expect(restBlockFor(true, [], near)).toBe('pda.sleep.enemies');
  });

  it('убитые и союзники не мешают', () => {
    expect(restBlockFor(false, [], near)).toBeNull();
    expect(restBlockFor(false, [unit(2, { alive: false }), unit(20, { alive: false }), unit(3, { faction: 'player_ally' })], near)).toBeNull();
  });
});

describe('сюжетных NPC убить нельзя', () => {
  it.each(['trader_jay', 'guard_bogdan', 'medic_lena', 'farmer_gleb', 'barkeep_zoya', 'villager_bors', 'villager_kesha', 'road_trader', 'rust_gunsmith'])(
    '%s — essential',
    (id) => expect(getNpcDef(id).essential).toBe(true),
  );
  it('рейдер у ворот остаётся противником (бой — вариант решения)', () => {
    expect(getNpcDef('raider_gate').essential).toBeFalsy();
  });
});
