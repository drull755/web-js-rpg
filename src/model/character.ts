/**
 * Правила персонажа (spec 5): атрибуты с модификаторами, производные характеристики, навыки, уровни,
 * проверка созданного персонажа. Чистые функции над Character, без Phaser.
 */
import { EventBus } from '../core/events';
import { t as tr } from '../core/i18n';
import { getTrait, sumModifiers } from './content';
import { effectModifiers, linkGear } from './effects';
import { totalWeight } from './inventory';
import { perkModifiers, perkXpMult } from './perks';
import {
  ATTR_BASE,
  ATTR_CREATION_POOL,
  ATTR_MAX,
  ATTR_MIN,
  ATTRIBUTES,
  SKILL_CAP,
  SKILLS,
  TAG_SKILL_BONUS,
  TAG_SKILL_COUNT,
  type Attributes,
  type Character,
  type DerivedStats,
  type Gender,
  type Inventory,
  type Modifier,
  type SkillId,
} from './types';

/** Штраф ОД при перегрузе (spec 7). */
export const OVERLOAD_AP_PENALTY = 2;
/** Сколько процентов навыка можно набрать вложением очков; выше — только перки и снаряжение (spec 5.3). */
export const SKILL_INVEST_CAP = 100;

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

function zeroSkills(): Record<SkillId, number> {
  return Object.fromEntries(SKILLS.map((s) => [s, 0])) as Record<SkillId, number>;
}

/** На сколько килограммов облучение уменьшает переносимый вес. */
export function radiationCarryPenalty(c: Character, inv: Inventory): number {
  if (!c.radiation) return 0;
  const clean: Character = { ...c, radiation: 0 };
  linkGear(clean, inv);
  return derivedStats(clean).carryWeight - derivedStats(c).carryWeight;
}

/** Все модификаторы персонажа: черты, эффекты `mod` перков, препараты, облучение, ломка, надетая броня. */
export function characterModifiers(c: Character): Modifier[] {
  const out: Modifier[] = [];
  for (const id of c.traits) out.push(...getTrait(id).modifiers);
  out.push(...perkModifiers(c), ...effectModifiers(c));
  return out;
}

/** События прокачки: кто бы ни начислил опыт (бой, квест, ink, проверка навыка), HUD узнаёт о новом уровне. */
export type LevelEvents = {
  levelUp: { character: Character; level: number; levelsGained: number };
};
export const levelEvents = new EventBus<LevelEvents>();

export function newCharacter(name: string, gender: Gender = 'm'): Character {
  const c: Character = {
    name,
    gender,
    level: 1,
    xp: 0,
    attributes: Object.fromEntries(ATTRIBUTES.map((a) => [a, ATTR_BASE])) as Attributes,
    skillInvested: zeroSkills(),
    tagSkills: [],
    traits: [],
    perks: [],
    unspentSkillPoints: 0,
    hp: 0,
  };
  c.hp = derivedStats(c).maxHp;
  return c;
}

/** Атрибуты с модификаторами черт, кламп 1..10. */
export function effectiveAttributes(c: Character): Attributes {
  const mods = characterModifiers(c);
  const out = {} as Attributes;
  for (const a of ATTRIBUTES) out[a] = clamp(c.attributes[a] + sumModifiers(mods, a), ATTR_MIN, ATTR_MAX);
  return out;
}

/** Прибавка HP за уровень: `3 + floor(Вын/2)`. */
export function hpPerLevel(c: Character): number {
  return 3 + Math.floor(effectiveAttributes(c).end / 2);
}

/**
 * Производные характеристики (spec 5.2). Если передан инвентарь и персонаж перегружен — ОД -2.
 * Нижние границы: ОД ≥ 1, HP ≥ 1, вес ≥ 0, крит ≥ 0.
 */
export function derivedStats(c: Character, inv?: Inventory): DerivedStats {
  const a = effectiveAttributes(c);
  const mods = characterModifiers(c);
  const m = (k: keyof DerivedStats): number => sumModifiers(mods, k);
  const carryWeight = Math.max(0, 20 + 10 * a.str + m('carryWeight'));
  let ap = 5 + Math.floor(a.agi / 2) + m('ap');
  if (inv && totalWeight(inv) > carryWeight) ap -= OVERLOAD_AP_PENALTY;
  return {
    maxHp: Math.max(1, 20 + a.str + 2 * a.end + (c.level - 1) * (3 + Math.floor(a.end / 2)) + m('maxHp')),
    ap: Math.max(1, ap),
    carryWeight,
    initiative: a.agi + a.per + m('initiative'),
    critChance: Math.max(0, a.per + Math.floor(a.agi / 2) + m('critChance')),
    skillPointsPerLevel: Math.max(1, 6 + 2 * a.int + m('skillPointsPerLevel')),
  };
}

/** База навыка от (эффективных) атрибутов, spec 5.3. */
export function skillBase(c: Character, skill: SkillId): number {
  const { str, agi, end, per, int, cha } = effectiveAttributes(c);
  switch (skill) {
    case 'lightGuns': return 5 + 4 * agi;
    case 'heavyGuns': return 2 * str + 2 * per;
    case 'improvised': return 2 * agi + 2 * int;
    case 'melee': return 10 + 2 * str + 2 * agi;
    case 'explosives': return 2 * per + 2 * agi;
    case 'medicine': return 5 + 2 * int + per;
    case 'lockpick': return 5 + 2 * agi + 2 * per;
    case 'electronics': return 3 * int;
    case 'repair': return 2 * int + 2 * str;
    case 'stealth': return 5 + 3 * agi;
    case 'speech': return 5 + 4 * cha;
    case 'barter': return 3 * cha + int;
    case 'survival': return 2 * end + 2 * per;
  }
}

export function isTagSkill(c: Character, skill: SkillId): boolean {
  return c.tagSkills.includes(skill);
}

/** Навык без модификаторов: база + профиль (+20 и ×2 за очко). */
function skillNatural(c: Character, skill: SkillId): number {
  const tag = isTagSkill(c, skill);
  return skillBase(c, skill) + (tag ? TAG_SKILL_BONUS : 0) + c.skillInvested[skill] * (tag ? 2 : 1);
}

/** Итоговый навык: база + профиль + вложенное + модификаторы, кламп 0..150. */
export function skillValue(c: Character, skill: SkillId): number {
  return clamp(skillNatural(c, skill) + sumModifiers(characterModifiers(c), skill), 0, SKILL_CAP);
}

/** Опыт, нужный для достижения уровня n: `500·n·(n-1)/2` (уровень 1 — 0). */
export function xpForLevel(n: number): number {
  return (500 * n * (n - 1)) / 2;
}

/**
 * Начисляет опыт (с множителем перков); за каждый уровень — очки навыков и прибавка HP (текущее и максимум).
 * Перк — каждые PERK_EVERY уровней (leveling.ts считает свободные выборы по уровню). При новом уровне —
 * событие `levelEvents.levelUp`.
 */
export function addXp(c: Character, amount: number): { levelsGained: number } {
  c.xp += Math.max(0, Math.floor(amount * perkXpMult(c) + 1e-6));
  let levelsGained = 0;
  while (c.xp >= xpForLevel(c.level + 1)) {
    const gain = hpPerLevel(c);
    c.level += 1;
    c.unspentSkillPoints += derivedStats(c).skillPointsPerLevel;
    c.hp += gain;
    levelsGained += 1;
  }
  if (levelsGained > 0) levelEvents.emit('levelUp', { character: c, level: c.level, levelsGained });
  return { levelsGained };
}

/** Можно ли вложить очко: есть свободные очки и естественный навык ещё < 100. */
export function canInvestSkillPoint(c: Character, skill: SkillId): boolean {
  return c.unspentSkillPoints > 0 && skillNatural(c, skill) < SKILL_INVEST_CAP;
}

export function investSkillPoint(c: Character, skill: SkillId): boolean {
  if (!canInvestSkillPoint(c, skill)) return false;
  c.unspentSkillPoints -= 1;
  c.skillInvested[skill] += 1;
  return true;
}

/** Сколько очков атрибутов ещё не распределено при создании (может быть < 0 при переборе). */
export function creationPointsLeft(c: Character): number {
  const spent = ATTRIBUTES.reduce((s, a) => s + (c.attributes[a] - ATTR_BASE), 0);
  return ATTR_CREATION_POOL - spent;
}

/** Ошибки созданного персонажа (пустой массив — всё верно). Тексты для показа игроку. */
export function validateCreation(c: Character): string[] {
  const e: string[] = [];
  if (c.name.trim().length === 0) e.push(tr('create.err.noName'));
  for (const a of ATTRIBUTES) {
    const v = c.attributes[a];
    if (!Number.isInteger(v) || v < ATTR_MIN || v > ATTR_MAX) e.push(tr('create.err.attrRange', { attr: tr(`attr.${a}`), min: ATTR_MIN, max: ATTR_MAX }));
  }
  const left = creationPointsLeft(c);
  if (left > 0) e.push(tr('create.err.pointsLeft', { n: left }));
  if (left < 0) e.push(tr('create.err.pointsOver', { n: -left }));
  const tags = new Set(c.tagSkills);
  if (tags.size !== c.tagSkills.length) e.push(tr('create.err.tagsDup'));
  if (c.tagSkills.some((s) => !SKILLS.includes(s))) e.push(tr('create.err.tagUnknown'));
  if (c.tagSkills.length !== TAG_SKILL_COUNT) e.push(tr('create.err.tagCount', { n: TAG_SKILL_COUNT, picked: c.tagSkills.length }));
  if (c.traits.length > 2) e.push(tr('create.err.traitCount', { n: 2, picked: c.traits.length }));
  if (new Set(c.traits).size !== c.traits.length) e.push(tr('create.err.traitsDup'));
  for (const t of c.traits) {
    try {
      getTrait(t);
    } catch {
      e.push(tr('create.err.traitUnknown', { id: t }));
    }
  }
  return e;
}
