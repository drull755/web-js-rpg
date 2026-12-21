/** Боевые возможности §5.10: allyUnit (сюжетный отряд), nonLethal («Оглушить»), загрузка схемы. */
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { decide } from '../src/ai';
import { applyAction, canStun, combatXp, endCombatRewards } from '../src/rules/combat/engine';
import { sanitizeAbilities } from '../src/rules/combat/abilitySchema';
import { allEnemyDefs, enemyContentWarnings, PLAYER_ID, registerEnemyDef } from '../src/rules/combat/enemies';
import { previewAttack } from '../src/rules/combat/rules';
import { def, fight, mk, player, turnOf, MAP } from './combat-ab-fixtures';
import { runBattle } from './ai-fixtures';
import { addItem, equip } from '../src/model/inventory';

describe('allyUnit', () => {
  const friend = def('t_ally', { allyUnit: true, ai: 'tactical', skills: { melee: 80 }, maxHp: 60,
    naturalAttack: { name: 'Штык', damage: { min: 6, max: 9 }, damageType: 'normal', apCost: 3, range: 1 } });

  it('фракция player_ally: игрок не может его атаковать, враги — могут', () => {
    const a = mk(friend, { x: 4, y: 5 });
    expect(a.faction).toBe('player_ally');
    const p = player({ x: 3, y: 5 });
    const e = mk(def('t_raider', {}), { x: 5, y: 5 });
    const { state } = fight([p, a, e]);
    expect(previewAttack(state, MAP, PLAYER_ID, a.id).allowed).toBe(false);
    expect(previewAttack(state, MAP, e.id, a.id).reason).not.toBe(previewAttack(state, MAP, PLAYER_ID, a.id).reason);
  });

  it('ИИ союзника бьёт врагов игрока, а не игрока', () => {
    const p = player({ x: 2, y: 2 });
    const a = mk(friend, { x: 6, y: 5 });
    const e = mk(def('t_raider2', {}), { x: 7, y: 5 });
    const { state } = fight([a, p, e]);
    const c = decide(state, MAP, a.id, new Rng(1));
    expect(c.action).toMatchObject({ type: 'attack', target: e.id });
  });

  it('враги, видящие только союзника, не теряют бой; опыта и трупа союзник не даёт', () => {
    const p = player({ x: 0, y: 0 });
    const a = mk(friend, { x: 15, y: 9 });
    const e = mk(def('t_raider3', { sight: 6 }), { x: 17, y: 9 });
    const { state } = fight([p, a, e]);
    turnOf(state, e.id);
    expect(e.aware).toBe(true);
    expect(state.over).toBe(false);
    a.alive = false;
    expect(combatXp(state)).toBe(0);
    expect(endCombatRewards(state, new Rng(1)).containers).toHaveLength(0);
  });

  it('бой ИИ против ИИ с союзником проходит без ошибок движка', () => {
    const p = player({ x: 2, y: 5 }, { ai: 'tactical' });
    const a = mk(friend, { x: 3, y: 6 });
    const e1 = mk('raider_knife', { x: 14, y: 5 });
    const e2 = mk('raider_knife', { x: 15, y: 6 });
    const r = runBattle([p, a, e1, e2], MAP, new Rng(11));
    expect(r.errors).toEqual([]);
    expect(r.state.over).toBe(true);
  });
});

describe('nonLethal: «Оглушить»', () => {
  const sleeper = def('t_sleeper', { nonLethal: true, maxHp: 6, lootTable: 'corpse_raider', equipment: ['knife'] });
  const keepLoot = def('t_sleeper_loot', { nonLethal: { loot: true, flag: 'ch4_spared' }, maxHp: 6, lootTable: 'corpse_raider', equipment: ['knife'] });

  function melee() {
    const p = player({ x: 4, y: 5 });
    p.character.skillInvested.melee = 200;
    const knife = addItem(p.inventory, 'knife', 1);
    equip(p.inventory, knife.uid, 'weapon1');
    return p;
  }

  it('доступно только в ближнем бою и только против nonLethal', () => {
    const p = melee();
    const s = mk(sleeper, { x: 5, y: 5 });
    const r = mk(def('t_plain_r', {}), { x: 5, y: 6 });
    expect(canStun(p, s)).toBe(true);
    expect(canStun(p, r)).toBe(false);
    const gun = player({ x: 4, y: 5 });
    expect(canStun(gun, s)).toBe(false);
  });

  it('при 0 ОЗ враг падает без сознания: не убит, без трупа с лутом, опыт есть', () => {
    const p = melee();
    const s = mk(sleeper, { x: 5, y: 5 }, 1);
    const anchorE = mk(def('t_far', {}), { x: 19, y: 11 });
    const { state } = fight([p, s, anchorE]);
    let ev = applyAction(state, MAP, new Rng(1), { type: 'attack', target: s.id, stun: true });
    for (let i = 2; i < 8 && s.alive; i++) {
      p.ap = p.maxAp;
      ev = applyAction(state, MAP, new Rng(i), { type: 'attack', target: s.id, stun: true });
    }
    expect(s.alive).toBe(false);
    expect(s.downed).toBe(true);
    expect(ev.some((e) => e.type === 'death' && e.downed)).toBe(true);
    expect(endCombatRewards(state, new Rng(1)).containers.find((c) => c.id === `corpse:${s.id}`)).toBeUndefined();
    expect(combatXp(state)).toBe(40);
  });

  it('обычный удар убивает; loot: true оставляет труп', () => {
    const p = melee();
    const s = mk(keepLoot, { x: 5, y: 5 }, 1);
    const k = mk(sleeper, { x: 5, y: 4 }, 1);
    const { state } = fight([p, s, k, mk(def('t_far2', {}), { x: 19, y: 11 })]);
    for (let i = 1; i < 8 && k.alive; i++) {
      p.ap = p.maxAp;
      applyAction(state, MAP, new Rng(i), { type: 'attack', target: k.id });
    }
    expect(k.downed).toBeFalsy();
    for (let i = 1; i < 8 && s.alive; i++) {
      p.ap = p.maxAp;
      applyAction(state, MAP, new Rng(i), { type: 'attack', target: s.id, stun: true });
    }
    expect(s.downed).toBe(true);
    const corpses = endCombatRewards(state, new Rng(3)).containers.map((c) => c.id);
    expect(corpses).toContain(`corpse:${s.id}`);
    expect(corpses).toContain(`corpse:${k.id}`); // убитый обычным ударом — труп как у всех
  });

  it('«Оглушить» по обычному врагу — ошибка', () => {
    const p = melee();
    const r = mk(def('t_plain_r2', {}), { x: 5, y: 5 });
    const { state } = fight([p, r]);
    const ev = applyAction(state, MAP, new Rng(1), { type: 'attack', target: r.id, stun: true });
    expect(ev).toHaveLength(1);
    expect(ev[0]?.type).toBe('error');
  });
});

describe('схема возможностей', () => {
  it('неизвестное поле — предупреждение, кривая возможность отключается, загрузка не падает', () => {
    const o: Record<string, unknown> = { id: 'x', summon: { every: 2 }, glow: true, tint: '#ffffff' };
    const w = sanitizeAbilities(o, 'test');
    expect(w.some((s) => s.includes('glow'))).toBe(true);
    expect(w.some((s) => s.includes('summon'))).toBe(true);
    expect(o.summon).toBeUndefined();
    expect(o.tint).toBe('#ffffff');
    expect(registerEnemyDef({ id: 'bad', name: 'x' }).length).toBeGreaterThan(0);
  });

  it('контент врагов загружается; предупреждения схемы перечислены', () => {
    expect(allEnemyDefs().length).toBeGreaterThan(0);
    // Сводка для сессии врагов: что движок не понял в content/enemies/*.json.
    const warns = enemyContentWarnings().filter((w) => w.startsWith('content/'));
    if (warns.length) console.warn(`Схема врагов (${warns.length}):\n${warns.join('\n')}`);
    expect(Array.isArray(warns)).toBe(true);
  });
});
