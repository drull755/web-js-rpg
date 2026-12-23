/**
 * Формулы боя (spec 6.3–6.5): профиль атаки, шанс попадания, урон с бронёй, криты, стоимость движения.
 * Чистые функции; бросают кости только rollDamage/rollHitPart/critEffects (через переданный Rng).
 * Движок (engine.ts), ИИ и UI считают одинаково — через эти функции.
 */
import { t as tr } from '../../core/i18n';
import type { Rng } from '../../core/rng';
import { WEAR_PENALTY, wearTier } from '../../model/condition';
import { derivedStats, effectiveAttributes, skillValue } from '../../model/character';
import { effectResist, effectThreshold } from '../../model/effects';
import { getItemDef, isArmor, isWeapon } from '../../model/content';
import { activeWeapon, findStack, overloadState, reloadBlocker, slotOf } from '../../model/inventory';
import { perkAttackBonus, perkDodge, perkResist, perkThreshold, type PerkAttackBonus } from '../../model/perks';
import type { AttackTraits, DamageType, SkillId, WeaponDef } from '../../model/types';
import type { Point } from '../../worldgen/types';
import { chebyshev, lineOfFire } from '../los';
import { affects, beyondArea, targetMult } from './area';
import { abilityHitModifier, freeSteps, untargetable, weatherSightPenalty } from './abilities';
import { isImmobile, isMechanical } from './enemies';
import {
  BODY_PARTS,
  type AttackPreview,
  type BodyPart,
  type Combatant,
  type CombatantId,
  type CombatMap,
  type CombatState,
  type NaturalAttack,
  type StatusEffect,
  type StatusId,
  sideOf,
} from './types';

// ── Константы (spec 6.3–6.5; то, чего нет в spec, — наш баланс) ─────

export const AP_STEP = 1;
export const AP_AIMED_EXTRA = 2;
export const AP_RELOAD = 2;
export const AP_SWITCH = 1;
export const AP_CROUCH = 1;
/** Предмет не с пояса (из рюкзака) стоит дороже (spec 6.3 [решить] — решено: +2). */
export const AP_BACKPACK_EXTRA = 2;
export const AP_UNARMED = 3;

/**
 * Базовая прибавка к шансу попадания (баланс M3): без неё стартовый персонаж с непрофильным
 * оружием попадал в 10–25 % случаев и бои затягивались на 15+ раундов.
 */
export const HIT_BASE = 30;
/** Вклад Восприятия в точность за каждое очко выше/ниже 5. */
export const HIT_PER_PER = 3;

export const COVER_PENALTY: Record<0 | 1 | 2, number> = { 0: 0, 1: 20, 2: 40 };
export const PART_PENALTY: Record<BodyPart, number> = {
  torso: 0, leftLeg: 10, rightLeg: 10, leftArm: 15, rightArm: 15, head: 30, eyes: 50,
};
/** Бонус уклонения за каждое неиспользованное ОД, максимум за 2 ОД (spec 6.2). */
export const DODGE_PER_AP = 5;
export const DODGE_MAX_AP = 2;
/** Цель лежит/пригнулась: по ней труднее попасть издалека и легче в упор. */
export const PRONE_RANGED_DODGE = 15;
export const PRONE_MELEE_BONUS = 15;
/** Покалеченная рука стрелка (spec 5.5). */
export const CRIPPLED_ARM_PENALTY = 20;
/** Внезапный ход (spec 6.1): бонус к попаданию и криту. */
export const SURPRISE_HIT_BONUS = 20;
export const SURPRISE_CRIT_BONUS = 20;
/** Каждая пуля очереди бросается отдельно с этим штрафом. */
export const BURST_PENALTY = 10;
/** Покалеченная голова сужает поле зрения. */
export const CRIPPLED_HEAD_SIGHT = 4;

/** Множитель крита и бонус к шансу крита при прицельном выстреле, по частям тела. */
export const CRIT_TABLE: Record<BodyPart, { mult: number; aimedBonus: number }> = {
  torso: { mult: 1.5, aimedBonus: 0 },
  leftArm: { mult: 1.5, aimedBonus: 10 },
  rightArm: { mult: 1.5, aimedBonus: 10 },
  leftLeg: { mult: 1.5, aimedBonus: 10 },
  rightLeg: { mult: 1.5, aimedBonus: 10 },
  head: { mult: 2, aimedBonus: 20 },
  eyes: { mult: 2.5, aimedBonus: 30 },
};

/** Куда попадает неприцельный выстрел (веса). */
export const HIT_LOCATION_WEIGHTS: Record<BodyPart, number> = {
  torso: 55, leftArm: 8, rightArm: 8, leftLeg: 10, rightLeg: 10, head: 7, eyes: 2,
};

export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

// ── Профиль атаки ───────────────────────────────────────────────────

export interface AttackProfile {
  name: string;
  /** weapon — оружие в руке, thrown — метательное (тратится), natural — когти/зубы/встроенный ствол, unarmed — кулаки. */
  kind: 'weapon' | 'thrown' | 'natural' | 'unarmed';
  itemUid?: string;
  weapon?: WeaponDef;
  skill: SkillId;
  damage: { min: number; max: number };
  damageType: DamageType;
  apCost: number;
  range: number;
  accuracy: number;
  /** Ближний бой: дальность 1, только соседняя клетка; к урону — бонус Силы (кроме естественных атак). */
  melee: boolean;
  usesAmmo: boolean;
  loaded: number;
  magazine: number;
  burst?: { shots: number; apCost: number };
  /** Бонус урона от Силы (spec 6.5). */
  damageBonus: number;
  /** Бесшумность, площадь, отброс, пробитие и т. п. — у оружия или естественной атаки. */
  traits: AttackTraits;
  /** Износ оружия: множитель урона и шанс осечки. Нет — исправно. */
  wear?: { damage: number; misfire: number };
}

/** Сколько пуль уйдёт очередью: у оружия — не больше, чем в магазине. */
export function burstShots(p: AttackProfile): number {
  if (!p.burst) return 1;
  return p.usesAmmo ? Math.min(p.burst.shots, p.loaded) : p.burst.shots;
}

/** Бонус урона ближнего боя от Силы: +1 за каждое очко выше 5. */
export function meleeDamageBonus(str: number): number {
  return Math.max(0, str - 5);
}

function weaponProfile(c: Combatant, def: WeaponDef, uid: string, thrown: boolean, apExtra: number): AttackProfile {
  const stack = findStack(c.inventory, uid);
  const melee = def.skill === 'melee';
  const p: AttackProfile = {
    name: def.name,
    kind: thrown ? 'thrown' : 'weapon',
    itemUid: uid,
    weapon: def,
    skill: def.skill,
    damage: def.damage,
    damageType: def.damageType,
    apCost: def.apCost + apExtra,
    range: def.range,
    accuracy: def.accuracy,
    melee,
    usesAmmo: !thrown && def.magazine > 0,
    loaded: stack?.loaded ?? 0,
    magazine: def.magazine,
    damageBonus: melee ? meleeDamageBonus(effectiveAttributes(c.character).str) : 0,
    traits: def,
  };
  if (def.burst) p.burst = def.burst;
  const tier = stack ? wearTier(stack) : 'good';
  if (tier !== 'good') p.wear = { damage: WEAR_PENALTY[tier].damage, misfire: p.usesAmmo ? WEAR_PENALTY[tier].misfire : 0 };
  return p;
}

function naturalProfile(na: NaturalAttack): AttackProfile {
  const melee = na.range <= 1;
  const p: AttackProfile = {
    name: na.name, kind: 'natural', skill: melee ? 'melee' : 'lightGuns', damage: na.damage, damageType: na.damageType,
    apCost: na.apCost, range: na.range, accuracy: 0, melee, usesAmmo: false, loaded: 0, magazine: 0, damageBonus: 0, traits: na,
  };
  if (na.shots && na.shots > 1) p.burst = { shots: na.shots, apCost: na.apCost };
  return p;
}

/** Вторая атака врага, если она есть и уже доступна в этой фазе. */
export function secondaryOf(c: Combatant): AttackProfile | null {
  const s = c.secondaryAttack;
  if (!s || (s.fromPhase !== undefined && (c.ab?.phase ?? -1) < s.fromPhase)) return null;
  return naturalProfile(s);
}

/**
 * Чем атакует участник: `itemUid` — конкретный метательный предмет (с пояса без доплаты, из рюкзака +2 ОД),
 * иначе активное оружие; без оружия — естественная атака или кулаки.
 */
export function attackOf(c: Combatant, itemUid?: string): AttackProfile | null {
  if (itemUid !== undefined) {
    const stack = findStack(c.inventory, itemUid);
    if (!stack) return null;
    const def = getItemDef(stack.defId);
    if (!isWeapon(def)) return null;
    const slot = slotOf(c.inventory, itemUid);
    const inHand = slot === c.inventory.activeWeapon;
    const onBelt = slot === 'belt1' || slot === 'belt2' || slot === 'belt3';
    if (def.skill === 'explosives') return weaponProfile(c, def, itemUid, true, inHand || onBelt ? 0 : AP_BACKPACK_EXTRA);
    if (!inHand) return null;
    return weaponProfile(c, def, itemUid, false, 0);
  }
  const w = activeWeapon(c.inventory);
  if (w) {
    const def = getItemDef(w.defId);
    if (isWeapon(def)) return weaponProfile(c, def, w.uid, def.skill === 'explosives', 0);
  }
  const na = c.naturalAttack;
  if (na) return naturalProfile(na);
  return {
    name: tr('combat.fists'), kind: 'unarmed', skill: 'melee', damage: { min: 1, max: 3 }, damageType: 'normal',
    apCost: AP_UNARMED, range: 1, accuracy: 0, melee: true, usesAmmo: false, loaded: 0, magazine: 0,
    damageBonus: meleeDamageBonus(effectiveAttributes(c.character).str), traits: {},
  };
}

// ── Состояния ───────────────────────────────────────────────────────

export function hasStatus(c: Combatant, id: StatusId): boolean {
  return c.statuses.some((s) => s.id === id);
}

/** Действует ли сейчас бонус внезапного хода (spec 6.1): раунд 0 боя, начатого из скрытности, ходит игрок. */
export function surpriseActive(state: CombatState, attacker: Combatant): boolean {
  return state.surprise && state.round === 0 && attacker.faction === 'player';
}

/** На сколько ослепление снижает Восприятие и обзор. */
function blindness(c: Combatant): number {
  let n = 0;
  for (const s of c.statuses) for (const m of s.modifiers ?? []) if (m.target === 'per') n -= m.add;
  return n;
}

/** Восприятие в бою: персонаж плюс ослепление. */
export function combatPer(c: Combatant): number {
  return effectiveAttributes(c.character).per - blindness(c);
}

/** Радиус зрения с учётом покалеченной головы, ослепления и бури (§5.10 weather: storm, −3). */
export function effectiveSight(c: Combatant): number {
  return Math.max(1, c.sight - (hasStatus(c, 'crippledHead') ? CRIPPLED_HEAD_SIGHT : 0) - blindness(c) - weatherSightPenalty(c));
}

// ── Попадание (spec 6.4) ────────────────────────────────────────────

export interface HitParams {
  /** Навык оружия, %. */
  skill: number;
  /** Точность оружия. */
  accuracy: number;
  /** Восприятие стрелка. */
  per: number;
  /** Дистанция в клетках (Чебышёв). */
  distance: number;
  /** Эффективная дальность оружия. */
  range: number;
  cover: 0 | 1 | 2;
  /** Часть тела (прицельный выстрел); по умолчанию торс — без штрафа. */
  part?: BodyPart;
  /** Уклонение цели: бонус от неиспользованных ОД и «пригнулся». */
  dodge?: number;
  /** Прочие ± от состояний, внезапности, очереди. */
  modifier?: number;
}

/**
 * шанс = навык + точность + 2·(Восп - 5) - 4·max(0, дист - дальность) - укрытие(20/40) - часть тела - уклонение ± прочее,
 * итог — clamp(5, 95), округление вниз.
 */
export function hitChance(p: HitParams): number {
  const raw =
    HIT_BASE +
    p.skill +
    p.accuracy +
    HIT_PER_PER * (p.per - 5) -
    4 * Math.max(0, p.distance - p.range) -
    COVER_PENALTY[p.cover] -
    PART_PENALTY[p.part ?? 'torso'] -
    (p.dodge ?? 0) +
    (p.modifier ?? 0);
  return clamp(Math.floor(raw), 5, 95);
}

/** Уклонение цели против данной атаки (с перками цели). */
export function targetDodge(target: Combatant, melee: boolean): number {
  let d = target.dodgeBonus + perkDodge(target.character);
  if (hasStatus(target, 'prone')) d += melee ? -PRONE_MELEE_BONUS : PRONE_RANGED_DODGE;
  return d;
}

/** Модификатор стрелка: покалеченная рука, внезапность, очередь. */
export function attackerModifier(state: CombatState, attacker: Combatant, burst: boolean): number {
  let m = 0;
  if (hasStatus(attacker, 'crippledArm')) m -= CRIPPLED_ARM_PENALTY;
  if (surpriseActive(state, attacker)) m += SURPRISE_HIT_BONUS;
  if (burst) m -= BURST_PENALTY;
  return m;
}

/**
 * Бонусы перков атакующего для атаки этим профилем (spec 5.4): попадание, крит, урон, ОД, множитель крита.
 * Условия перков (`when`) сравниваются с навыком оружия, ближним боем, прицелом, очередью и дистанцией.
 */
export function attackPerks(
  attacker: Combatant,
  profile: Pick<AttackProfile, 'skill' | 'melee' | 'damageType'>,
  opts: { aimed?: BodyPart; burst?: boolean; distance: number; machine?: boolean },
): PerkAttackBonus {
  return perkAttackBonus(attacker.character, {
    skill: profile.skill,
    melee: profile.melee,
    aimed: opts.aimed !== undefined,
    burst: opts.burst === true,
    distance: opts.distance,
    machine: opts.machine,
    damageType: profile.damageType,
  });
}

/** Стоимость атаки в ОД: база (очередь или одиночный + прицел) + перки, не меньше 1. */
export function attackApCost(profile: AttackProfile, aimed: boolean, burst: boolean, perkAp = 0): number {
  const base = burst && profile.burst ? profile.burst.apCost : profile.apCost + (aimed ? AP_AIMED_EXTRA : 0);
  return Math.max(1, base + perkAp);
}

/** Шанс крита: Восп + Лов/2 (spec 5.2) + бонус прицела по части тела + внезапность + перки, кламп 0..95. */
export function critChance(state: CombatState, attacker: Combatant, aimed?: BodyPart, perkCrit = 0): number {
  let c = derivedStats(attacker.character).critChance + perkCrit;
  if (aimed) c += CRIT_TABLE[aimed].aimedBonus;
  if (surpriseActive(state, attacker)) c += SURPRISE_CRIT_BONUS;
  return clamp(c, 0, 95);
}

// ── Броня и урон (spec 6.5) ─────────────────────────────────────────

export interface ArmorValues {
  threshold: number;
  resist: number;
}

/**
 * Порог и сопротивление цели для части тела и типа урона: броня тела + каска (голова, глаза) + природная,
 * перки и препараты. `pierce` — на сколько атака снижает порог.
 */
export function armorFor(target: Combatant, part: BodyPart, type: DamageType, pierce = 0): ArmorValues {
  let threshold = 0;
  let resist = 0;
  const slots: ('body' | 'head')[] = part === 'head' || part === 'eyes' ? ['body', 'head'] : ['body'];
  for (const slot of slots) {
    const uid = target.inventory.equipped[slot];
    const stack = uid === undefined ? undefined : findStack(target.inventory, uid);
    if (!stack) continue;
    const def = getItemDef(stack.defId);
    if (!isArmor(def)) continue;
    // Каска закрывает голову, нагрудник — всё тело; на голове считаем оба.
    const keep = WEAR_PENALTY[wearTier(stack)].armor;
    const r = def.resist[type] ?? 0;
    threshold += def.threshold * keep;
    resist += r > 0 ? r * keep : r;
  }
  if (target.naturalArmor) {
    threshold += target.naturalArmor.threshold;
    resist += target.naturalArmor.resist[type] ?? 0;
  }
  // Перки цели (дублёная шкура, лужёный желудок).
  threshold += perkThreshold(target.character) + effectThreshold(target.character);
  resist += perkResist(target.character, type) + effectResist(target.character, type);
  return { threshold: pierce > 0 ? Math.max(0, threshold - pierce) : threshold, resist: clamp(resist, -1, 0.9) };
}

/** итог = max(1, round(max(0, сырой - порог) × (1 - сопротивление))). */
export function applyArmor(raw: number, threshold: number, resist: number): number {
  return Math.max(1, Math.round(Math.max(0, raw - threshold) * (1 - resist)));
}

/** Урон с поправкой на износ оружия. */
export const wornDamage = (p: AttackProfile, dmg: number): number => (p.wear ? Math.max(1, Math.round(dmg * p.wear.damage)) : dmg);

export interface DamageInput {
  min: number;
  max: number;
  /** Бонус Силы ближнего боя. */
  bonus?: number;
  /** Множитель крита (1 — не крит). */
  critMult?: number;
  threshold?: number;
  resist?: number;
}

/** сырой = бросок(min..max) + бонус; крит ×множитель; затем броня (spec 6.5). */
export function rollDamage(rng: Rng, input: DamageInput): number {
  const raw = (rng.int(input.min, input.max) + (input.bonus ?? 0)) * (input.critMult ?? 1);
  return applyArmor(raw, input.threshold ?? 0, input.resist ?? 0);
}

/** Часть тела при неприцельном попадании. */
export function rollHitPart(rng: Rng): BodyPart {
  const total = BODY_PARTS.reduce((s, p) => s + HIT_LOCATION_WEIGHTS[p], 0);
  let r = rng.next() * total;
  for (const p of BODY_PARTS) {
    r -= HIT_LOCATION_WEIGHTS[p];
    if (r < 0) return p;
  }
  return 'torso';
}

/**
 * Эффекты крита по части тела (spec 5.5, 6.5):
 * торс — кровотечение; рука — покалечена; нога — покалечена, 50 % сбит с ног;
 * голова — оглушение, 30 % покалечена (сужение зрения); глаза — оглушение и покалеченная голова.
 */
export function critEffects(part: BodyPart, rng: Rng): StatusEffect[] {
  switch (part) {
    case 'torso':
      return [{ id: 'bleeding', turnsLeft: 3, tickDamage: 2 }];
    case 'leftArm':
    case 'rightArm':
      return [{ id: 'crippledArm' }];
    case 'leftLeg':
    case 'rightLeg':
      return rng.chance(0.5) ? [{ id: 'crippledLeg' }, { id: 'prone' }] : [{ id: 'crippledLeg' }];
    case 'head':
      return rng.chance(0.3) ? [{ id: 'stunned', turnsLeft: 1 }, { id: 'crippledHead' }] : [{ id: 'stunned', turnsLeft: 1 }];
    case 'eyes':
      return [{ id: 'stunned', turnsLeft: 1 }, { id: 'crippledHead' }];
  }
}

// ── Предпросмотр атаки ──────────────────────────────────────────────

export interface PreviewOpts {
  aimed?: BodyPart;
  burst?: boolean;
  /** Метательный предмет (граната, коктейль) вместо активного оружия. */
  itemUid?: string;
  /** Вторая атака врага (`secondaryAttack`). */
  alt?: boolean;
  /** Гипотетическая позиция атакующего (ИИ оценивает клетки). ОД при этом сравниваются с текущими. */
  from?: Point;
}

function zeroChances(): Record<BodyPart, number> {
  return Object.fromEntries(BODY_PARTS.map((p) => [p, 0])) as Record<BodyPart, number>;
}

export function previewAttack(
  state: CombatState,
  map: CombatMap,
  attackerId: CombatantId,
  targetId: CombatantId,
  opts: PreviewOpts = {},
): AttackPreview {
  const a = state.combatants[attackerId];
  const t = state.combatants[targetId];
  const empty: AttackPreview = {
    allowed: false, apCost: 0, hitChance: 0, aimedChances: zeroChances(), expectedDamage: { min: 0, max: 0 }, cover: 0, distance: 0,
  };
  if (!a || !t) return { ...empty, reason: tr('combat.err.noTarget') };
  const profile = opts.alt ? secondaryOf(a) : attackOf(a, opts.itemUid);
  if (!profile) return { ...empty, reason: tr('combat.err.cantAttackWith') };

  const from = opts.from ?? a.pos;
  const distance = chebyshev(from, t.pos);
  const lof = lineOfFire(map, from, t.pos);
  const cover = profile.melee ? 0 : lof.cover;
  const burst = opts.burst === true;
  const perks = attackPerks(a, profile, { aimed: opts.aimed, burst, distance, machine: isMechanical(t) });
  const apCost = attackApCost(profile, opts.aimed !== undefined, burst, perks.apCost);
  const shots = burst ? burstShots(profile) : 1;

  const params: HitParams = {
    skill: skillValue(a.character, profile.skill),
    accuracy: profile.accuracy,
    per: combatPer(a),
    distance,
    range: profile.range,
    cover,
    dodge: targetDodge(t, profile.melee),
    // Боевые возможности (§5.10): ауры, метка, завеса, буря, засада, уклонение цели.
    modifier: attackerModifier(state, a, burst) + perks.hit + abilityHitModifier(state, a, t, { distance, damageType: profile.damageType, from }),
  };
  const aimedChances = zeroChances();
  for (const p of BODY_PARTS) aimedChances[p] = hitChance({ ...params, part: p });
  const chance = hitChance({ ...params, part: opts.aimed ?? 'torso' });

  const part = opts.aimed ?? 'torso';
  const traits = profile.traits;
  // Облако порог брони не учитывает (как и тик зоны): урон — за ход.
  const armor = armorFor(t, part, profile.damageType, traits.cloud ? Infinity : traits.pierce);
  const bonus = traits.cloud ? 0 : profile.damageBonus + perks.damage;
  const mult = targetMult(traits, t);
  const dmin = wornDamage(profile, applyArmor((profile.damage.min + bonus) * mult, armor.threshold, armor.resist));
  const dmax = wornDamage(profile, applyArmor((profile.damage.max + bonus) * mult, armor.threshold, armor.resist));

  const result: AttackPreview = {
    allowed: true, apCost, hitChance: chance, aimedChances,
    expectedDamage: { min: dmin, max: dmax * Math.max(1, shots) }, cover, distance,
  };
  const deny = (reason: string): AttackPreview => ({ ...result, allowed: false, reason });

  if (!a.alive) return deny(tr('combat.err.attackerDead'));
  if (!t.alive) return deny(tr('combat.err.targetDead'));
  if (a.id === t.id) return deny(tr('combat.err.self'));
  if (sideOf(a.faction) === 'player' && sideOf(t.faction) === 'player') return deny(tr('combat.err.ally'));
  const hidden = untargetable(a, t);
  if (hidden) return deny(hidden);
  if (burst && !profile.burst) return deny(tr('combat.err.noBurst'));
  if (burst && opts.aimed) return deny(tr('combat.err.burstAim'));
  if (!affects(traits, t)) return deny(tr('combat.err.machineOnly'));
  if (((profile.melee || traits.placed) && distance > profile.range) || beyondArea(traits, distance)) return deny(tr('combat.err.outOfReach'));
  if (!lof.clear) return deny(tr('combat.err.noLof'));
  if (profile.usesAmmo && profile.loaded <= 0) return deny(tr('combat.err.noAmmo'));
  if (a.ap < apCost) return deny(tr('combat.err.noAp'));
  return result;
}

/**
 * Бросок гранаты в клетку (не в конкретную цель) или установка мины/заряда на неё. Шанс — что ляжет точно:
 * навык, дистанция, без укрытия и уклонения; при промахе граната падает рядом.
 */
export function previewThrow(state: CombatState, map: CombatMap, whoId: CombatantId, itemUid: string, cell: Point): Pick<AttackPreview, 'allowed' | 'reason' | 'apCost' | 'hitChance' | 'distance'> {
  const a = state.combatants[whoId];
  const profile = a ? attackOf(a, itemUid) : null;
  const no = (reason: string, apCost = 0, hitChance = 0, distance = 0) => ({ allowed: false, reason, apCost, hitChance, distance });
  if (!a || !profile || profile.kind !== 'thrown') return no(tr('combat.err.cantAttackWith'));
  const { traits } = profile;
  const distance = chebyshev(a.pos, cell);
  const perks = attackPerks(a, profile, { distance });
  const apCost = attackApCost(profile, false, false, perks.apCost);
  const chance = traits.placed
    ? 100
    : hitChance({ skill: skillValue(a.character, profile.skill), accuracy: profile.accuracy, per: combatPer(a), distance, range: profile.range, cover: 0, modifier: attackerModifier(state, a, false) + perks.hit });
  const deny = (key: Parameters<typeof tr>[0]) => no(tr(key), apCost, chance, distance);
  if (!map.isWalkable(cell.x, cell.y)) return deny('combat.err.blocked');
  if (!traits.placed && !traits.cloud && !traits.area) return deny('combat.err.needTarget');
  if (traits.placed && distance > 1) return deny('combat.err.outOfReach');
  // Дальше полутора дальностей не добросить.
  if (!traits.placed && distance > Math.floor(profile.range * 1.5)) return deny('combat.err.outOfReach');
  if (!lineOfFire(map, a.pos, cell).clear) return deny('combat.err.noLof');
  if (a.ap < apCost) return deny('combat.err.noAp');
  return { allowed: true, apCost, hitChance: chance, distance };
}

// ── Движение (spec 6.3) ─────────────────────────────────────────────

/** Шаги пути без стартовой клетки (если путь начинается с позиции участника, она пропускается). */
export function pathSteps(c: Combatant, path: readonly Point[]): Point[] {
  const first = path[0];
  if (first && first.x === c.pos.x && first.y === c.pos.y) return path.slice(1);
  return path.slice();
}

/** ОД за шаг: 1, покалеченная нога — 2. */
export function stepCost(c: Combatant): number {
  return AP_STEP * (hasStatus(c, 'crippledLeg') ? 2 : 1);
}

/**
 * Стоимость пути в ОД: шаг 1 (нога покалечена — ×2), лёжа — +1, чтобы встать.
 * Infinity — двигаться нельзя (неподвижный враг, сильный перегруз). Пустой путь — 0.
 */
export function moveCost(state: CombatState, who: CombatantId, path: readonly Point[]): number {
  const c = state.combatants[who];
  if (!c) return Infinity;
  const steps = pathSteps(c, path).length;
  if (steps === 0) return 0;
  if (!canMove(c)) return Infinity;
  // Рывок (§5.10 dash): первые шаги хода бесплатны.
  const paid = Math.max(0, steps - freeSteps(c));
  return paid * stepCost(c) + (hasStatus(c, 'prone') ? AP_CROUCH : 0);
}

export function canMove(c: Combatant): boolean {
  if (isImmobile(c)) return false;
  if (c.faction === 'player' && overloadState(c.character, c.inventory) === 'immobile') return false;
  return true;
}

/** Самый длинный префикс пути (без стартовой клетки), на который хватает текущих ОД. */
export function affordablePath(state: CombatState, who: CombatantId, path: readonly Point[]): Point[] {
  const c = state.combatants[who];
  if (!c || !canMove(c)) return [];
  const steps = pathSteps(c, path);
  const budget = c.ap - (hasStatus(c, 'prone') ? AP_CROUCH : 0);
  const n = Math.max(0, Math.min(steps.length, Math.floor(budget / stepCost(c)) + freeSteps(c)));
  return steps.slice(0, n);
}

/** Можно ли перезарядить активное оружие: есть магазин, он не полон и патроны в рюкзаке. */
export function canReload(c: Combatant): string | null {
  const why = reloadBlocker(c.inventory, activeWeapon(c.inventory));
  return why ? tr(why) : null;
}
