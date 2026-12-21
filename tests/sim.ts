/**
 * Общие помощники headless-симуляций боя (M6–M7): арена, бой на настоящем движке и ИИ с обеих сторон,
 * типовые персонажи и автоэкипировка персонажа из инвентаря (для прогона акта 1 и баланса).
 * Не тест: импортируется из *.test.ts.
 */
import { hashSeed, Rng } from '../src/core/rng';
import { addXp, newCharacter, skillValue } from '../src/model/character';
import { findItemDef, isArmor, isConsumable, isWeapon } from '../src/model/content';
import { addItem, emptyInventory, equip, syncUidCounter } from '../src/model/inventory';
import { LevelUpDraft } from '../src/model/leveling';
import { startingKit } from '../src/model/session';
import type { Character, Inventory, PlayerState, SkillId } from '../src/model/types';
import { createEnemy, createPlayerCombatant, PLAYER_ID } from '../src/rules/combat/enemies';
import { combatMapFrom } from '../src/rules/combat/map';
import type { Combatant } from '../src/rules/combat/types';
import { Ground, Prop, type MapData, type Point } from '../src/worldgen/types';
import { runBattle } from './ai-fixtures';

export function arena(seed: number, props = 14): MapData {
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

export type SimWeapon = 'pistol' | 'hunting_rifle' | 'smg' | 'sawed_off' | 'nail_bat' | 'nailgun';

const STYLE: Record<'gun' | 'melee' | 'scrap', SkillId[]> = {
  gun: ['lightGuns', 'medicine', 'melee'],
  melee: ['melee', 'medicine', 'lightGuns'],
  scrap: ['improvised', 'medicine', 'melee'],
};

/**
 * Персонаж `level` уровня к концу акта 1: очки — в основной навык стиля до 100, остальное в медицину;
 * перки (по одному на каждые 3 уровня, лишние не берутся); оружие, броня, каска,
 * 3 стимулятора и 2 бинта. Стиль по оружию: дубина — ближний бой, гвоздомёт — самопал, иначе лёгкое оружие.
 */
export function veteran(level: number, weapon: SimWeapon = 'pistol', perks: string[] = ['steady_hand'], armor = 'leather_armor', skillCap = 100): PlayerState {
  const style = weapon === 'nail_bat' ? 'melee' : weapon === 'nailgun' ? 'scrap' : 'gun';
  const c = newCharacter('Ветеран');
  c.attributes = { str: style === 'melee' ? 8 : 6, agi: 7, end: 6, per: 7, int: 5, cha: 5 };
  c.tagSkills = [...STYLE[style]];
  c.hp = 20 + 6 + 2 * 6;
  addXp(c, (500 * level * (level - 1)) / 2);
  const d = new LevelUpDraft(c);
  const main = STYLE[style][0]!;
  while (skillValue(d.draft, main) < skillCap && d.inc(main));
  for (const s of STYLE[style].slice(1)) while (d.inc(s));
  d.commit();
  for (const p of perks) {
    const dd = new LevelUpDraft(c);
    if (dd.selectPerk(p)) dd.commit();
  }
  c.hp = 9999;
  const inv = emptyInventory();
  const def = findItemDef(weapon)!;
  const ammo = (def as unknown as { ammo?: string }).ammo;
  addItem(inv, weapon, 1);
  if (ammo) addItem(inv, ammo, 60);
  if (weapon !== 'nail_bat') addItem(inv, 'nail_bat');
  addItem(inv, armor);
  addItem(inv, 'hard_hat');
  addItem(inv, 'stim', 3);
  addItem(inv, 'bandage', 2);
  equipBest(c, inv);
  return { character: c, inventory: inv };
}

/** Оценка оружия для персонажа: средний урон × шанс (навык) / ОД, с поправкой на дальность. */
function weaponScore(c: Character, inv: Inventory, id: string): number {
  const d = findItemDef(id);
  if (!d || !isWeapon(d)) return 0;
  const w = d as unknown as { damage: { min: number; max: number }; apCost: number; skill: SkillId; range: number; ammo?: string; magazine?: number; strRequired?: number };
  if (w.ammo && w.magazine && !inv.items.some((s) => s.defId === w.ammo && s.count > 0)) return 0;
  if ((w.strRequired ?? 0) > c.attributes.str + 1) return 0;
  const skill = skillValue(c, w.skill);
  const avg = (w.damage.min + w.damage.max) / 2;
  // Порог брони типичного противника ≈ 2–4: слабые стволы теряют больше.
  return (Math.max(1, avg - 3) * Math.min(95, skill + 30)) / w.apCost * (w.range >= 6 ? 1.15 : 1);
}

/**
 * Надеть лучшее из инвентаря: оружие (по оценке weaponScore) и запасное ближнего боя, броню на тело и
 * голову (по порогу), лечение на пояс. Магазин основного оружия заряжается из запаса.
 */
export function equipBest(c: Character, inv: Inventory): void {
  inv.equipped = {};
  const weapons = inv.items.filter((s) => isWeapon(getDef(s.defId)) && getDef(s.defId).id !== 'molotov' && getDef(s.defId).id !== 'grenade');
  weapons.sort((a, b) => weaponScore(c, inv, b.defId) - weaponScore(c, inv, a.defId));
  const main = weapons[0];
  if (main) {
    equip(inv, main.uid, 'weapon1');
    const w = getDef(main.defId) as unknown as { ammo?: string; magazine?: number };
    if (w.ammo && w.magazine) {
      const box = inv.items.find((s) => s.defId === w.ammo);
      const n = Math.min(w.magazine, box?.count ?? 0);
      if (box && n > 0) {
        main.loaded = n;
        box.count -= n;
        if (box.count === 0) inv.items.splice(inv.items.indexOf(box), 1);
      }
    }
    const melee = weapons.find((s) => s !== main && (getDef(s.defId) as unknown as { skill: string }).skill === 'melee');
    const second = melee ?? weapons.find((s) => s !== main);
    if (second) equip(inv, second.uid, 'weapon2');
  }
  for (const slot of ['body', 'head'] as const) {
    const best = inv.items
      .filter((s) => {
        const d = getDef(s.defId);
        return isArmor(d) && d.slot === slot;
      })
      .sort((a, b) => armorScore(b.defId) - armorScore(a.defId))[0];
    if (best) equip(inv, best.uid, slot);
  }
  const heals = inv.items
    .filter((s) => isConsumable(getDef(s.defId)) && healOf(s.defId) > 0)
    .sort((a, b) => healOf(b.defId) - healOf(a.defId));
  (['belt1', 'belt2', 'belt3'] as const).forEach((slot, i) => {
    const h = heals[i];
    if (h) equip(inv, h.uid, slot);
  });
}

const getDef = (id: string) => findItemDef(id)!;
function armorScore(id: string): number {
  const d = getDef(id) as unknown as { threshold?: number; resist?: Record<string, number> };
  return (d.threshold ?? 0) * 10 + (d.resist?.normal ?? 0) * 40;
}
function healOf(id: string): number {
  const d = getDef(id) as unknown as { effects?: { heal?: number }[] };
  return (d.effects ?? []).reduce((s, e) => s + (e.heal ?? 0), 0);
}

export interface SimResult {
  outcome: 'victory' | 'fled' | 'defeat' | 'timeout';
  rounds: number;
  hpLeft: number;
  errors: number;
}

const ENV = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
/** Профиль ИИ, которым играет «игрок» (для экспериментов: SIM_PLAYER_AI=tactical). */
export const PLAYER_AI = (ENV.SIM_PLAYER_AI ?? 'aggressive') as Combatant['ai'] & string;
/** Множитель числа боёв: по умолчанию 0.5 (~1 мин), SIM_SCALE=1 — полный прогон для отчёта. */
export const SCALE = Number(ENV.SIM_SCALE ?? 0.5);

export interface FightOpts {
  minX?: number;
  maxX?: number;
  props?: number;
  /** HP врагов по индексу (повреждённый босс). */
  enemyHp?: (number | undefined)[];
}

export function fight(seed: number, enemyIds: string[], make: () => PlayerState, opts: FightOpts = {}): SimResult {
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
    const hp = opts.enemyHp?.[i];
    if (hp !== undefined) e.hp = Math.min(e.hp, hp);
    e.aware = true;
    return e;
  });
  const r = runBattle([player, ...enemies], map, rng, 50);
  const p = r.state.combatants[PLAYER_ID] as Combatant;
  return { outcome: r.state.over ? (r.state.outcome ?? 'victory') : 'timeout', rounds: r.rounds, hpLeft: p.hp, errors: r.errors.length };
}

export interface Agg {
  n: number;
  win: number;
  rounds: number;
  hp: number;
  timeout: number;
  defeat: number;
  errors: number;
}

export function aggregate(results: SimResult[]): Agg {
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

export const winRate = (a: Agg): number => a.win / a.n;

export const line = (label: string, a: Agg): string =>
  `${label.padEnd(28)} побед ${((100 * a.win) / a.n).toFixed(1).padStart(5)} %, раундов ${(a.rounds / a.n).toFixed(1).padStart(4)}, ` +
  `поражений ${((100 * a.defeat) / a.n).toFixed(1).padStart(5)} %, HP после победы ${(a.win ? a.hp / a.win : 0).toFixed(1).padStart(4)}, лимит ${a.timeout}, ошибок ИИ ${a.errors}`;

/** Копия персонажа и инвентаря игрока для серии боёв (полное здоровье, лучшее снаряжение). */
export function snapshotPlayer(c: Character, inv: Inventory): () => PlayerState {
  const c0 = structuredClone(c);
  const inv0 = structuredClone(inv);
  return () => {
    const cc = structuredClone(c0);
    const ii = structuredClone(inv0);
    cc.hp = 9999;
    equipBest(cc, ii);
    // В бой — только надетое и патроны к нему (хлам прогона давал бы перегруз).
    const worn = new Set(Object.values(ii.equipped));
    const ammo = new Set(
      [ii.equipped.weapon1, ii.equipped.weapon2].map((u) => ii.items.find((s) => s.uid === u)).map((s) => (s ? (getDef(s.defId) as unknown as { ammo?: string }).ammo : undefined)),
    );
    ii.items = ii.items.filter((s) => worn.has(s.uid) || ammo.has(s.defId));
    return { character: cc, inventory: ii };
  };
}

export { PLAYER_ID };
