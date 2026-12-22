/** Особенности врагов глав: ноги Лавины, зов Послушника, разряд по воде, ОЗ и число врагов по флагам. */
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { applyAction, checkAwareness, isCombatOver, startCombat } from '../src/rules/combat/engine';
import { getEnemyDef } from '../src/rules/combat/enemies';
import { combatMapFrom } from '../src/rules/combat/map';
import { applyHpMod } from '../src/world/storyForces';
import { Ground, type MapData } from '../src/worldgen/types';
import { zoneSpawnTable } from '../src/worldgen/spawn';
import { abilityKinds, def, fight, MAP, mk, nextTurnOf, player } from './combat-ab-fixtures';

describe('weakPoints: ноги Лавины', () => {
  const shoot = (aimed: 'leftLeg' | 'torso') => {
    const p = player({ x: 5, y: 5 });
    p.hp = p.maxHp = 9999;
    const a = mk('ch9_boss_avalanche', { x: 6, y: 5 });
    const { state } = fight([p, a]);
    const rng = new Rng(3);
    let hit = false;
    for (let i = 0; i < 40 && !hit; i++) {
      p.ap = 20;
      hit = applyAction(state, MAP, rng, { type: 'attack', target: a.id, aimed }).some((e) => e.type === 'hit' && e.target === a.id);
    }
    expect(hit).toBe(true);
    const loss = a.ab?.apLoss;
    const ev = nextTurnOf(state, a.id);
    return { loss, log: ev.some((e) => e.type === 'ability' && !!e.log?.includes('перебиты ноги')) };
  };
  it('прицельное попадание по ноге отнимает 2 ОД, по торсу — нет', () => {
    expect(shoot('leftLeg')).toEqual({ loss: 2, log: true });
    expect(shoot('torso')).toEqual({ loss: undefined, log: false });
  });
});

describe('callsHelp: Послушник', () => {
  const run = (withWarden: boolean) => {
    const p = player({ x: 1, y: 5 });
    p.hp = p.maxHp = 9999;
    const a = mk('ch6_acolyte', { x: 12, y: 5 });
    a.aware = true;
    const list = [p, a];
    if (withWarden) list.push(mk('ch6_letter_warden', { x: 13, y: 7 }));
    const { state } = fight(list);
    const per: string[][] = [];
    for (let t = 0; t < 6; t++) per.push(abilityKinds(nextTurnOf(state, a.id)));
    return { state, per, a };
  };
  it('на третьем своём ходу зовёт одного стража, один раз и без наград', () => {
    const { state, per, a } = run(false);
    expect(per.map((k) => k.includes('summon'))).toEqual([false, false, true, false, false, false]);
    const w = Object.values(state.combatants).filter((c) => c.enemyDefId === 'ch6_letter_warden');
    expect(w).toHaveLength(1);
    expect(w[0]!.ab?.summonedBy).toBe(a.id);
  });
  it('страж уже рядом — не зовёт', () => {
    expect(run(true).per.flat()).not.toContain('summon');
  });
});

describe('waterArc: Насосный робот', () => {
  const run = (wet: boolean) => {
    const w = 20;
    const h = 12;
    const md: MapData = { width: w, height: h, seed: 1, kind: 'test', ground: new Uint8Array(w * h).fill(Ground.Dirt), props: new Uint8Array(w * h), entrance: { x: 1, y: 1 }, exits: [] };
    if (wet) for (let y = 3; y <= 7; y++) for (let x = 3; x <= 9; x++) md.ground[y * w + x] = Ground.ToxicPuddle;
    const map = combatMapFrom(md);
    const p = player({ x: 5, y: 5 });
    p.hp = p.maxHp = 9999;
    const near = mk(def('t_wet', { maxHp: 500 }), { x: 6, y: 6 });
    const dry = mk(def('t_dry', { maxHp: 500 }), { x: 5, y: 8 });
    const far = mk(def('t_far', { maxHp: 500 }), { x: 9, y: 5 });
    const bot = mk('ch4_pump_drone', { x: 5, y: 2 });
    const { state } = startCombat([bot, p, near, dry, far], map, new Rng(1), { surprise: false, keepOrder: true });
    const rng = new Rng(4);
    let hit = false;
    for (let i = 0; i < 40 && !hit; i++) {
      bot.ap = 20;
      hit = applyAction(state, map, rng, { type: 'attack', target: p.id }).some((e) => e.type === 'hit' && e.target === p.id);
    }
    expect(hit).toBe(true);
    return [near, dry, far].map((c) => c.hp < 500);
  };
  it('бьёт всех в воде в радиусе 2; на суше и дальше — нет; без воды — только цель', () => {
    expect(run(true)).toEqual([true, false, false]);
    expect(run(false)).toEqual([false, false, false]);
  });
});

describe('поправки по флагам', () => {
  it('Часовой Родника слабее на 15 %, если спящих разбудили', () => {
    const base = getEnemyDef('ch8_rodnik_sentinel').maxHp;
    const a = mk('ch8_rodnik_sentinel', { x: 1, y: 1 });
    applyHpMod(a, { ch4_sleepers: 'left' });
    expect(a.maxHp).toBe(base);
    applyHpMod(a, { ch4_sleepers: 'woken' });
    expect([a.maxHp, a.hp]).toEqual([Math.round(base * 0.85), Math.round(base * 0.85)]);
  });

  it('Пустых больше, если «Набат» сильнее', () => {
    const count = (flags: Record<string, unknown>): number[] =>
      zoneSpawnTable({ zoneId: 'zone_ch10', locationName: 'Собор капсул', flags })!.entries.flatMap((e) => e.members.filter((m) => m.enemy === 'ch10_hollow').map((m) => m.count!.max));
    const base = count({});
    expect(base.length).toBeGreaterThan(0);
    expect(count({ ch6_key_given: true })).toEqual(base.map((n) => n + 1));
    expect(count({ ch7_foundry: 'active' })).toEqual(base.map((n) => n + 1));
    expect(count({ ch7_foundry: 'destroyed' })).toEqual(base);
  });

  it('Фонящий пёс светится', () => expect(getEnemyDef('ch2_glow_hound').glow).toBe(true));
});

describe('босс и рана в голову', () => {
  it('ослеплённый босс далеко от игрока не забывает о бое: «победы» при живом боссе нет', () => {
    const p = player({ x: 0, y: 5 });
    p.sight = 1;
    const a = mk('ch9_boss_avalanche', { x: 19, y: 5 });
    a.aware = true;
    a.statuses.push({ id: 'crippledHead' });
    const { state } = fight([p, a]);
    checkAwareness(state, MAP);
    expect(a.aware).toBe(true);
    expect(isCombatOver(state)).toBe(false);
  });
});
