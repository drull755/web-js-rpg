/** Боевые возможности §5.10 на клетках: telegraph, burrow, deathCloud, zone (завеса), mines. */
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { applyAction } from '../src/rules/combat/engine';
import { cellHazard, mineVisibleTo } from '../src/rules/combat/abilities';
import { PLAYER_ID } from '../src/rules/combat/enemies';
import { previewAttack } from '../src/rules/combat/rules';
import { abilityKinds, anchor, def, fight, mk, nextTurnOf, player, turnOf, MAP } from './combat-ab-fixtures';

describe('telegraph', () => {
  const id = def('t_hammer', { telegraph: { every: 3, radius: 1, range: 12, damage: { min: 10, max: 10 }, damageType: 'normal' } });

  it('подсвечивает клетки вокруг цели на ход вперёд и бьёт по ним в начале следующего хода', () => {
    const p = player({ x: 5, y: 5 });
    const b = mk(id, { x: 12, y: 5 });
    const { state } = fight([p, b]);
    const ev = turnOf(state, b.id);
    expect(abilityKinds(ev)).toContain('telegraph');
    const tg = state.telegraphs![0]!;
    expect(tg.cells).toHaveLength(9);
    expect(tg.cells.some((c) => c.x === 5 && c.y === 5)).toBe(true);
    // ИИ союзников видит опасность клетки.
    expect(cellHazard(state, p, { x: 5, y: 5 })).toBeGreaterThan(0);
    const hp = p.hp;
    const ev2 = nextTurnOf(state, b.id);
    expect(abilityKinds(ev2)).toContain('strike');
    expect(p.hp).toBe(hp - 10);
    expect(state.telegraphs).toHaveLength(0);
  });

  it('игрок успевает отойти — удар мимо', () => {
    const p = player({ x: 5, y: 5 });
    const b = mk(id, { x: 12, y: 5 });
    const { state } = fight([p, b]);
    turnOf(state, b.id);
    turnOf(state, PLAYER_ID);
    applyAction(state, MAP, new Rng(1), { type: 'move', path: [{ x: 4, y: 5 }, { x: 3, y: 5 }] });
    const hp = p.hp;
    nextTurnOf(state, b.id);
    expect(p.hp).toBe(hp);
  });

  it('носитель погиб — отметка снимается', () => {
    const p = player({ x: 5, y: 5 });
    const b = mk(id, { x: 12, y: 5 });
    const { state } = fight([p, b]);
    turnOf(state, b.id);
    turnOf(state, PLAYER_ID);
    b.alive = false;
    applyAction(state, MAP, new Rng(1), { type: 'crouch' });
    expect(state.telegraphs).toHaveLength(0);
  });
});

describe('burrow', () => {
  it('уходит под землю (неуязвим, ход пропущен), выныривает с ударом по отмеченной области', () => {
    const id = def('t_maw', { burrow: { every: 2, radius: 1, damage: { min: 7, max: 7 } } });
    const p = player({ x: 5, y: 5 });
    const b = mk(id, { x: 10, y: 5 });
    const { state } = fight([p, b]);
    turnOf(state, b.id); // ход 1 — рано
    expect(b.ab?.burrowed).toBeFalsy();
    const ev = nextTurnOf(state, b.id); // ход 2 — под землю
    expect(abilityKinds(ev)).toContain('burrow');
    expect(b.ab?.invulnerable).toBe(true);
    expect(b.hidden).toBe(true);
    expect(b.ap).toBe(0);
    turnOf(state, PLAYER_ID);
    expect(previewAttack(state, MAP, PLAYER_ID, b.id).allowed).toBe(false);
    const hp = p.hp;
    const ev2 = nextTurnOf(state, b.id);
    expect(abilityKinds(ev2)).toContain('emerge');
    expect(p.hp).toBe(hp - 7);
    expect(b.hidden).toBeFalsy();
    expect(Math.max(Math.abs(b.pos.x - 5), Math.abs(b.pos.y - 5))).toBeLessThanOrEqual(2);
  });
});

describe('deathCloud', () => {
  it('при смерти — ядовитое облако на N раундов, урон в начале хода стоящим в нём', () => {
    const id = def('t_spore', { deathCloud: { radius: 1, turns: 2, damage: 5, damageType: 'poison' } });
    const p = player({ x: 5, y: 5 });
    const b = mk(id, { x: 6, y: 5 }, 1);
    const { state } = fight([p, b, anchor()]);
    // Добиваем в упор.
    let ev = applyAction(state, MAP, new Rng(1), { type: 'attack', target: b.id });
    for (let i = 2; i < 20 && b.alive; i++) {
      p.ap = p.maxAp;
      ev = applyAction(state, MAP, new Rng(i), { type: 'attack', target: b.id });
    }
    expect(b.alive).toBe(false);
    expect(abilityKinds(ev)).toContain('zone');
    expect(state.zones?.[0]?.cells).toHaveLength(9);
    const hp = p.hp;
    nextTurnOf(state, PLAYER_ID);
    expect(p.hp).toBe(hp - 5);
    // Через 2 раунда облако рассеивается.
    nextTurnOf(state, PLAYER_ID);
    nextTurnOf(state, PLAYER_ID);
    expect(state.zones).toHaveLength(0);
  });
});

describe('zone (пыльная завеса)', () => {
  it('раз в N ходов завеса 3×3 вокруг цели: −20 к попаданию из неё и по ней', () => {
    const id = def('t_caller', { zone: { every: 3, radius: 1, turns: 2, hit: -20, range: 8 } });
    const p = player({ x: 5, y: 5 });
    const b = mk(id, { x: 9, y: 5 });
    const { state } = fight([p, b]);
    const before = previewAttack(state, MAP, PLAYER_ID, b.id).hitChance;
    turnOf(state, b.id);
    expect(state.zones?.[0]?.kind).toBe('veil');
    turnOf(state, PLAYER_ID);
    b.dodgeBonus = 0; // уклонение за неистраченные ОД — отдельно
    const after = previewAttack(state, MAP, PLAYER_ID, b.id).hitChance;
    expect(before - after).toBe(Math.min(20, before - 5));
  });
});

describe('mines', () => {
  it('ставит мину на свою клетку; противник, наступивший на неё, обрывает ход и получает урон', () => {
    const id = def('t_sapper', { mines: { every: 1, damage: { min: 9, max: 9 }, detectPer: 9 } });
    const p = player({ x: 3, y: 5 });
    const b = mk(id, { x: 6, y: 5 });
    const { state } = fight([p, b]);
    turnOf(state, b.id);
    expect(state.mines).toHaveLength(1);
    b.pos = { x: 6, y: 7 }; // ушёл с мины
    turnOf(state, PLAYER_ID);
    expect(mineVisibleTo(state.mines![0]!, p)).toBe(false); // Восприятие 5 < 9
    const hp = p.hp;
    const ev = applyAction(state, MAP, new Rng(1), { type: 'move', path: [{ x: 4, y: 5 }, { x: 5, y: 5 }, { x: 6, y: 5 }, { x: 7, y: 5 }] });
    expect(abilityKinds(ev)).toContain('mineBlast');
    expect(p.pos).toEqual({ x: 6, y: 5 });
    expect(p.hp).toBe(hp - 9);
    expect(state.mines).toHaveLength(0);
  });
});
