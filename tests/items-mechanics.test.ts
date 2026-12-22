/**
 * Механики предметов глав 2–10 на настоящих данных: особые свойства оружия, расходники, броня,
 * облучение и зависимость; вторая атака врагов.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { decide } from '../src/ai';
import { evaluate } from '../src/ai/utility';
import { derivedStats, effectiveAttributes, newCharacter, radiationCarryPenalty, skillValue } from '../src/model/character';
import { getItemDef } from '../src/model/content';
import { addRadiation, ADDICTION_MINUTES, inWithdrawal, linkGear, passMinutes, setSwamp, tickEffects, TURN_MINUTES } from '../src/model/effects';
import { addItem, emptyInventory, equip, useConsumable } from '../src/model/inventory';
import type { WeaponDef } from '../src/model/types';
import { attackCells } from '../src/rules/combat/area';
import { mineVisibleTo } from '../src/rules/combat/abilities';
import { applyAction } from '../src/rules/combat/engine';
import { createEnemy, PLAYER_ID } from '../src/rules/combat/enemies';
import { armorFor, critChance, effectiveSight, previewAttack, previewThrow } from '../src/rules/combat/rules';
import type { Combatant, CombatEvent, CombatState } from '../src/rules/combat/types';
import { setWeather } from '../src/rules/weather';
import { asciiMap } from './ai-fixtures';
import { abilityKinds, def, fight, MAP, mk, nextTurnOf, player } from './combat-ab-fixtures';

const w = (id: string): WeaponDef => getItemDef(id) as WeaponDef;
const DUMMY = { maxHp: 500, skills: { melee: 0 }, naturalAttack: { name: 'Тычок', damage: { min: 1, max: 1 }, damageType: 'normal', apCost: 9, range: 1 } };
const human = (x: number, y: number) => mk(def('t_human', DUMMY), { x, y });
const robot = (x: number, y: number, extra: Record<string, unknown> = {}) => mk(def('t_robot', { ...DUMMY, mechanical: true, ...extra }), { x, y });

/** Игрок с оружием или предметом: навыки высокие, чтобы бросок не был лотереей. */
function hero(id: string, x = 5, y = 5, count = 5): Combatant {
  const p = player({ x, y }, { attrs: { str: 10, agi: 10, per: 10 } });
  for (const s of ['lightGuns', 'heavyGuns', 'improvised', 'melee', 'explosives'] as const) p.character.skillInvested[s] = 100;
  const d = getItemDef(id);
  const st = addItem(p.inventory, id, d.stackable ? count : 1, d.kind === 'weapon' && d.magazine > 0 ? { loaded: d.magazine } : {});
  if (d.kind === 'armor') equip(p.inventory, st.uid, d.slot);
  else equip(p.inventory, st.uid, d.kind === 'consumable' || (d.kind === 'weapon' && d.skill === 'explosives') ? 'belt1' : 'weapon1');
  p.inventory.activeWeapon = 'weapon1';
  p.maxHp = p.hp = 400;
  return p;
}
const uidOf = (p: Combatant, id: string): string => p.inventory.items.find((s) => s.defId === id)!.uid;
const hits = (ev: CombatEvent[]): string[] => ev.flatMap((e) => (e.type === 'hit' ? [e.target] : []));

/** Повторять действие с разным rng, пока не выполнится условие. Каждый раз — свежий бой. */
function until(make: () => { state: CombatState; act: (rng: Rng) => CombatEvent[] }, ok: (ev: CombatEvent[]) => boolean): { state: CombatState; ev: CombatEvent[] } {
  for (let seed = 1; seed < 60; seed++) {
    const { state, act } = make();
    const ev = act(new Rng(seed));
    expect(ev.filter((e) => e.type === 'error')).toEqual([]);
    if (ok(ev)) return { state, ev };
  }
  throw new Error('условие не выполнилось ни разу');
}

afterEach(() => {
  setWeather(null);
  setSwamp(false);
});

describe('оружие', () => {
  it('бесшумное не поднимает врагов в радиусе шума, обычное — поднимает', () => {
    for (const [id, noisy] of [['ch2_pipe_crossbow', false], ['ch5_drifter_arbalest', false], ['ch6_scribe_rifle', false], ['ch2_lever_rifle', true]] as const) {
      const p = hero(id);
      const [t, other] = [human(10, 5), human(12, 9)];
      const { state } = fight([p, t, other]);
      // Не видит игрока и не знает о нём: иначе он «проснётся» зрением.
      other.sight = 1;
      other.aware = false;
      applyAction(state, MAP, new Rng(1), { type: 'attack', target: t.id });
      expect(other.aware, id).toBe(noisy);
    }
  });

  it('бонус крита учитывается', () => {
    for (const [id, bonus] of [['ch5_glass_spear', 10], ['ch8_seeker_blade', 15]] as const) {
      expect(w(id).critBonus).toBe(bonus);
      const crits = (on: boolean): number => {
        let n = 0;
        const d = w(id);
        const keep = d.critBonus;
        if (!on) delete d.critBonus;
        for (let s = 1; s <= 400; s++) {
          const p = hero(id);
          const t = human(6, 5);
          const { state } = fight([p, t]);
          if (applyAction(state, MAP, new Rng(s), { type: 'attack', target: t.id }).some((e) => e.type === 'hit' && e.crit)) n++;
        }
        d.critBonus = keep;
        return n / 4;
      };
      expect(crits(true) - crits(false), id).toBeGreaterThan(bonus * 0.5);
    }
    const p = hero('ch5_glass_spear');
    const { state } = fight([p, human(6, 5)]);
    expect(critChance(state, p, undefined, 10)).toBe(critChance(state, p) + 10);
  });

  it('отброс на 1 и 2 клетки; турель не сдвинуть', () => {
    for (const [id, n] of [['ch3_sledge', 1], ['ch7_power_fist', 1], ['ch10_praetorian_maul', 2]] as const) {
      const make = (t: Combatant) => () => {
        const p = hero(id);
        t.pos = { x: 6, y: 5 };
        t.hp = t.maxHp;
        const { state } = fight([p, t]);
        return { state, act: (rng: Rng) => applyAction(state, MAP, rng, { type: 'attack', target: t.id }) };
      };
      const t = human(6, 5);
      until(make(t), (ev) => hits(ev).length > 0);
      expect(t.pos, id).toEqual({ x: 6 + n, y: 5 });
      const turret = robot(6, 5, { immobile: true });
      until(make(turret), (ev) => hits(ev).length > 0);
      expect(turret.pos).toEqual({ x: 6, y: 5 });
    }
  });

  it('пробитие снижает порог брони на 4, но не ниже нуля', () => {
    const t = mk(def('t_plate', { ...DUMMY, armor: { threshold: 6, resist: {} } }), { x: 9, y: 5 });
    for (const id of ['ch9_rail_rifle', 'ch10_operator_rifle']) {
      expect(armorFor(t, 'torso', 'normal', w(id).pierce).threshold).toBe(2);
      const p = hero(id);
      const { state } = fight([p, t]);
      expect(previewAttack(state, MAP, PLAYER_ID, t.id).expectedDamage.min).toBe(w(id).damage.min - 2);
    }
    expect(armorFor(t, 'torso', 'normal', 99).threshold).toBe(0);
  });

  it('огнемёт: конус на 3 клетки жжёт всех, топливо тратится один раз, дальше конуса не достаёт', () => {
    const cells = attackCells(MAP, { x: 5, y: 5 }, { x: 7, y: 5 }, w('ch4_flamer'));
    expect(cells).toContainEqual({ x: 8, y: 6 });
    expect(cells).toContainEqual({ x: 6, y: 5 });
    expect(cells).not.toContainEqual({ x: 9, y: 5 });
    expect(cells).not.toContainEqual({ x: 4, y: 5 });
    let ids: string[] = [];
    const { state } = until(() => {
      const p = hero('ch4_flamer');
      const [a, b, side] = [human(7, 5), human(8, 6), human(5, 7)];
      ids = [a.id, b.id, side.id];
      const { state } = fight([p, a, b, side]);
      return { state, act: (rng) => applyAction(state, MAP, rng, { type: 'attack', target: a.id }) };
    }, (ev) => hits(ev).includes(ids[0]!) && hits(ev).includes(ids[1]!));
    expect(state.combatants[ids[2]!]!.hp).toBe(500);
    expect(state.combatants[PLAYER_ID]!.inventory.items.find((s) => s.defId === 'ch4_flamer')!.loaded).toBe(19);
    const far = human(9, 5);
    const f = fight([hero('ch4_flamer'), far]);
    expect(previewAttack(f.state, MAP, PLAYER_ID, far.id).allowed).toBe(false);
  });

  it('термитное копьё бьёт по всем на прямой, стена её обрывает', () => {
    const line = attackCells(MAP, { x: 2, y: 5 }, { x: 4, y: 5 }, w('ch10_thermite_lance'));
    expect(line).toEqual([3, 4, 5, 6, 7, 8].map((x) => ({ x, y: 5 })));
    const wall = asciiMap(['.....#....']);
    expect(attackCells(wall, { x: 0, y: 0 }, { x: 2, y: 0 }, w('ch10_thermite_lance'))).toHaveLength(4);
    let far = '';
    until(() => {
      const p = hero('ch10_thermite_lance', 2, 5);
      const [a, b] = [human(4, 5), human(8, 5)];
      far = b.id;
      const { state } = fight([p, a, b]);
      return { state, act: (rng) => applyAction(state, MAP, rng, { type: 'attack', target: a.id }) };
    }, (ev) => hits(ev).includes(far));
  });

  it('роевик бьёт до трёх врагов рядом', () => {
    let max = 0;
    for (let seed = 1; seed < 30; seed++) {
      const p = hero('ch10_swarm_caster');
      const list = [human(9, 5), human(10, 5), human(10, 6), human(11, 5), human(18, 11)];
      const { state } = fight([p, ...list]);
      const got = new Set(hits(applyAction(state, MAP, new Rng(seed), { type: 'attack', target: list[0]!.id })));
      expect(got.has(list[4]!.id)).toBe(false);
      max = Math.max(max, got.size);
    }
    expect(max).toBe(3);
  });

  it('взрыв задевает соседей и бросившего, стена закрывает', () => {
    for (const [id, r] of [['ch3_dynamite', 2], ['ch7_frag_grenade', 2], ['ch8_pipe_bomb', 2], ['ch2_jam_can', 1], ['ch5_sandblast', 1], ['ch10_silence_grenade', 3]] as const) {
      expect(attackCells(MAP, { x: 0, y: 0 }, { x: 9, y: 5 }, w(id)), id).toHaveLength((2 * r + 1) ** 2);
      let near = '';
      until(() => {
        const p = hero(id);
        const [a, b] = [human(9, 5), human(9 + r, 5)];
        near = b.id;
        const { state } = fight([p, a, b]);
        return { state, act: (rng) => applyAction(state, MAP, rng, { type: 'useItem', itemUid: uidOf(p, id), target: a.id }) };
      }, (ev) => hits(ev).includes(near));
    }
    for (const id of ['ch7_tube_launcher', 'ch9_strider_cannon']) expect(w(id).area?.shape).toBe('blast');
    const wall = asciiMap(['..#..', '..#..', '..#..']);
    expect(attackCells(wall, { x: 0, y: 0 }, { x: 1, y: 1 }, w('ch7_frag_grenade')).every((c) => c.x < 2)).toBe(true);
    // Себе под ноги — тоже больно.
    const p = hero('ch7_frag_grenade');
    const { state } = fight([p, human(15, 5)]);
    applyAction(state, MAP, new Rng(1), { type: 'useItem', itemUid: uidOf(p, 'ch7_frag_grenade'), cell: { x: 5, y: 6 } });
    expect(p.hp).toBeLessThan(400);
  });

  it('гранату можно бросить в пустую клетку; далеко и без площади — нельзя', () => {
    const p = hero('ch7_frag_grenade');
    const t = human(12, 5);
    const { state } = fight([p, t]);
    const uid = uidOf(p, 'ch7_frag_grenade');
    expect(previewThrow(state, MAP, PLAYER_ID, uid, { x: 11, y: 5 })).toMatchObject({ allowed: true, apCost: 4 });
    expect(previewThrow(state, MAP, PLAYER_ID, uid, { x: 19, y: 5 }).allowed).toBe(false);
    const ev = applyAction(state, MAP, new Rng(1), { type: 'useItem', itemUid: uid, cell: { x: 11, y: 5 } });
    expect(abilityKinds(ev)).toContain('blast');
    expect(p.inventory.items.find((s) => s.uid === uid)!.count).toBe(4);
    const m = hero('molotov');
    const f = fight([m, human(12, 5)]);
    expect(previewThrow(f.state, MAP, PLAYER_ID, uidOf(m, 'molotov'), { x: 8, y: 5 }).allowed).toBe(false);
  });

  it('банка-глушилка: по машинам ×1,5', () => {
    const p = hero('ch2_jam_can');
    const [h, r] = [human(8, 5), robot(8, 8)];
    const { state } = fight([p, h, r]);
    const max = (id: string) => previewAttack(state, MAP, PLAYER_ID, id, { itemUid: uidOf(p, 'ch2_jam_can') }).expectedDamage.max;
    expect(max(h.id)).toBe(20);
    expect(max(r.id)).toBe(30);
  });

  it('ЭМИ-граната: людей не трогает, машины теряют 4 ОД в свой ход', () => {
    const p = hero('ch6_emp_grenade');
    const [h, r] = [human(9, 6), robot(9, 5)];
    const { state } = fight([p, r, h]);
    const uid = uidOf(p, 'ch6_emp_grenade');
    expect(previewAttack(state, MAP, PLAYER_ID, h.id, { itemUid: uid }).allowed).toBe(false);
    const { state: s2 } = until(() => {
      const q = hero('ch6_emp_grenade');
      const f = fight([q, robot(9, 5), human(9, 6)]);
      return { state: f.state, act: (rng) => applyAction(f.state, MAP, rng, { type: 'useItem', itemUid: uidOf(q, 'ch6_emp_grenade'), target: f.state.order[1]! }) };
    }, (ev) => hits(ev).length > 0);
    const [bot, man] = [s2.combatants[s2.order[1]!]!, s2.combatants[s2.order[2]!]!];
    expect(man.hp).toBe(500);
    nextTurnOf(s2, bot.id);
    expect(bot.ap).toBe(bot.maxAp - 4);
  });

  it('«Тишина»: машина пропускает ход, босс теряет половину ОД, человек — ничего', () => {
    const ap = (t: Combatant): number => {
      const { state } = until(() => {
        const q = hero('ch10_silence_grenade');
        t.hp = t.maxHp;
        t.pos = { x: 10, y: 5 };
        const f = fight([q, t]);
        return { state: f.state, act: (rng) => applyAction(f.state, MAP, rng, { type: 'useItem', itemUid: uidOf(q, 'ch10_silence_grenade'), target: t.id }) };
      }, (ev) => hits(ev).includes(t.id));
      nextTurnOf(state, t.id);
      return t.ap;
    };
    expect(ap(robot(10, 5))).toBe(0);
    const boss = robot(10, 5, { boss: true });
    expect(ap(boss)).toBe(Math.floor(boss.maxAp / 2));
    const man = human(10, 5);
    expect(ap(man)).toBe(man.maxAp);
  });

  it('пескоструйная граната слепит на два хода: Восприятие и обзор −2', () => {
    let id = '';
    const { state } = until(() => {
      const p = hero('ch5_sandblast');
      const t = human(9, 5);
      id = t.id;
      const f = fight([p, t]);
      return { state: f.state, act: (rng) => applyAction(f.state, MAP, rng, { type: 'useItem', itemUid: uidOf(p, 'ch5_sandblast'), target: t.id }) };
    }, (ev) => ev.some((e) => e.type === 'status' && e.status === 'blinded'));
    const t = state.combatants[id]!;
    const seen: number[] = [];
    for (let i = 0; i < 3; i++) {
      nextTurnOf(state, id);
      seen.push(effectiveSight(t));
      nextTurnOf(state, PLAYER_ID);
    }
    expect(seen).toEqual([10, 10, 12]);
  });

  it('газовая граната: облако травит три раунда, машины не страдают', () => {
    const p = hero('ch4_gas_grenade');
    const [h, r] = [human(9, 5), robot(10, 5)];
    const { state } = fight([p, h, r]);
    let ev: CombatEvent[] = [];
    for (let seed = 1; !(state.zones ?? []).some((z) => z.cells.some((c) => c.x === 9 && c.y === 5)); seed++) {
      state.zones = [];
      p.ap = 10;
      ev = applyAction(state, MAP, new Rng(seed), { type: 'useItem', itemUid: uidOf(p, 'ch4_gas_grenade'), target: h.id });
    }
    expect(hits(ev)).toEqual([]);
    expect(h.hp).toBe(500);
    for (let i = 0; i < 5; i++) nextTurnOf(state, PLAYER_ID);
    expect(h.hp).toBe(500 - 18);
    expect(r.hp).toBe(500);
  });

  it('ЭМИ-мина ждёт машину: человек проходит, машина подрывается и глохнет', () => {
    const p = hero('ch9_emp_mine');
    const [h, r] = [human(6, 7), robot(8, 5)];
    const { state } = fight([p, h, r]);
    const uid = uidOf(p, 'ch9_emp_mine');
    expect(previewThrow(state, MAP, PLAYER_ID, uid, { x: 8, y: 6 }).allowed).toBe(false);
    applyAction(state, MAP, new Rng(1), { type: 'useItem', itemUid: uid, cell: { x: 6, y: 6 } });
    expect(state.mines).toHaveLength(1);
    expect(mineVisibleTo(state.mines![0]!, p)).toBe(true);
    nextTurnOf(state, h.id);
    applyAction(state, MAP, new Rng(1), { type: 'move', path: [{ x: 6, y: 6 }] });
    expect(state.mines).toHaveLength(1);
    applyAction(state, MAP, new Rng(1), { type: 'move', path: [{ x: 5, y: 6 }] });
    nextTurnOf(state, r.id);
    const ev = applyAction(state, MAP, new Rng(1), { type: 'move', path: [{ x: 7, y: 6 }, { x: 6, y: 6 }] });
    expect(abilityKinds(ev)).toContain('mineBlast');
    expect(r.hp).toBeLessThanOrEqual(460);
    expect(h.hp).toBe(500);
    expect(state.mines).toHaveLength(0);
    nextTurnOf(state, PLAYER_ID);
    nextTurnOf(state, r.id);
    expect(r.ap).toBe(r.maxAp - 4);
  });

  it('кумулятивный заряд взрывается в начале следующего хода и бьёт только машины', () => {
    const p = hero('ch7_shaped_charge');
    const [h, r] = [human(6, 6), robot(7, 5, { immobile: true })];
    const { state } = fight([p, h, r]);
    applyAction(state, MAP, new Rng(1), { type: 'useItem', itemUid: uidOf(p, 'ch7_shaped_charge'), cell: { x: 6, y: 5 } });
    expect(r.hp).toBe(500);
    const ev = nextTurnOf(state, PLAYER_ID);
    expect(abilityKinds(ev)).toContain('blast');
    expect(r.hp).toBeLessThanOrEqual(440);
    expect(h.hp).toBe(500);
    expect(p.hp).toBe(400);
  });
});

describe('расходники', () => {
  const use = (state: CombatState, p: Combatant, id: string) => applyAction(state, MAP, new Rng(3), { type: 'useItem', itemUid: uidOf(p, id) });

  it('кровотечение, яд и увечья снимаются своими средствами', () => {
    for (const [id, status] of [['bandage', 'bleeding'], ['ch2_clot_patch', 'bleeding'], ['ch4_leech_salve', 'bleeding'], ['ch4_antitoxin', 'poisoned'], ['ch5_surgery_kit', 'crippledArm'], ['ch9_trauma_kit', 'crippledLeg'], ['ch9_trauma_kit', 'crippledHead']] as const) {
      const p = hero(id);
      const { state } = fight([p, human(15, 5)]);
      p.statuses = [{ id: status }, { id: 'prone' }];
      use(state, p, id);
      expect(p.statuses.map((s) => s.id), id).toEqual(['prone']);
    }
  });

  it('обезболивающее: порог +3 ровно на 5 ходов', () => {
    const p = hero('ch3_painkillers');
    const { state } = fight([p, human(15, 5)]);
    const base = armorFor(p, 'torso', 'normal').threshold;
    use(state, p, 'ch3_painkillers');
    let turns = 0;
    while (armorFor(p, 'torso', 'normal').threshold === base + 3) {
      turns++;
      nextTurnOf(state, PLAYER_ID);
    }
    expect(turns).toBe(5);
    expect(armorFor(p, 'torso', 'normal').threshold).toBe(base);
  });

  it('антитоксин и хладагент дают сопротивление; яд тикает слабее', () => {
    const p = hero('ch4_antitoxin');
    const { state } = fight([p, human(15, 5)]);
    use(state, p, 'ch4_antitoxin');
    expect(armorFor(p, 'torso', 'poison').resist).toBeCloseTo(0.5);
    p.statuses = [{ id: 'poisoned', turnsLeft: 1, tickDamage: 6 }];
    p.hp = 30;
    nextTurnOf(state, PLAYER_ID);
    expect(p.hp).toBe(27);
    const q = hero('ch10_coolant');
    const f = fight([q, human(15, 5)]);
    use(f.state, q, 'ch10_coolant');
    expect(armorFor(q, 'torso', 'fire').resist).toBeCloseTo(0.5);
  });

  it('стимулятор добавляет ОД сразу и на свой срок', () => {
    const p = hero('ch3_overdrive');
    const { state } = fight([p, human(15, 5)]);
    const max = p.maxAp;
    use(state, p, 'ch3_overdrive');
    expect(p.maxAp).toBe(max + 2);
    expect(p.ap).toBe(max + 2 - 2);
    const seen: number[] = [];
    for (let i = 0; i < 3; i++) {
      nextTurnOf(state, PLAYER_ID);
      seen.push(p.maxAp);
    }
    // К 4-му ходу действие кончилось (если появилась зависимость — уже ломка).
    expect(seen.slice(0, 2)).toEqual([max + 2, max + 2]);
    expect(seen[2]).toBe(p.character.addictions ? max - 1 : max);
  });

  it('«Дыхание хора» возвращает все ОД один раз за бой, вне боя не тратится', () => {
    const p = hero('ch10_choir_breath');
    const { state } = fight([p, human(15, 5)]);
    p.ap = 2;
    use(state, p, 'ch10_choir_breath');
    expect(p.ap).toBe(p.maxAp);
    expect(use(state, p, 'ch10_choir_breath')[0]?.type).toBe('error');
    const st = p.inventory.items.find((s) => s.defId === 'ch10_choir_breath')!;
    const n = st.count;
    useConsumable(p.character, p.inventory, st.uid);
    expect(st.count).toBe(n);
  });

  it('холод отнимает ОД; грелка возвращает их и защищает, термоброня не пускает вовсе', () => {
    const frost = def('t_frost', { ...DUMMY, slowOnHit: { apLoss: 2 }, skills: { melee: 150 } });
    const bitten = (p: Combatant) => {
      const e = mk(frost, { x: 6, y: 5 });
      const { state } = fight([p, e]);
      for (let seed = 1; seed < 20; seed++) {
        nextTurnOf(state, e.id);
        e.ap = 9;
        const ev = applyAction(state, MAP, new Rng(seed), { type: 'attack', target: PLAYER_ID });
        nextTurnOf(state, PLAYER_ID);
        if (hits(ev).length) return state;
      }
      throw new Error('ни одного попадания');
    };
    const p = hero('ch9_heat_pack');
    const state = bitten(p);
    expect(p.ap).toBe(p.maxAp - 2);
    use(state, p, 'ch9_heat_pack');
    expect(p.ap).toBe(p.maxAp - 2); // −2 за приём, +2 вернулись
    expect(p.character.effects?.[0]?.slowImmune).toBe(true);
    const q = hero('ch9_thermal_armor');
    bitten(q);
    expect(q.ap).toBe(q.maxAp);
  });

  it('зависимость: по шансу, ломка без дозы, доза снимает ломку, проходит за трое суток', () => {
    for (const [id, chance] of [['ch3_overdrive', 0.15], ['ch5_gust', 0.2], ['ch7_combat_stim', 0.1], ['ch9_choir_dose', 0.3]] as const) {
      const c = newCharacter('Т');
      const inv = emptyInventory();
      const st = addItem(inv, id, 3);
      useConsumable(c, inv, st.uid, () => chance + 0.01);
      expect(c.addictions, id).toBeUndefined();
      useConsumable(c, inv, st.uid, () => chance - 0.01);
      expect(c.addictions?.[id]).toBe(ADDICTION_MINUTES);
      expect(inWithdrawal(c)).toBe(false);
      tickEffects(c, 100);
      expect(inWithdrawal(c)).toBe(true);
      const clean = newCharacter('Т');
      expect(derivedStats(c).ap).toBe(derivedStats(clean).ap - 1);
      expect(effectiveAttributes(c).per).toBe(4);
      passMinutes(c, ADDICTION_MINUTES);
      expect(c.addictions).toBeUndefined();
    }
  });

  it('вне боя срок идёт по времени; повторный приём продлевает, а не складывает', () => {
    const c = newCharacter('Т');
    const inv = emptyInventory();
    const st = addItem(inv, 'ch6_focus_drops', 2);
    useConsumable(c, inv, st.uid);
    useConsumable(c, inv, st.uid);
    expect(effectiveAttributes(c).per).toBe(7);
    passMinutes(c, 29 * TURN_MINUTES);
    expect(effectiveAttributes(c).per).toBe(7);
    passMinutes(c, TURN_MINUTES);
    expect(effectiveAttributes(c).per).toBe(5);
    expect(JSON.parse(JSON.stringify(c))).toEqual(c);
  });
});

describe('облучение и броня', () => {
  it('потеря веса от облучения: с порога, который отнимает силу', () => {
    const c = newCharacter('Тест');
    const inv = emptyInventory();
    linkGear(c, inv);
    const lost = [0, 60, 100, 150].map((n) => {
      c.radiation = n;
      return radiationCarryPenalty(c, inv);
    });
    expect(lost).toEqual([0, 0, 10, 20]);
    expect(c.radiation).toBe(150);
  });

  it('йод гасит половину, костюм РХБЗ — всё, антирад выводит; штрафы с 50', () => {
    const c = newCharacter('Т');
    const inv = emptyInventory();
    linkGear(c, inv);
    expect(addRadiation(c, 60)).toBe(60);
    expect(effectiveAttributes(c).end).toBe(4);
    useConsumable(c, inv, addItem(inv, 'antirad').uid);
    expect(c.radiation).toBe(10);
    expect(effectiveAttributes(c).end).toBe(5);
    useConsumable(c, inv, addItem(inv, 'ch2_iodine').uid);
    expect(addRadiation(c, 10)).toBe(5);
    equip(inv, addItem(inv, 'ch7_hazmat_suit').uid, 'body');
    expect(addRadiation(c, 10)).toBe(0);
  });

  it('обруч: электроника +10; водолазный костюм: Выживание +20 только на болоте', () => {
    const c = newCharacter('Т');
    const inv = emptyInventory();
    linkGear(c, inv);
    const [el, sv] = [skillValue(c, 'electronics'), skillValue(c, 'survival')];
    equip(inv, addItem(inv, 'ch10_operator_circlet').uid, 'head');
    equip(inv, addItem(inv, 'ch4_diving_suit').uid, 'body');
    expect(skillValue(c, 'electronics')).toBe(el + 10);
    expect(skillValue(c, 'survival')).toBe(sv);
    setSwamp(true);
    expect(skillValue(c, 'survival')).toBe(sv + 20);
    delete inv.equipped.head;
    expect(skillValue(c, 'electronics')).toBe(el);
  });

  it('очки бури: обзор −1 вместо −3', () => {
    const [bare, worn] = [hero('ch2_respirator'), hero('ch5_storm_goggles')];
    const clear = effectiveSight(worn);
    setWeather('storm');
    expect(effectiveSight(bare)).toBe(clear - 3);
    expect(effectiveSight(worn)).toBe(clear - 1);
  });
});

describe('враги', () => {
  it('secondaryAttack: рукопашный босс стреляет издалека второй атакой, очередью', () => {
    const id = def('t_dual', { immobile: true, skills: { melee: 80, lightGuns: 80 }, secondaryAttack: { name: 'Очередь', shots: 3, damage: { min: 6, max: 10 }, damageType: 'normal', apCost: 4, range: 8 } });
    const p = hero('ch3_painkillers', 2, 5);
    const e = mk(id, { x: 7, y: 5 });
    const { state } = fight([p, e]);
    nextTurnOf(state, e.id);
    const a = decide(state, MAP, e.id, new Rng(1)).action;
    expect(a).toMatchObject({ type: 'attack', target: PLAYER_ID, alt: true, burst: true });
    const ev = applyAction(state, MAP, new Rng(1), a);
    expect(ev.find((x) => x.type === 'attack')).toMatchObject({ weaponName: 'Очередь', shots: 3 });
    expect(e.ap).toBe(e.maxAp - 4);
  });

  it('secondaryAttack из контента загружен: конус Крановщика, артиллерия Лавины стала telegraph', () => {
    const crane = createEnemy('ch3_boss_crane', { x: 1, y: 1 }, new Rng(1), 1);
    expect(crane.secondaryAttack?.area).toEqual({ shape: 'cone', size: 3 });
    expect(createEnemy('ch9_boss_avalanche', { x: 1, y: 1 }, new Rng(1), 1).secondaryAttack).toBeUndefined();
    expect(createEnemy('ch7_boss_hammer', { x: 1, y: 1 }, new Rng(1), 1).secondaryAttack?.shots).toBe(3);
  });

  it('ослепление цензора, облучение от удара, гранаты гренадёра, иммунитет к буре', () => {
    const p = hero('ch3_painkillers', 2, 5);
    const c = createEnemy('ch6_censor', { x: 5, y: 5 }, new Rng(1), 1);
    const f = fight([p, c]);
    nextTurnOf(f.state, c.id);
    expect(p.statuses.map((s) => s.id)).toContain('blinded');
    const q = hero('ch3_painkillers');
    const walker = createEnemy('ch2_ash_walker', { x: 6, y: 5 }, new Rng(1), 2);
    const g = fight([q, walker]);
    for (let s = 1; s < 20 && !q.character.radiation; s++) {
      nextTurnOf(g.state, walker.id);
      applyAction(g.state, MAP, new Rng(s), { type: 'attack', target: PLAYER_ID });
      nextTurnOf(g.state, PLAYER_ID);
    }
    expect(q.character.radiation).toBe(10);
    expect(createEnemy('ch7_letter_zealot', { x: 1, y: 1 }, new Rng(1), 3).inventory.items.find((i) => i.defId === 'ch3_dynamite')?.count).toBe(2);
    setWeather('storm');
    const runner = createEnemy('ch5_stormrunner', { x: 1, y: 1 }, new Rng(1), 4);
    expect(effectiveSight(runner)).toBe(runner.sight);
  });

  it('ИИ не бросает гранату под ноги своим ради одной цели', () => {
    const id = def('t_bomber', { ai: 'tactical', equipment: ['ch3_dynamite*2'], skills: { explosives: 90, melee: 10 } });
    const p = hero('ch3_painkillers', 2, 5);
    const e = mk(id, { x: 8, y: 5 });
    const pals = [human(3, 5), human(2, 6), human(3, 6)];
    for (const x of pals) x.aware = true;
    const { state } = fight([p, e, ...pals]);
    nextTurnOf(state, e.id);
    expect(evaluate(state, MAP, e.id).some((c) => c.label.includes('бросает'))).toBe(false);
    for (const x of pals) x.pos = { x: 18, y: x.pos.y };
    expect(evaluate(state, MAP, e.id).some((c) => c.label.includes('бросает'))).toBe(true);
  });
});
