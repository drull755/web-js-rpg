import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { decide, decideAction } from '../src/ai';
import { equippedItem } from '../src/model/inventory';
import { cheb, lineOfFire } from '../src/ai/rulesBridge';
import { applyAction, currentCombatant, startCombat } from '../src/rules/combat/engine';
import type { Action, Combatant } from '../src/rules/combat/types';
import { asciiMap, enemy, newLog, openMap, player, resetIds, runBattle, runTurn, stateOf } from './ai-fixtures';

describe('ИИ: профили', () => {
  it('зверь идёт в ближний бой и кусает', () => {
    const map = openMap(20, 12);
    const p = player({ x: 2, y: 5 });
    const dog = enemy('mad_dog', { x: 9, y: 5 });
    const state = stateOf([p, dog], dog.id);
    const log = newLog();
    runTurn(state, map, new Rng(3), log);
    expect(log.errors).toEqual([]);
    expect(cheb(dog.pos, p.pos)).toBe(1);
    expect(log.actions.some((a) => a.action.type === 'attack' && a.action.target === p.id)).toBe(true);
  });

  it('зверь обходит стену, а не упирается в неё', () => {
    const map = asciiMap([
      '..............',
      '......#.......',
      '......#.......',
      '..P...#...D...',
      '......#.......',
      '......#.......',
      '..............',
    ]);
    const p = player({ x: 2, y: 3 });
    const dog = enemy('mad_dog', { x: 10, y: 3 });
    const state = stateOf([p, dog], dog.id);
    const log = newLog();
    const start = cheb(dog.pos, p.pos);
    runTurn(state, map, new Rng(5), log);
    expect(log.errors).toEqual([]);
    expect(log.actions[0]?.action.type).toBe('move');
    expect(cheb(dog.pos, p.pos)).toBeLessThan(start);
    for (let i = 0; i < 2 && cheb(dog.pos, p.pos) > 1; i++) {
      dog.ap = dog.maxAp;
      runTurn(state, map, new Rng(6 + i), log);
    }
    expect(log.errors).toEqual([]);
    expect(cheb(dog.pos, p.pos)).toBe(1);
  });

  it('тактик выбирает клетку с укрытием и линией огня', () => {
    // Стрелок за стеной (нет линии огня); ящик c в (7,2) укрывает клетку (8,2) от игрока в (1,2).
    // Клетка (8,2) в 3 шагах: после подхода остаются ОД на выстрел.
    const map = asciiMap([
      '..............',
      '..............',
      '.......c......',
      '.......###....',
      '.......###....',
      '.......###....',
      '.......###....',
      '.......###....',
    ]);
    const p = player({ x: 1, y: 2 });
    const t = enemy('raider_gunner', { x: 11, y: 3 }, { ai: 'tactical' });
    expect(lineOfFire(map, p.pos, t.pos).clear).toBe(false);
    const state = stateOf([p, t], t.id);
    const log = newLog();
    runTurn(state, map, new Rng(11), log);
    expect(log.errors).toEqual([]);
    const lof = lineOfFire(map, p.pos, t.pos);
    expect(lof.clear).toBe(true);
    expect(lof.cover).toBeGreaterThan(0);
    expect(t.pos).toEqual({ x: 8, y: 2 });
  });

  it('трус при низком HP убегает, а со здоровьем — дерётся', () => {
    const map = openMap(24, 12);
    const mk = (hp: number): { p: Combatant; s: Combatant } => ({
      p: player({ x: 10, y: 6 }),
      s: enemy('scavenger', { x: 12, y: 6 }, { hp }),
    });
    const low = mk(3);
    const st1 = stateOf([low.p, low.s], low.s.id);
    expect(decideAction(st1, map, low.s.id, new Rng(1)).type).toBe('move');
    const log = newLog();
    runTurn(st1, map, new Rng(1), log);
    expect(log.errors).toEqual([]);
    expect(cheb(low.s.pos, low.p.pos)).toBeGreaterThan(4);
    expect(log.actions.some((a) => a.action.type === 'attack')).toBe(false);

    const healthy = mk(14);
    const st2 = stateOf([healthy.p, healthy.s], healthy.s.id);
    const log2 = newLog();
    runTurn(st2, map, new Rng(1), log2);
    expect(log2.errors).toEqual([]);
    expect(log2.actions.some((a) => a.action.type === 'attack')).toBe(true);
  });

  it('трус бежит, когда все союзники погибли', () => {
    const map = openMap(30, 12);
    const p = player({ x: 8, y: 6 });
    const s = enemy('scavenger', { x: 11, y: 6 });
    const ally = enemy('raider_knife', { x: 12, y: 8 });
    ally.alive = false;
    ally.hp = 0;
    const state = stateOf([p, s, ally], s.id);
    const log = newLog();
    runTurn(state, map, new Rng(4), log);
    expect(log.errors).toEqual([]);
    expect(log.actions.some((a) => a.action.type === 'attack')).toBe(false);
    expect(cheb(s.pos, p.pos)).toBeGreaterThan(3);
  });

  it('враг не пытается «сбежать» действием flee — движок разрешает его только игроку', () => {
    const map = openMap(16, 10);
    const p = player({ x: 5, y: 5 });
    const s = enemy('scavenger', { x: 15, y: 5 }, { hp: 2 });
    expect(decideAction(stateOf([p, s], s.id), map, s.id, new Rng(2)).type).not.toBe('flee');
  });

  it('медик лечит раненого союзника рядом', () => {
    const map = openMap(20, 12);
    const p = player({ x: 1, y: 6 });
    const medic = enemy('raider_medic', { x: 14, y: 6 });
    const hurt = enemy('raider_knife', { x: 13, y: 6 }, { hp: 5 });
    const a = decideAction(stateOf([p, medic, hurt], medic.id), map, medic.id, new Rng(7));
    expect(a.type).toBe('useItem');
    if (a.type === 'useItem') expect(a.target).toBe(hurt.id);
  });

  it('медик подходит к раненому и лечит его', () => {
    const map = openMap(20, 12);
    const p = player({ x: 1, y: 6 });
    const medic = enemy('raider_medic', { x: 17, y: 9 });
    const hurt = enemy('raider_knife', { x: 13, y: 6 }, { hp: 4 });
    const state = stateOf([p, medic, hurt], medic.id);
    const log = newLog();
    runTurn(state, map, new Rng(8), log);
    expect(log.errors).toEqual([]);
    expect(hurt.hp).toBeGreaterThan(4);
  });

  it('нет патронов в магазине → перезарядка', () => {
    const map = openMap(16, 10);
    const p = player({ x: 2, y: 5 });
    const g = enemy('raider_gunner', { x: 7, y: 5 }, { ai: 'tactical' });
    const zip = equippedItem(g.inventory, 'weapon1');
    if (zip) zip.loaded = 0;
    expect(decideAction(stateOf([p, g], g.id), map, g.id, new Rng(9)).type).toBe('reload');
  });

  it('нет патронов вовсе → переход на нож и ближний бой', () => {
    const map = openMap(16, 10);
    const p = player({ x: 2, y: 5 });
    const g = enemy('raider_gunner', { x: 5, y: 5 }, { ai: 'aggressive' });
    const zip = equippedItem(g.inventory, 'weapon1');
    if (zip) zip.loaded = 0;
    g.inventory.items = g.inventory.items.filter((s) => s.defId !== 'ammo_scrap');
    const state = stateOf([p, g], g.id);
    const log = newLog();
    runTurn(state, map, new Rng(10), log);
    expect(log.errors).toEqual([]);
    const types = log.actions.map((x) => x.action.type);
    expect(types).toContain('switchWeapon');
    expect(types).not.toContain('reload');
    expect(types).toContain('attack');
    expect(cheb(g.pos, p.pos)).toBe(1);
  });

  it('турель не двигается, только стреляет', () => {
    const map = openMap(20, 10);
    const p = player({ x: 3, y: 5 });
    const tur = enemy('auto_turret', { x: 10, y: 5 });
    const state = stateOf([p, tur], tur.id);
    const log = newLog();
    runTurn(state, map, new Rng(12), log);
    expect(log.errors).toEqual([]);
    expect(log.actions.some((a) => a.action.type === 'move')).toBe(false);
    expect(log.actions.some((a) => a.action.type === 'attack')).toBe(true);
  });

  it('без полезных действий завершает ход, не тратя ОД', () => {
    // Враг за глухой стеной, дойти и выстрелить нельзя.
    const map = asciiMap(['....#....', '....#....', '....#....']);
    const p = player({ x: 1, y: 1 });
    const g = enemy('raider_gunner', { x: 7, y: 1 }, { ai: 'tactical' });
    expect(decide(stateOf([p, g], g.id), map, g.id, new Rng(13)).action.type).toBe('endTurn');
  });

  it('враг, не знающий об игроке, не действует', () => {
    const map = openMap(12, 6);
    const p = player({ x: 1, y: 3 });
    const g = enemy('raider_knife', { x: 4, y: 3 });
    g.aware = false;
    expect(decideAction(stateOf([p, g], g.id), map, g.id, new Rng(14)).type).toBe('endTurn');
  });
});

/** Арена 28×16 со стенами и ящиками. */
function arena() {
  return asciiMap([
    '............................',
    '............................',
    '.....c..........#...........',
    '.....c..........#.....c.....',
    '................#...........',
    '..........cc................',
    '............................',
    '....###.............###.....',
    '............................',
    '..........C.......cc........',
    '................#...........',
    '.....c..........#.....c.....',
    '................#...........',
    '............................',
    '............................',
    '............................',
  ]);
}

/** Игрок (под ИИ) с союзниками против рейдеров: все профили в одном бою. */
function teams(ox = 0, oy = 0): Combatant[] {
  const P = (x: number, y: number) => ({ x: x + ox, y: y + oy });
  return [
    player(P(6, 7), { ai: 'tactical', attrs: { agi: 7, per: 7 } }),
    enemy('raider_boss', P(7, 9), { faction: 'player', ai: 'aggressive' }),
    enemy('raider_medic', P(5, 8), { faction: 'player' }),
    enemy('mad_dog', P(8, 5), { faction: 'player' }),
    enemy('raider_gunner', P(17, 4)),
    enemy('raider_knife', P(18, 8)),
    enemy('raider_medic', P(19, 10)),
    enemy('scavenger', P(16, 12)),
    enemy('acid_beetle', P(15, 6)),
  ];
}

describe('ИИ: детерминизм и производительность', () => {
  const battle = (seed: number): Action[] => {
    resetIds();
    // uid предметов растут глобальным счётчиком модели — сравниваем без них.
    return runBattle(teams(), arena(), new Rng(seed)).actions.map((a) => (a.action.type === 'useItem' ? { ...a.action, itemUid: '*' } : a.action));
  };

  it('одинаковый сид — одинаковый бой', () => {
    const a = battle(42);
    expect(a.length).toBeGreaterThan(10);
    expect(JSON.stringify(battle(42))).toBe(JSON.stringify(a));
  });

  it('решение укладывается в 50 мс на существо', () => {
    // Большая карта 96×96 с укрытиями и стенами, 9 участников; меряем каждое решение нескольких раундов.
    const rows = Array.from({ length: 96 }, (_, y) =>
      Array.from({ length: 96 }, (_, x) => ((x * 7 + y * 13) % 29 === 0 ? 'c' : (x * 3 + y * 5) % 41 === 0 ? '#' : '.')).join(''),
    );
    const map = asciiMap(rows);
    const rng = new Rng(77);
    const { state } = startCombat(teams(30, 40), map, rng, { surprise: false });
    const times: number[] = [];
    for (let k = 0; k < 400 && !state.over && state.round <= 3; k++) {
      const who = currentCombatant(state);
      if (!who) break;
      const t0 = performance.now();
      const action = decideAction(state, map, who.id, rng);
      times.push(performance.now() - t0);
      const ev = applyAction(state, map, rng, action);
      if (ev[0]?.type === 'error') applyAction(state, map, rng, { type: 'endTurn' });
    }
    times.sort((a, b) => a - b);
    const worst = times[times.length - 1] ?? 0;
    const median = times[Math.floor(times.length / 2)] ?? 0;
    console.info(`ИИ: ${times.length} решений, медиана ${median.toFixed(2)} мс, худшее ${worst.toFixed(2)} мс`);
    expect(times.length).toBeGreaterThan(20);
    expect(worst).toBeLessThan(50);
  });
});

describe('ИИ против ИИ на движке', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])('бой заканчивается за разумное число раундов (сид %i)', (seed) => {
    const r = runBattle(teams(), arena(), new Rng(seed), 60);
    expect(r.errors).toEqual([]);
    expect(r.state.over).toBe(true);
    expect(r.rounds).toBeLessThanOrEqual(40);
    expect(r.maxActionsPerTurn).toBeLessThan(20);
  });
});
