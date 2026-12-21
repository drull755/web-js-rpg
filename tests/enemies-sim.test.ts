/**
 * Баланс M6: headless-бои на настоящем движке и настоящем ИИ (src/ai) с обеих сторон — игроком играет
 * профиль `tactical` (укрытия, лечение). Стартовый персонаж против групп из spawns.json по опасности
 * и типу локации; персонаж 5 уровня против босса акта 1. Результаты пишутся в консоль ([enemies-sim]).
 */
import { describe, expect, it } from 'vitest';
import { hashSeed, Rng } from '../src/core/rng';
import { addXp, newCharacter } from '../src/model/character';
import { addItem, emptyInventory, equip, syncUidCounter } from '../src/model/inventory';
import { LevelUpDraft } from '../src/model/leveling';
import { startingKit } from '../src/model/session';
import type { PlayerState, SkillId } from '../src/model/types';
import { createEnemy, createPlayerCombatant, PLAYER_ID, rollSpawnGroup } from '../src/rules/combat/enemies';
import { combatMapFrom } from '../src/rules/combat/map';
import type { Combatant } from '../src/rules/combat/types';
import { Ground, Prop, type MapData, type Point } from '../src/worldgen/types';
import { runBattle } from './ai-fixtures';

function arena(seed: number, props = 14): MapData {
  const width = 24;
  const height = 16;
  const ground = new Uint8Array(width * height).fill(Ground.Dirt);
  const pr = new Uint8Array(width * height);
  const rng = new Rng(hashSeed('arena', seed));
  for (let i = 0; i < props; i++) {
    const x = rng.int(6, width - 6);
    const y = rng.int(1, height - 2);
    pr[y * width + x] = rng.pick([Prop.Barrel, Prop.Rock, Prop.Crate, Prop.BigRock]);
  }
  return { width, height, seed, kind: 'test', ground, props: pr, entrance: { x: 2, y: 8 }, exits: [] };
}

/** Стартовый персонаж как в combat-sim: Лов 7, профильные — самопал, ближний бой, медицина. */
export function starter(): PlayerState {
  const c = newCharacter('Странник');
  c.attributes = { str: 6, agi: 7, end: 6, per: 6, int: 5, cha: 5 };
  c.tagSkills = ['improvised', 'melee', 'medicine'];
  c.hp = 20 + 6 + 2 * 6;
  return { character: c, inventory: startingKit(c) };
}

/**
 * Персонаж `level` уровня к концу акта 1: очки — в лёгкое оружие до 100, остальное в медицину;
 * перк «Твёрдая рука»; пистолет, ПП или охотничья винтовка, кожаная броня, каска, 3 стимулятора и 2 бинта.
 */
export function veteran(level: number, weapon: 'pistol' | 'hunting_rifle' | 'smg' = 'pistol', perks = ['steady_hand', 'tough']): PlayerState {
  const c = newCharacter('Ветеран');
  c.attributes = { str: 6, agi: 7, end: 6, per: 6, int: 5, cha: 5 };
  c.tagSkills = ['lightGuns', 'melee', 'medicine'];
  c.hp = 20 + 6 + 2 * 6;
  addXp(c, (500 * level * (level - 1)) / 2);
  const d = new LevelUpDraft(c);
  const order: SkillId[] = ['lightGuns', 'medicine', 'melee'];
  for (const s of order) while (d.inc(s));
  d.commit();
  for (const p of perks) {
    const dd = new LevelUpDraft(c);
    if (dd.selectPerk(p)) dd.commit();
  }
  c.hp = 9999;
  const inv = emptyInventory();
  const ammo = weapon === 'hunting_rifle' ? 'ammo_rifle' : 'ammo_9mm';
  const mag = weapon === 'hunting_rifle' ? 5 : weapon === 'smg' ? 24 : 8;
  const w = addItem(inv, weapon, 1, { loaded: mag });
  addItem(inv, ammo, weapon === 'hunting_rifle' ? 25 : 60);
  const bat = addItem(inv, 'nail_bat');
  const armor = addItem(inv, 'leather_armor');
  const hat = addItem(inv, 'hard_hat');
  const stim = addItem(inv, 'stim', 3);
  const band = addItem(inv, 'bandage', 2);
  equip(inv, w.uid, 'weapon1');
  equip(inv, bat.uid, 'weapon2');
  equip(inv, armor.uid, 'body');
  equip(inv, hat.uid, 'head');
  equip(inv, stim.uid, 'belt1');
  equip(inv, band.uid, 'belt2');
  return { character: c, inventory: inv };
}

export interface SimResult {
  outcome: 'victory' | 'fled' | 'defeat' | 'timeout';
  rounds: number;
  hpLeft: number;
  errors: number;
}

export function fight(seed: number, enemyIds: string[], make: () => PlayerState, opts: { minX?: number; maxX?: number; props?: number } = {}): SimResult {
  syncUidCounter([]);
  const rng = new Rng(hashSeed('m6-fight', seed, enemyIds.join(',')));
  const mapData = arena(seed, opts.props);
  const map = combatMapFrom(mapData);
  const ps = make();
  const player = createPlayerCombatant(ps, { x: 2, y: 8 });
  player.hp = Math.min(player.hp, player.maxHp);
  ps.character.hp = player.hp;
  player.ai = PLAYER_AI;
  const taken: Point[] = [player.pos];
  const enemies: Combatant[] = enemyIds.map((id, i) => {
    let pos: Point;
    let guard = 0;
    do pos = { x: rng.int(opts.minX ?? 9, opts.maxX ?? 15), y: rng.int(3, 12) };
    while ((!map.isWalkable(pos.x, pos.y) || taken.some((p) => p.x === pos.x && p.y === pos.y)) && guard++ < 200);
    taken.push(pos);
    const e = createEnemy(id, pos, rng, i);
    e.aware = true;
    return e;
  });
  const r = runBattle([player, ...enemies], map, rng, 50);
  const p = r.state.combatants[PLAYER_ID] as Combatant;
  return { outcome: r.state.over ? (r.state.outcome ?? 'victory') : 'timeout', rounds: r.rounds, hpLeft: p.hp, errors: r.errors.length };
}

interface Agg {
  n: number;
  win: number;
  rounds: number;
  hp: number;
  timeout: number;
  defeat: number;
  errors: number;
}

function aggregate(results: SimResult[]): Agg {
  const a: Agg = { n: results.length, win: 0, rounds: 0, hp: 0, timeout: 0, defeat: 0, errors: 0 };
  for (const r of results) {
    if (r.outcome === 'victory') {
      a.win++;
      a.hp += r.hpLeft;
    }
    if (r.outcome === 'timeout') a.timeout++;
    if (r.outcome === 'defeat') a.defeat++;
    a.rounds += r.rounds;
    a.errors += r.errors;
  }
  return a;
}

const line = (label: string, a: Agg): string =>
  `${label.padEnd(28)} побед ${((100 * a.win) / a.n).toFixed(1).padStart(5)} %, раундов ${(a.rounds / a.n).toFixed(1).padStart(4)}, ` +
  `поражений ${((100 * a.defeat) / a.n).toFixed(1).padStart(5)} %, HP после победы ${(a.win ? a.hp / a.win : 0).toFixed(1).padStart(4)}, лимит ${a.timeout}, ошибок ИИ ${a.errors}`;

/** Профиль ИИ, которым играет «игрок» (для экспериментов: SIM_PLAYER_AI=tactical). */
const ENV = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const PLAYER_AI = (ENV.SIM_PLAYER_AI ?? 'aggressive') as Combatant['ai'] & string;
/** Множитель числа боёв: по умолчанию 0.5 (~1 мин), SIM_SCALE=1 — полный прогон для отчёта. */
const SCALE = Number(ENV.SIM_SCALE ?? 0.5);

const NEW_ENEMIES = ['dog_alpha', 'acid_slug', 'raider_sniper', 'raider_brute', 'bunker_turret', 'security_bot'];

describe('баланс M6: симуляция с настоящим ИИ', () => {
  it('стартовый персонаж против групп по опасности: danger 1–3 — побед ≥ 85 %', () => {
    const N = Math.max(10, Math.round(160 * SCALE));
    const out: string[] = [];
    const win: Record<string, number> = {};
    for (const kind of [undefined, 'cave', 'bunker'] as const) {
      for (const danger of [1, 2, 3, 4, 5]) {
        const res: SimResult[] = [];
        for (let i = 0; i < N; i++) {
          const group = rollSpawnGroup(danger, new Rng(hashSeed('group', i, danger, kind ?? 'any')), kind);
          res.push(fight(i, group, starter));
        }
        const a = aggregate(res);
        win[`${kind ?? 'any'}:${danger}`] = a.win / a.n;
        out.push(line(`${kind ?? 'пустошь'} danger ${danger}`, a));
        expect(a.errors).toBe(0);
      }
    }
    console.log(`[enemies-sim] стартовый персонаж, N=${N} на клетку\n${out.join('\n')}`);
    for (const kind of ['any', 'cave', 'bunker'])
      for (const d of [1, 2, 3]) expect(win[`${kind}:${d}`], `${kind} danger ${d}`).toBeGreaterThanOrEqual(0.85);
  }, 300_000);

  it('новые враги один на один со стартовым персонажем', () => {
    const N = Math.max(10, Math.round(150 * SCALE));
    const out: string[] = [];
    for (const id of NEW_ENEMIES) {
      const a = aggregate(Array.from({ length: N }, (_, i) => fight(i, [id], starter)));
      out.push(line(id, a));
      expect(a.errors).toBe(0);
    }
    console.log(`[enemies-sim] 1 на 1, стартовый персонаж, N=${N}\n${out.join('\n')}`);
  }, 120_000);

  it('босс акта 1: стартовый проигрывает, персонаж 4–5 уровня — тяжело, но проходимо', () => {
    const N = Math.max(10, Math.round(150 * SCALE));
    const out: string[] = [];
    const rate: Record<string, number> = {};
    const cases: [string, () => PlayerState][] = [
      ['стартовый (ур. 1)', starter],
      ['ур. 4, пистолет', () => veteran(4, 'pistol')],
      ['ур. 4, охотн. винтовка', () => veteran(4, 'hunting_rifle')],
      ['ур. 4, ПП', () => veteran(4, 'smg')],
      ['ур. 5, пистолет', () => veteran(5, 'pistol')],
      ['ур. 5, ПП', () => veteran(5, 'smg')],
      ['ур. 5, охотн. винтовка', () => veteran(5, 'hunting_rifle')],
    ];
    for (const [label, make] of cases) {
      const a = aggregate(Array.from({ length: N }, (_, i) => fight(i, ['boss_signal_warden'], make, { minX: 14, maxX: 19 })));
      rate[label] = a.win / a.n;
      out.push(line(label, a));
      expect(a.errors).toBe(0);
    }
    console.log(`[enemies-sim] босс boss_signal_warden, N=${N}\n${out.join('\n')}`);
    expect(rate['стартовый (ур. 1)']).toBeLessThan(0.15);
    expect(rate['ур. 5, пистолет']).toBeGreaterThan(0.45);
    expect(rate['ур. 5, пистолет']).toBeLessThan(0.9);
  }, 300_000);
});
