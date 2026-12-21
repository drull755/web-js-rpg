/**
 * Боевые возможности §5.10: aura, evasion, mark, shield, lifesteal, knockback, net, pull, repair,
 * dash, cloak, stealth, ambush, priorityTarget, погода (буря).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { decide } from '../src/ai';
import { applyAction } from '../src/rules/combat/engine';
import { concealedOutside } from '../src/rules/combat/abilities';
import { PLAYER_ID } from '../src/rules/combat/enemies';
import { effectiveSight, moveCost, previewAttack } from '../src/rules/combat/rules';
import { setWeather } from '../src/rules/weather';
import { abilityKinds, anchor, def, fight, mk, nextTurnOf, player, turnOf, MAP } from './combat-ab-fixtures';

const chance = (state: Parameters<typeof previewAttack>[0], a: string, t: string) => previewAttack(state, MAP, a, t).hitChance;

/** Шанс в середине диапазона, чтобы кламп 5..95 не съедал разницу. */
function midPlayer(x = 1, y = 5) {
  const p = player({ x, y }, { attrs: { per: 4 } });
  return p;
}

describe('aura', () => {
  it('«помехи» снижают попадание противников в радиусе, «пение» повышает союзникам', () => {
    const jam = def('t_jammer', { aura: { radius: 6, hit: -15, affects: 'enemies' } });
    const chant = def('t_chanter', { aura: [{ radius: 4, hit: 10, affects: 'allies' }] });
    const plain = def('t_plain', { skills: { melee: 20 } });
    const p = midPlayer();
    const target = mk(plain, { x: 8, y: 5 });
    const far = mk(jam, { x: 19, y: 0 });
    const { state } = fight([p, target, far]);
    const base = chance(state, PLAYER_ID, target.id);
    far.pos = { x: 4, y: 5 };
    expect(chance(state, PLAYER_ID, target.id)).toBe(base - 15);
    // Хорист рядом со своим: его атака по игроку +10.
    const c = mk(chant, { x: 4, y: 5 });
    state.combatants[c.id] = c;
    target.pos = { x: 2, y: 5 };
    const t0 = previewAttack(state, MAP, target.id, PLAYER_ID).hitChance;
    c.pos = { x: 19, y: 11 };
    expect(previewAttack(state, MAP, target.id, PLAYER_ID).hitChance).toBe(t0 - 10);
  });
});

describe('evasion', () => {
  it('штраф к попаданию, кроме огня и взрывов', () => {
    const id = def('t_midge', { evasion: 30 });
    const p = midPlayer();
    const e = mk(id, { x: 4, y: 5 });
    const plain = mk(def('t_plain2', {}), { x: 4, y: 6 });
    const { state } = fight([p, e, plain]);
    expect(chance(state, PLAYER_ID, plain.id) - chance(state, PLAYER_ID, e.id)).toBe(30);
  });
});

describe('mark', () => {
  it('пока носитель жив, все его союзники получают +hit по помеченному', () => {
    const spot = def('t_spotter', { mark: { hit: 20, range: 12 } });
    const shooter = def('t_shooter', { skills: { melee: 20 } });
    const p = midPlayer(5, 5);
    const d = mk(spot, { x: 12, y: 5 });
    const s = mk(shooter, { x: 6, y: 5 });
    const { state } = fight([p, d, s]);
    const before = previewAttack(state, MAP, s.id, PLAYER_ID).hitChance;
    const ev = turnOf(state, d.id);
    expect(abilityKinds(ev)).toContain('mark');
    p.dodgeBonus = 0; // бонус за неистраченные ОД не мешает сравнению
    expect(previewAttack(state, MAP, s.id, PLAYER_ID).hitChance).toBe(before + 20);
    d.alive = false;
    expect(previewAttack(state, MAP, s.id, PLAYER_ID).hitChance).toBe(before);
  });
});

describe('shield', () => {
  it('урон спереди (к ближайшему противнику) вдвое меньше, сбоку — полный', () => {
    const id = def('t_praetorian', { shield: { reduction: 0.5 }, maxHp: 500 });
    const p = player({ x: 4, y: 5 }, { weapon: 'pistol' });
    const e = mk(id, { x: 5, y: 5 });
    const { state } = fight([p, e, anchor()]);
    // Щит смотрит на игрока (влево).
    applyAction(state, MAP, new Rng(1), { type: 'crouch' });
    applyAction(state, MAP, new Rng(1), { type: 'crouch' });
    expect(e.ab?.facing).toEqual({ x: -1, y: 0 });
    const dmgs: number[] = [];
    for (let i = 0; i < 40; i++) {
      p.ap = p.maxAp;
      const ev = applyAction(state, MAP, new Rng(100 + i), { type: 'attack', target: e.id });
      for (const x of ev) if (x.type === 'hit' && !x.crit) dmgs.push(x.damage);
    }
    // Пистолет 9mm 6–12 по голой цели: спереди не больше 6.
    expect(dmgs.length).toBeGreaterThan(0);
    expect(Math.max(...dmgs)).toBeLessThanOrEqual(6);
  });
});

describe('lifesteal и knockback', () => {
  it('вампир лечится от урона, удар отбрасывает', () => {
    const leech = def('t_leech', { lifesteal: 0.5, knockback: { cells: 2 }, skills: { melee: 150 },
      naturalAttack: { name: 'Присоска', damage: { min: 8, max: 8 }, damageType: 'normal', apCost: 3, range: 1 } });
    const p = player({ x: 5, y: 5 });
    const e = mk(leech, { x: 6, y: 5 }, 10);
    const { state } = fight([e, p]);
    const ev = applyAction(state, MAP, new Rng(1), { type: 'attack', target: PLAYER_ID });
    expect(ev.some((x) => x.type === 'hit')).toBe(true);
    expect(e.hp).toBeGreaterThan(10);
    expect(abilityKinds(ev)).toContain('knockback');
    expect(p.pos).toEqual({ x: 3, y: 5 });
  });
});

describe('slowOnHit', () => {
  it('попадание отнимает ОД в начале следующего хода цели', () => {
    const frost = def('t_frost', { slowOnHit: { apLoss: 2 }, skills: { melee: 150 },
      naturalAttack: { name: 'Укус', damage: { min: 2, max: 2 }, damageType: 'normal', apCost: 3, range: 1 } });
    const p = player({ x: 5, y: 5 });
    const e = mk(frost, { x: 6, y: 5 });
    const { state } = fight([e, p]);
    const ev = applyAction(state, MAP, new Rng(1), { type: 'attack', target: PLAYER_ID });
    expect(ev.some((x) => x.type === 'hit')).toBe(true);
    expect(p.ab?.apLoss).toBe(2);
    applyAction(state, MAP, new Rng(1), { type: 'endTurn' });
    expect(p.ap).toBe(p.maxAp - 2);
  });
});

describe('net и pull', () => {
  it('сеть: цель теряет ОД на следующем ходу, раз в бой', () => {
    const id = def('t_catcher', { net: { range: 4, apLoss: 3 } });
    const p = player({ x: 5, y: 5 });
    const e = mk(id, { x: 8, y: 5 });
    const { state } = fight([p, e]);
    const ev = turnOf(state, e.id);
    expect(abilityKinds(ev)).toContain('net');
    turnOf(state, PLAYER_ID);
    expect(p.ap).toBe(p.maxAp - 3);
    nextTurnOf(state, e.id);
    turnOf(state, PLAYER_ID);
    expect(p.ap).toBe(p.maxAp);
  });

  it('крюк подтягивает цель вплотную раз в N ходов', () => {
    const id = def('t_crane', { pull: { range: 6, every: 3 } });
    const p = player({ x: 3, y: 5 });
    const e = mk(id, { x: 8, y: 5 });
    const { state } = fight([p, e]);
    const ev = turnOf(state, e.id);
    expect(abilityKinds(ev)).toContain('pull');
    expect(p.pos).toEqual({ x: 7, y: 5 });
  });
});

describe('repair', () => {
  it('чинит раненую машину своей стороны, не лечит людей', () => {
    const drone = def('t_drone', { repair: { amount: 10 }, mechanical: true });
    const p = player({ x: 1, y: 1 });
    const d = mk(drone, { x: 8, y: 5 });
    const bot = mk('security_bot', { x: 9, y: 5 }, 10);
    const human = mk(def('t_human', {}), { x: 8, y: 6 }, 5);
    const { state } = fight([p, d, bot, human]);
    const ev = turnOf(state, d.id);
    expect(abilityKinds(ev)).toContain('repair');
    expect(bot.hp).toBe(20);
    expect(human.hp).toBe(5);
  });
});

describe('dash и cloak', () => {
  it('рывок: первые шаги хода бесплатны', () => {
    const id = def('t_seeker', { dash: { cells: 2 } });
    const p = player({ x: 1, y: 1 });
    const e = mk(id, { x: 10, y: 5 });
    const { state } = fight([p, e]);
    turnOf(state, e.id);
    expect(moveCost(state, e.id, [{ x: 9, y: 5 }, { x: 8, y: 5 }])).toBe(0);
    expect(moveCost(state, e.id, [{ x: 9, y: 5 }, { x: 8, y: 5 }, { x: 7, y: 5 }])).toBe(1);
    const ap = e.ap;
    applyAction(state, MAP, new Rng(1), { type: 'move', path: [{ x: 9, y: 5 }, { x: 8, y: 5 }] });
    expect(e.ap).toBe(ap);
  });

  it('маскировка: раз в N ходов невидим один ход, по нему нельзя целиться', () => {
    const id = def('t_prime', { cloak: { every: 2 } });
    const p = player({ x: 3, y: 5 });
    const e = mk(id, { x: 6, y: 5 });
    const { state } = fight([p, e]);
    turnOf(state, e.id); // ход 1
    expect(e.hidden).toBeFalsy();
    nextTurnOf(state, e.id); // ход 2 — маскировка
    expect(e.hidden).toBe(true);
    turnOf(state, PLAYER_ID);
    expect(previewAttack(state, MAP, PLAYER_ID, e.id).allowed).toBe(false);
    nextTurnOf(state, e.id); // ход 3 — снова виден
    expect(e.hidden).toBeFalsy();
  });
});

describe('stealth и ambush', () => {
  it('невидимость: скрыт дальше reveal, атака раскрывает', () => {
    const id = def('t_stalker', { stealth: { reveal: 2 } });
    const p = player({ x: 3, y: 5 });
    const e = mk(id, { x: 8, y: 5 });
    const { state } = fight([p, e]);
    expect(e.hidden).toBe(true);
    expect(previewAttack(state, MAP, PLAYER_ID, e.id).allowed).toBe(false);
    e.pos = { x: 5, y: 5 };
    applyAction(state, MAP, new Rng(1), { type: 'crouch' });
    expect(e.hidden).toBeFalsy();
  });

  it('засада: вне боя скрыт до reveal клеток, первая атака с бонусом', () => {
    const id = def('t_lurker', { ambush: { reveal: 3 } });
    const e = mk(id, { x: 8, y: 5 });
    expect(concealedOutside(e, { x: 3, y: 5 })).toBe(true);
    expect(concealedOutside(e, { x: 6, y: 5 })).toBe(false);
    const p = player({ x: 7, y: 5 });
    const { state } = fight([e, p]);
    expect(e.ab?.ambushReady).toBe(true);
    const first = previewAttack(state, MAP, e.id, PLAYER_ID).hitChance;
    applyAction(state, MAP, new Rng(1), { type: 'attack', target: PLAYER_ID });
    expect(e.ab?.ambushReady).toBeFalsy();
    const second = previewAttack(state, MAP, e.id, PLAYER_ID).hitChance;
    expect(first - second).toBe(Math.min(20, first - 5));
  });
});

describe('priorityTarget', () => {
  it('ИИ бьёт игрока, даже если союзник ближе', () => {
    const id = def('t_hunter', { priorityTarget: true, naturalAttack: { name: 'Выстрел', damage: { min: 3, max: 5 }, damageType: 'normal', apCost: 3, range: 10 }, skills: { lightGuns: 60 } });
    const p = player({ x: 2, y: 5 });
    const ally = mk(def('t_friend', { allyUnit: true }), { x: 7, y: 5 });
    const e = mk(id, { x: 8, y: 5 });
    const { state } = fight([e, p, ally]);
    const c = decide(state, MAP, e.id, new Rng(1));
    expect(c.action.type === 'attack' ? c.action.target : c.action.type).toBe(PLAYER_ID);
  });
});

describe('weather: storm', () => {
  afterEach(() => setWeather(null));
  it('−3 к полю зрения и −10 к попаданию дальше 6 клеток', () => {
    const p = midPlayer(1, 5);
    const near = mk(def('t_n', {}), { x: 5, y: 5 });
    const far = mk(def('t_f', {}), { x: 9, y: 5 });
    const { state } = fight([p, near, far]);
    const s0 = effectiveSight(p);
    const n0 = chance(state, PLAYER_ID, near.id);
    const f0 = chance(state, PLAYER_ID, far.id);
    setWeather('storm');
    expect(effectiveSight(p)).toBe(s0 - 3);
    expect(chance(state, PLAYER_ID, near.id)).toBe(n0);
    expect(f0 - chance(state, PLAYER_ID, far.id)).toBe(Math.min(10, f0 - 5));
  });
});
