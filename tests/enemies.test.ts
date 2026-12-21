/**
 * Враги M6: контент, спрайты, профили ИИ (снайпер держит дистанцию, громила идёт в лоб, турель стоит),
 * таблицы спавна по типу локации (турели и роботы — только bunker, жуки и слизни — только cave).
 */
import { describe, expect, it } from 'vitest';
import { hashSeed, Rng } from '../src/core/rng';
import { cheb } from '../src/ai/rulesBridge';
import { allEnemyDefs, allSpawnTables, getEnemyDef, isImmobile, isMechanical, rollSpawnGroup } from '../src/rules/combat/enemies';
import { ENEMY_SPRITES } from '../src/rules/combat/sprites';
import { NPC_SPRITES } from '../src/npcs/sprites';
import { defaultSpawnTable, groupFitsKind, locationSpawns } from '../src/worldgen/spawn';
import { Ground, type MapData } from '../src/worldgen/types';
import { enemy, newLog, openMap, player, runTurn, stateOf } from './ai-fixtures';

const NEW_IDS = ['dog_alpha', 'acid_slug', 'raider_sniper', 'raider_brute', 'bunker_turret', 'security_bot', 'boss_signal_warden'];
const MACHINES = ['auto_turret', 'bunker_turret', 'security_bot', 'boss_signal_warden'];
const CAVE_ONLY = ['acid_beetle', 'acid_slug'];

describe('враги M6: контент', () => {
  it('новые враги загружены, у каждого свой кадр спрайта, не совпадающий с NPC и игроком', () => {
    const ids = allEnemyDefs().map((d) => d.id);
    for (const id of NEW_IDS) expect(ids).toContain(id);
    const npcFrames = new Set(Object.values(NPC_SPRITES).map((f) => `${f.x},${f.y}`));
    npcFrames.add('32,16');
    const seen = new Set<string>();
    for (const id of NEW_IDS) {
      const f = ENEMY_SPRITES[getEnemyDef(id).sprite];
      expect(f, id).toBeDefined();
      const key = `${f!.x},${f!.y}`;
      expect(npcFrames.has(key), `${id}: кадр NPC`).toBe(false);
      expect(seen.has(key), `${id}: кадр повторяется`).toBe(false);
      seen.add(key);
    }
  });

  it('босс акта 1 — boss_signal_warden: машина, крупный кадр, много здоровья и опыта', () => {
    const b = getEnemyDef('boss_signal_warden');
    expect(b.mechanical).toBe(true);
    expect(b.maxHp).toBeGreaterThanOrEqual(100);
    expect(b.xp).toBeGreaterThanOrEqual(500);
    expect(ENEMY_SPRITES[b.sprite]?.w).toBe(32);
  });

  it('турели неподвижны, машины не травятся', () => {
    const t = enemy('bunker_turret', { x: 5, y: 5 });
    expect(isImmobile(t)).toBe(true);
    expect(isMechanical(enemy('security_bot', { x: 1, y: 1 }))).toBe(true);
  });
});

describe('враги M6: ИИ', () => {
  it('снайпер не идёт на сближение, а стреляет издалека или отходит', () => {
    const map = openMap(30, 12);
    const p = player({ x: 3, y: 6 });
    const s = enemy('raider_sniper', { x: 14, y: 6 });
    const state = stateOf([p, s], s.id);
    const log = newLog();
    const d0 = cheb(s.pos, p.pos);
    runTurn(state, map, new Rng(4), log);
    expect(log.errors).toEqual([]);
    expect(cheb(s.pos, p.pos)).toBeGreaterThanOrEqual(d0);
    expect(log.actions.some((a) => a.action.type === 'attack')).toBe(true);
  });

  it('снайпер отходит от игрока, подошедшего вплотную', () => {
    const map = openMap(30, 12);
    const p = player({ x: 12, y: 6 });
    const s = enemy('raider_sniper', { x: 14, y: 6 });
    const state = stateOf([p, s], s.id);
    const log = newLog();
    runTurn(state, map, new Rng(7), log);
    expect(log.errors).toEqual([]);
    expect(cheb(s.pos, p.pos)).toBeGreaterThan(2);
  });

  it('громила прёт в лоб и бьёт врукопашную', () => {
    const map = openMap(20, 12);
    const p = player({ x: 2, y: 5 });
    // 7 ОД: 3 шага + удар битой (4 ОД).
    const b = enemy('raider_brute', { x: 6, y: 5 });
    const state = stateOf([p, b], b.id);
    const log = newLog();
    runTurn(state, map, new Rng(3), log);
    expect(log.errors).toEqual([]);
    expect(cheb(b.pos, p.pos)).toBe(1);
    expect(log.actions.some((a) => a.action.type === 'attack')).toBe(true);
  });

  it('стационарная турель не двигается, только стреляет', () => {
    const map = openMap(20, 10);
    const p = player({ x: 3, y: 5 });
    const tur = enemy('bunker_turret', { x: 9, y: 5 });
    const state = stateOf([p, tur], tur.id);
    const log = newLog();
    runTurn(state, map, new Rng(12), log);
    expect(log.errors).toEqual([]);
    expect(log.actions.some((a) => a.action.type === 'move' || a.action.type === 'crouch')).toBe(false);
    expect(log.actions.some((a) => a.action.type === 'attack')).toBe(true);
  });
});

describe('враги M6: спавн по типу локации', () => {
  const groupIds = (kind: string | undefined): Set<string> => {
    const out = new Set<string>();
    for (let danger = 0; danger <= 10; danger++)
      for (let i = 0; i < 150; i++) for (const id of rollSpawnGroup(danger, new Rng(hashSeed('k', kind ?? '-', danger, i)), kind)) out.add(id);
    return out;
  };

  it('турели и роботы — только в бункерах, жуки и слизни — только в пещерах', () => {
    for (const kind of [undefined, 'wasteland', 'ruins', 'camp']) {
      const ids = groupIds(kind);
      for (const m of [...MACHINES, ...CAVE_ONLY]) expect(ids.has(m), `${m} в ${kind ?? 'без типа'}`).toBe(false);
    }
    const bunker = groupIds('bunker');
    for (const id of ['bunker_turret', 'security_bot', 'auto_turret']) expect(bunker.has(id), id).toBe(true);
    for (const id of CAVE_ONLY) expect(bunker.has(id)).toBe(false);
    const cave = groupIds('cave');
    for (const id of CAVE_ONLY) expect(cave.has(id), id).toBe(true);
    for (const id of MACHINES) expect(cave.has(id)).toBe(false);
  });

  it('новые враги (кроме босса) появляются в таблицах; босс — только сюжетно', () => {
    const all = new Set(allSpawnTables().flatMap((t) => t.groups.flatMap((g) => g.enemies.map((e) => e.id))));
    for (const id of NEW_IDS.filter((x) => x !== 'boss_signal_warden')) expect(all.has(id), id).toBe(true);
    expect(all.has('boss_signal_warden')).toBe(false);
  });

  it('у каждого типа локации на каждой опасности есть хотя бы одна группа', () => {
    for (const kind of ['wasteland', 'ruins', 'bunker', 'cave'])
      for (let d = 0; d <= 10; d++) expect(rollSpawnGroup(d, new Rng(d), kind).length, `${kind} ${d}`).toBeGreaterThan(0);
  });

  it('расстановка на карте (worldgen) учитывает map.kind', () => {
    const t = defaultSpawnTable();
    expect(t.entries.some((e) => e.kinds?.includes('bunker'))).toBe(true);
    expect(groupFitsKind({ kinds: ['bunker'] }, 'cave')).toBe(false);
    expect(groupFitsKind({ notKinds: ['cave'] }, 'cave')).toBe(false);
    expect(groupFitsKind({}, 'cave')).toBe(true);
    const mk = (kind: string): MapData => {
      const width = 60;
      const height = 40;
      return { width, height, seed: 1, kind, ground: new Uint8Array(width * height).fill(Ground.Dirt), props: new Uint8Array(width * height), entrance: { x: 1, y: 1 }, exits: [] };
    };
    for (let seed = 0; seed < 30; seed++) {
      for (const s of locationSpawns(mk('wasteland'), 5, seed)) expect([...MACHINES, ...CAVE_ONLY]).not.toContain(s.enemyDefId);
      for (const s of locationSpawns(mk('cave'), 5, seed)) expect(MACHINES).not.toContain(s.enemyDefId);
    }
  });
});
