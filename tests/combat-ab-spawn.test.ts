/** Боевые возможности §5.10: tint, summon, build, decoys, phases. */
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { applyAction, combatXp, endCombatRewards } from '../src/rules/combat/engine';
import { applyPhase } from '../src/rules/combat/abilities';
import { PLAYER_ID } from '../src/rules/combat/enemies';
import { abilityKinds, anchor, def, fight, mk, nextTurnOf, player, turnOf, MAP } from './combat-ab-fixtures';

describe('tint', () => {
  it('оттенок из определения попадает в участника', () => {
    const id = def('t_tinted', { tint: '#9fb8d8' });
    expect(mk(id, { x: 1, y: 1 }).tint).toBe('#9fb8d8');
  });
});

describe('summon', () => {
  const boss = def('t_summoner', { summon: { enemy: 'giant_rat', every: 2, count: 2, max: 3, first: 1 } });

  it('вызывает врагов рядом с собой раз в K ходов, с лимитом живых', () => {
    const p = player({ x: 1, y: 1 });
    const b = mk(boss, { x: 8, y: 5 });
    const { state } = fight([p, b]);
    const ev1 = turnOf(state, b.id);
    expect(abilityKinds(ev1)).toContain('summon');
    const rats = Object.values(state.combatants).filter((c) => c.enemyDefId === 'giant_rat');
    expect(rats).toHaveLength(2);
    for (const r of rats) {
      expect(Math.max(Math.abs(r.pos.x - b.pos.x), Math.abs(r.pos.y - b.pos.y))).toBeLessThanOrEqual(2);
      expect(r.faction).toBe('hostile');
      expect(r.aware).toBe(true);
      expect(state.order).toContain(r.id);
    }
    // Ход 2 — рано (every 2); ход 3 — лимит 3 живых: добавится только один.
    expect(abilityKinds(nextTurnOf(state, b.id))).not.toContain('summon');
    nextTurnOf(state, b.id);
    expect(Object.values(state.combatants).filter((c) => c.enemyDefId === 'giant_rat' && c.alive)).toHaveLength(3);
  });

  it('призванные не дают опыта и лута', () => {
    const p = player({ x: 1, y: 1 });
    const b = mk(boss, { x: 8, y: 5 });
    const { state } = fight([p, b]);
    turnOf(state, b.id);
    for (const c of Object.values(state.combatants)) if (c.enemyDefId === 'giant_rat') c.alive = false;
    expect(combatXp(state)).toBe(0);
    expect(endCombatRewards(state, new Rng(1)).containers).toHaveLength(0);
  });
});

describe('build', () => {
  it('ставит стационарную турель с долей ОЗ', () => {
    const id = def('t_builder', { build: { enemy: 'auto_turret', every: 3, hpFraction: 0.5, first: 1 } });
    const p = player({ x: 1, y: 1 });
    const b = mk(id, { x: 8, y: 5 });
    const { state } = fight([p, b]);
    const ev = turnOf(state, b.id);
    expect(abilityKinds(ev)).toContain('build');
    const t = Object.values(state.combatants).find((c) => c.enemyDefId === 'auto_turret')!;
    expect(t.hp).toBe(Math.round(t.maxHp * 0.5));
  });
});

describe('decoys', () => {
  it('копии с 1 ОЗ, их атаки не попадают, при смерти носителя исчезают', () => {
    const id = def('t_echo', { decoys: { count: 2 } });
    const p = player({ x: 1, y: 1 });
    const b = mk(id, { x: 2, y: 2 });
    const { state } = fight([p, b, anchor()]);
    turnOf(state, b.id);
    const copies = Object.values(state.combatants).filter((c) => c.ab?.decoyOf === b.id);
    expect(copies).toHaveLength(2);
    expect(copies.every((c) => c.maxHp === 1 && c.name === b.name)).toBe(true);
    // Копия атакует игрока вплотную — всегда мимо.
    const copy = copies[0]!;
    copy.pos = { x: 1, y: 2 };
    turnOf(state, copy.id);
    for (let i = 0; i < 3; i++) {
      const ev = applyAction(state, MAP, new Rng(i), { type: 'attack', target: PLAYER_ID });
      expect(ev.some((e) => e.type === 'hit')).toBe(false);
    }
    b.alive = false;
    b.hp = 0;
    turnOf(state, PLAYER_ID);
    expect(copies.every((c) => !c.alive)).toBe(true);
    expect(combatXp(state)).toBe(40); // только носитель, без копий
  });
});

describe('phases', () => {
  const id = def('t_phaser', {
    maxHp: 100, armor: { threshold: 4, resist: {} }, tint: '#808080',
    phases: [
      { hpBelow: 0.5, ai: 'brute', ap: 11, armor: { threshold: 0, resist: {} }, sprite: 'enemy-raider-brute', tint: '#ff8060', log: 'Оболочка трескается!' },
      { hpBelow: 0.2, spawn: ['giant_rat'], name: 'Пилот' },
    ],
  });

  it('по порогу ОЗ меняет профиль, ОД, броню, кадр и оттенок, пишет в лог', () => {
    const p = player({ x: 1, y: 1 });
    const b = mk(id, { x: 2, y: 1 });
    const { state } = fight([p, b]);
    b.hp = 49;
    const ev = applyAction(state, MAP, new Rng(1), { type: 'crouch' });
    const ph = ev.find((e) => e.type === 'ability' && e.kind === 'phase');
    expect(ph && 'log' in ph ? ph.log : '').toBe('Оболочка трескается!');
    expect(b.ai).toBe('brute');
    expect(b.maxAp).toBe(11);
    expect(b.naturalArmor?.threshold).toBe(0);
    expect(b.sprite).toBe('enemy-raider-brute');
    expect(b.tint).toBe('#ff8060');
    expect(b.ab?.phase).toBe(0);
    // Повторно не срабатывает.
    expect(abilityKinds(applyAction(state, MAP, new Rng(1), { type: 'crouch' }))).not.toContain('phase');
  });

  it('вторая фаза призывает и переименовывает; несколько порогов за раз — по очереди', () => {
    const p = player({ x: 1, y: 1 });
    const b = mk(id, { x: 2, y: 1 });
    const { state } = fight([p, b]);
    b.hp = 10;
    const ev = applyAction(state, MAP, new Rng(1), { type: 'crouch' });
    expect(abilityKinds(ev).filter((k) => k === 'phase')).toHaveLength(2);
    expect(b.name).toBe('Пилот');
    expect(Object.values(state.combatants).some((c) => c.enemyDefId === 'giant_rat')).toBe(true);
  });

  it('API глав: applyPhase ставит фазу сразу (фаза 1 пропущена)', () => {
    const b = mk(id, { x: 2, y: 1 });
    applyPhase(undefined, undefined, undefined, b, 0, []);
    expect(b.ab?.phase).toBe(0);
    expect(b.maxAp).toBe(11);
  });
});
