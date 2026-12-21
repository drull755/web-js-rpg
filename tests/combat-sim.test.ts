/**
 * Headless-симуляция боя: игрок со стартовым набором против групп врагов по опасности.
 * ИИ здесь простой (тестовый, не src/ai): подойти, ударить/выстрелить, перезарядиться, полечиться.
 * Выводит в консоль среднюю длину боя и процент побед; проверяет грубые цели баланса.
 */
import { describe, expect, it } from 'vitest';
import { hashSeed, Rng } from '../src/core/rng';
import { newCharacter } from '../src/model/character';
import { syncUidCounter } from '../src/model/inventory';
import { startingKit } from '../src/model/session';
import type { PlayerState } from '../src/model/types';
import { findPath } from '../src/rules/pathfinding';
import { applyAction, currentCombatant, startCombat } from '../src/rules/combat/engine';
import { createEnemy, createPlayerCombatant, PLAYER_ID, rollSpawnGroup } from '../src/rules/combat/enemies';
import { combatMapFrom } from '../src/rules/combat/map';
import { affordablePath, attackOf, canReload, previewAttack } from '../src/rules/combat/rules';
import type { Action, Combatant, CombatEvent, CombatMap, CombatState } from '../src/rules/combat/types';
import { chebyshev } from '../src/rules/los';
import { Ground, Prop, type MapData, type Point } from '../src/worldgen/types';

export function arena(seed: number): MapData {
  const width = 24;
  const height = 16;
  const ground = new Uint8Array(width * height).fill(Ground.Dirt);
  const props = new Uint8Array(width * height);
  const rng = new Rng(hashSeed('arena', seed));
  for (let i = 0; i < 14; i++) {
    const x = rng.int(6, width - 6);
    const y = rng.int(1, height - 2);
    props[y * width + x] = rng.pick([Prop.Barrel, Prop.Rock, Prop.Crate, Prop.BigRock]);
  }
  return { width, height, seed, kind: 'test', ground, props, entrance: { x: 2, y: 8 }, exits: [] };
}

export function starterPlayer(): PlayerState {
  const c = newCharacter('Странник');
  c.attributes = { str: 6, agi: 7, end: 6, per: 6, int: 5, cha: 5 };
  c.tagSkills = ['improvised', 'melee', 'medicine'];
  c.hp = 20 + 6 + 2 * 6;
  return { character: c, inventory: startingKit(c) };
}

function occupiedBy(state: CombatState, self: Combatant): (x: number, y: number) => boolean {
  return (x, y) => !Object.values(state.combatants).some((o) => o.alive && o.id !== self.id && o.pos.x === x && o.pos.y === y);
}

/** Путь до соседней с целью клетки (обрезается по ОД). */
function approach(state: CombatState, mapData: MapData, self: Combatant, goal: Point): Point[] {
  let best: Point[] | null = null;
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++) {
      if (dx === 0 && dy === 0) continue;
      const g = { x: goal.x + dx, y: goal.y + dy };
      const p = findPath(mapData, self.pos, g, { passable: occupiedBy(state, self), maxNodes: 2000 });
      if (p && (!best || p.length < best.length)) best = p;
    }
  return best ? affordablePath(state, self.id, best) : [];
}

function retreat(state: CombatState, mapData: MapData, self: Combatant, from: Point): Point[] {
  const dirX = Math.sign(self.pos.x - from.x) || 1;
  const goal = { x: dirX > 0 ? mapData.width - 1 : 0, y: self.pos.y };
  const p = findPath(mapData, self.pos, goal, { passable: occupiedBy(state, self), maxNodes: 2000 });
  return p ? affordablePath(state, self.id, p) : [];
}

/** Одно решение тестового ИИ. */
export function simpleDecide(state: CombatState, map: CombatMap, mapData: MapData, self: Combatant): Action {
  const foes = Object.values(state.combatants).filter((o) => o.alive && o.faction !== self.faction && o.faction !== 'neutral');
  if (foes.length === 0) return { type: 'endTurn' };
  if (self.faction === 'hostile' && !self.aware) return { type: 'endTurn' };
  const target = foes.reduce((a, b) => (chebyshev(a.pos, self.pos) <= chebyshev(b.pos, self.pos) ? a : b));

  // Лечение.
  if (self.hp < self.maxHp * 0.4) {
    const med = self.inventory.items.find((s) => s.defId === 'stim' || s.defId === 'bandage');
    if (med && self.ap >= 4) return { type: 'useItem', itemUid: med.uid };
  }
  if (self.ai === 'coward' && self.hp < self.maxHp * 0.3) {
    const path = retreat(state, mapData, self, target.pos);
    if (path.length > 0) return { type: 'move', path };
    return { type: 'endTurn' };
  }

  const profile = attackOf(self);
  const dist = chebyshev(self.pos, target.pos);
  // Игрок: вдали — ствол, вплотную — ближнее оружие.
  if (self.faction === 'player' && self.ap >= 1) {
    const w2 = self.inventory.activeWeapon === 'weapon1' ? 'weapon2' : 'weapon1';
    const otherUid = self.inventory.equipped[w2];
    if (otherUid && profile) {
      const gunReady = profile.usesAmmo && (profile.loaded > 0 || canReload(self) === null);
      if (profile.melee && dist > 2 && !gunReady) {
        // остаёмся с ближним — второй ствол проверим ниже
      }
      if (profile.usesAmmo && profile.loaded === 0 && canReload(self) !== null) return { type: 'switchWeapon' };
      if (profile.usesAmmo && dist <= 1 && self.ap >= 5) return { type: 'switchWeapon' };
      if (profile.melee && dist >= 3) {
        const gun = self.inventory.items.find((s) => s.uid === otherUid);
        const ammoLeft = self.inventory.items.some((s) => s.defId === 'ammo_scrap');
        if (gun && ((gun.loaded ?? 0) > 0 || ammoLeft)) return { type: 'switchWeapon' };
      }
    }
  }

  const pv = previewAttack(state, map, self.id, target.id);
  if (pv.allowed) return { type: 'attack', target: target.id };
  if (pv.reason === 'Нет патронов') {
    if (canReload(self) === null && self.ap >= 2) return { type: 'reload' };
    if (self.inventory.equipped.weapon2 && self.ap >= 1) return { type: 'switchWeapon' };
  }
  if (pv.reason === 'Не хватает ОД') return { type: 'endTurn' };
  const path = approach(state, mapData, self, target.pos);
  if (path.length > 0) return { type: 'move', path };
  return { type: 'endTurn' };
}

export interface FightResult {
  outcome: 'victory' | 'fled' | 'defeat' | 'timeout';
  rounds: number;
  events: CombatEvent[];
  hpLeft: number;
}

export function runFight(seed: number, danger: number, maxRounds = 40): FightResult {
  syncUidCounter([]);
  const rng = new Rng(hashSeed('fight', seed, danger));
  const mapData = arena(seed);
  const map = combatMapFrom(mapData);
  const ps = starterPlayer();
  const player = createPlayerCombatant(ps, { x: 2, y: 8 });
  const group = rollSpawnGroup(danger, rng);
  const enemies = group.map((id, i) => {
    let pos: Point;
    do pos = { x: rng.int(9, 15), y: rng.int(3, 12) };
    while (!map.isWalkable(pos.x, pos.y) || [player.pos, ...[]].some((p) => p.x === pos.x && p.y === pos.y));
    return createEnemy(id, pos, rng, i);
  });
  // Разнести врагов по разным клеткам.
  for (let i = 0; i < enemies.length; i++)
    for (let j = 0; j < i; j++)
      while (enemies[i]!.pos.x === enemies[j]!.pos.x && enemies[i]!.pos.y === enemies[j]!.pos.y) {
        const p = { x: rng.int(9, 15), y: rng.int(3, 12) };
        if (map.isWalkable(p.x, p.y)) enemies[i]!.pos = p;
      }
  const { state, events } = startCombat([player, ...enemies], map, rng, { surprise: false });
  let guard = 0;
  while (!state.over && state.round <= maxRounds && guard++ < 20000) {
    const c = currentCombatant(state);
    if (!c) break;
    let action = simpleDecide(state, map, mapData, c);
    let ev = applyAction(state, map, rng, action);
    if (ev.length === 1 && ev[0]!.type === 'error') {
      action = { type: 'endTurn' };
      ev = applyAction(state, map, rng, action);
    }
    events.push(...ev);
  }
  const p = state.combatants[PLAYER_ID]!;
  return { outcome: state.over ? state.outcome! : 'timeout', rounds: state.round, events, hpLeft: p.hp };
}

describe('симуляция боя по опасности', () => {
  it('500 боёв на каждую опасность: на 1–2 игрок обычно побеждает, на 5+ опасно', () => {
    const N = 500;
    const stats: Record<number, { win: number; rounds: number; timeout: number; hp: number }> = {};
    for (const danger of [0, 1, 2, 3, 4, 5, 7]) {
      const s = { win: 0, rounds: 0, timeout: 0, hp: 0 };
      for (let i = 0; i < N; i++) {
        const r = runFight(i, danger);
        if (r.outcome === 'victory') {
          s.win += 1;
          s.hp += r.hpLeft;
        }
        if (r.outcome === 'timeout') s.timeout += 1;
        s.rounds += r.rounds;
      }
      stats[danger] = s;
    }
    const lines = Object.entries(stats).map(
      ([d, s]) =>
        `danger ${d}: побед ${((100 * s.win) / N).toFixed(1)} %, раундов в среднем ${(s.rounds / N).toFixed(1)}, ` +
        `HP после победы ${(s.win ? s.hp / s.win : 0).toFixed(1)}, ничьих по лимиту ${s.timeout}`,
    );
    console.log(`[combat-sim] N=${N}\n${lines.join('\n')}`);
    expect(stats[1]!.win / N).toBeGreaterThan(0.75);
    expect(stats[2]!.win / N).toBeGreaterThan(0.6);
    expect(stats[5]!.win / N).toBeLessThan(0.6);
    expect(stats[7]!.win / N).toBeLessThan(stats[2]!.win / N);
  }, 120_000);
});
