/**
 * Финальный бой с «Набатом» (docs/story/chapters.md §2.10) на настоящем движке и ИИ: щит-пилоны, фазы,
 * поправки боя по полу (docs/story/forces.md) и союзники. Плюс единичные проверки guardedBy и mods.
 */
import { describe, expect, it } from 'vitest';
import { hashSeed, Rng } from '../src/core/rng';
import { findItemDef } from '../src/model/content';
import { addItem, emptyInventory, syncUidCounter } from '../src/model/inventory';
import type { PlayerState } from '../src/model/types';
import { checkPhases } from '../src/rules/combat/abilities';
import { applyAction, canSee, currentCombatant, startCombat } from '../src/rules/combat/engine';
import { createEnemy, createPlayerCombatant, PLAYER_ID } from '../src/rules/combat/enemies';
import { combatMapFrom } from '../src/rules/combat/map';
import type { Combatant, CombatState } from '../src/rules/combat/types';
import { pathTo, reachable } from '../src/ai/grid';
import { stepCost } from '../src/ai/rulesBridge';
import { newLog, runTurn } from './ai-fixtures';
import { arena, equipBest, veteran } from './sim';

const F = { damage: 0.7, apLoss: 2 };
const M = { damage: 1.15 };
const CORE = ['ch10_boss_nabat', 'nabat_pylon', 'nabat_pylon', 'nabat_pylon'];

/** Герой 15 уровня с винтовкой и костюмом оператора (их отдаёт Голос) и запасом аптечек. */
function endgame(): PlayerState {
  const { character: c } = veteran(15, 'pistol', ['steady_hand', 'weak_spot', 'tough', 'scrap_breaker', 'armor_piercer'], 'leather_armor', 130);
  c.attributes = { ...c.attributes, agi: 8, per: 8, end: 7 };
  const inv = emptyInventory();
  addItem(inv, 'ch10_operator_rifle');
  addItem(inv, 'ammo_heavy_cell', 90);
  addItem(inv, 'ch10_operator_suit');
  addItem(inv, 'ch9_alpine_helm');
  addItem(inv, 'ch10_last_medkit', 4);
  addItem(inv, 'ch9_trauma_kit', 3);
  equipBest(c, inv);
  return { character: c, inventory: inv };
}

/** Живой игрок не стоит против щита: если уязвимых врагов не видно, он обходит к ближайшему. */
function flank(state: CombatState, map: ReturnType<typeof combatMapFrom>, rng: Rng, me: Combatant, foes: Combatant[]): boolean {
  const open = foes.filter((e) => e.alive && !e.ab?.invulnerable);
  if (open.length === 0 || open.some((e) => canSee(state, map, me.id, e.id))) return false;
  const busy = Object.values(state.combatants).filter((c) => c.alive && c.id !== me.id);
  const reach = reachable(map, me.pos, 60, (x, y) => map.isWalkable(x, y) && !busy.some((c) => c.pos.x === x && c.pos.y === y));
  const gap = (i: number): number => Math.min(...open.map((e) => Math.max(Math.abs((i % map.width) - e.pos.x), Math.abs(Math.floor(i / map.width) - e.pos.y))));
  const goal = reach.cells.reduce((b, i) => (gap(i) + reach.steps[i]! * 0.1 < gap(b) + reach.steps[b]! * 0.1 ? i : b), reach.cells[0]!);
  const path = pathTo(reach, goal).slice(0, Math.floor(me.ap / stepCost(me)));
  if (path.length) applyAction(state, map, rng, { type: 'move', path });
  return !open.some((e) => canSee(state, map, me.id, e.id));
}

/** ИИ «aggressive» не лечится; живой игрок лечится. */
function heal(state: CombatState, map: ReturnType<typeof combatMapFrom>, rng: Rng, me: Combatant): void {
  const kit = me.inventory.items.find((i) => i.defId === 'ch10_last_medkit' || i.defId === 'ch9_trauma_kit');
  if (kit) applyAction(state, map, rng, { type: 'useItem', itemUid: kit.uid });
}

function battle(seed: number, foes: string[], mods?: Combatant['mods'], allies: string[] = []): { win: boolean; rounds: number; hp: number; errors: number; over: boolean } {
  syncUidCounter([]);
  const rng = new Rng(hashSeed('nabat', seed));
  const map = combatMapFrom(arena(seed, 18));
  const player = createPlayerCombatant(endgame(), { x: 3, y: 8 });
  player.hp = player.maxHp;
  player.ai = 'aggressive';
  const taken = [player.pos];
  const put = (id: string, i: number, x0: number, x1: number): Combatant => {
    let pos = { x: x0, y: 8 };
    for (let k = 0; k < 200; k++) {
      pos = { x: rng.int(x0, x1), y: rng.int(3, 12) };
      if (map.isWalkable(pos.x, pos.y) && !taken.some((p) => p.x === pos.x && p.y === pos.y)) break;
    }
    taken.push(pos);
    const e = createEnemy(id, pos, rng, i);
    e.aware = true;
    return e;
  };
  const enemies = foes.map((id, i) => put(id, i, 12, 17));
  if (mods) for (const e of enemies) e.mods = mods;
  // Потерял героя из виду — бой на карте кончается, но ядро живо: герой возвращается и начинает снова.
  const all = [player, ...enemies, ...allies.map((id, i) => put(id, 20 + i, 5, 9))];
  const log = newLog();
  let rounds = 0;
  for (let k = 0; k < 4 && player.hp > 0 && enemies.some((e) => e.alive); k++) {
    for (const e of enemies) e.aware = true;
    const { state } = startCombat(all.filter((c) => c.alive), map, rng, { surprise: false });
    for (let turns = 0; !state.over && turns < 160; turns++) {
      if (currentCombatant(state)?.id === PLAYER_ID) {
        if (player.hp < player.maxHp * 0.5) heal(state, map, rng, player);
        if (flank(state, map, rng, player, enemies)) {
          if (!state.over && currentCombatant(state)?.id === PLAYER_ID) applyAction(state, map, rng, { type: 'endTurn' });
          continue;
        }
      }
      runTurn(state, map, rng, log, { applyEnd: true });
    }
    rounds += state.round;
  }
  return { win: player.hp > 0 && enemies.every((e) => !e.alive), rounds, hp: player.hp, errors: log.errors.length, over: player.hp <= 0 || enemies.every((e) => !e.alive) };
}

const N = 12;
const series = (foes: string[], mods?: Combatant['mods'], allies?: string[]) => {
  const rs = Array.from({ length: N }, (_, i) => battle(i, foes, mods, allies));
  expect(rs.reduce((s, r) => s + r.errors, 0)).toBe(0);
  return { win: rs.filter((r) => r.win).length / N, rounds: rs.reduce((s, r) => s + r.rounds, 0) / N, stuck: rs.filter((r) => !r.over).length, all: rs.map((r) => `${r.win ? 'W' : r.over ? 'L' : '?'}${r.rounds}:${r.hp}`).join(' ') };
};

describe('«Набат»: щит и фазы', () => {
  const setup = (foes: string[]) => {
    const rng = new Rng(3);
    const map = combatMapFrom(arena(1, 0));
    const player = createPlayerCombatant(endgame(), { x: 3, y: 8 });
    const list = foes.map((id, i) => createEnemy(id, { x: 12 + i, y: 8 }, rng, i));
    const { state } = startCombat([player, ...list], map, rng, { surprise: false });
    return { state, map, rng, boss: list[0]!, pylons: list.slice(1) };
  };

  it('пока стоит хоть один пилон, ядро неуязвимо; потом — вторая фаза с 500 ОЗ', () => {
    const { state, map, rng, boss, pylons } = setup(CORE);
    expect(boss.ab?.invulnerable).toBe(true);
    for (const p of pylons.slice(0, 2)) (p.hp = 0), (p.alive = false);
    checkPhases(state, map, rng, []);
    expect(boss.ab?.invulnerable).toBe(true);
    (pylons[2]!.hp = 0), (pylons[2]!.alive = false);
    checkPhases(state, map, rng, []);
    expect(boss.ab?.invulnerable).toBeUndefined();
    expect(boss.hp).toBe(500);
    expect(boss.ab?.phase).toBe(0);
  });

  it('обманутый «Набат» без пилонов начинает сразу со второй фазы', () => {
    const { boss } = setup(['ch10_boss_nabat']);
    expect(boss.ab?.invulnerable).toBeUndefined();
    expect(boss.hp).toBe(500);
  });

  it('снаряжение оператора существует', () => {
    for (const id of ['ch10_operator_rifle', 'ch10_operator_suit', 'ch10_last_medkit']) expect(findItemDef(id), id).toBeDefined();
  });
});

describe.concurrent('«Набат»: бой с настоящим ИИ', () => {
  it('героиня и герой: проходимо, но не прогулка; бой кончается', () => {
    const f = series(CORE, F);
    const m = series(CORE, M);
    const fooled = series(['ch10_boss_nabat'], M);
    const allied = series(CORE, M, ['ally_warden', 'ally_choir_guard', 'ally_choir_guard']);
    const out = JSON.stringify({ f, m, fooled, allied });
    // Одиночка с одной винтовкой и простым ИИ; живой игрок с гранатами и союзниками — сильнее.
    expect(f.stuck + m.stuck + fooled.stuck + allied.stuck, out).toBeLessThanOrEqual(4);
    for (const x of [f, m, fooled]) {
      expect(x.win, out).toBeGreaterThanOrEqual(0.25);
      expect(x.win, out).toBeLessThan(1);
    }
    expect(allied.win, out).toBeGreaterThanOrEqual(0.8);
  }, 120_000);
});
