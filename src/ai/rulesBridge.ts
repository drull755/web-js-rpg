/**
 * Мост ИИ к правилам боя (src/rules/combat/rules.ts, src/rules/los.ts). ИИ считает шанс, урон, криты,
 * стоимость шагов и линию огня теми же функциями, что движок и UI (spec 6.6: никаких скрытых бонусов),
 * но для гипотетических позиций: стрелок «примеряет» клетку P, а угроза оценивается по себе на клетке P.
 * previewAttack движка умеет только гипотетического стрелка (`from`), поэтому здесь он собран из тех же
 * примитивов: hitChance(HitParams), attackerModifier, armorFor, applyArmor, critChance.
 */
import { countItem, equippedItem, findStack, slotOf } from '../model/inventory';
import { effectiveAttributes, skillValue } from '../model/character';
import { findItemDef, isConsumable, isWeapon } from '../model/content';
import type { EquipSlot, ItemStack, WeaponDef } from '../model/types';
import type { Point } from '../worldgen/types';
import type { BodyPart, CombatMap, CombatState, Combatant, StatusId } from '../rules/combat/types';
import { chebyshev, lineOfFire as engineLineOfFire } from '../rules/los';
import { abilityHitModifier, freeSteps } from '../rules/combat/abilities';
import { affects, beyondArea, targetMult } from '../rules/combat/area';
import {
  AP_AIMED_EXTRA, AP_BACKPACK_EXTRA, AP_CROUCH, AP_RELOAD, AP_SWITCH, CRIT_TABLE, PRONE_MELEE_BONUS, PRONE_RANGED_DODGE,
  type AttackProfile, type HitParams,
  applyArmor, armorFor, attackOf, attackerModifier, canMove, combatPer, critChance, effectiveSight, hitChance as engineHitChance,
  meleeDamageBonus, secondaryOf, stepCost as engineStepCost,
} from '../rules/combat/rules';

export const RELOAD_AP = AP_RELOAD;
export const SWITCH_AP = AP_SWITCH;
export const CROUCH_AP = AP_CROUCH;
export const AIMED_EXTRA_AP = AP_AIMED_EXTRA;
/** Ценность побочных эффектов крита по частям (оглушение, увечье) — доля сверх урона. */
export const CRIT_EFFECT_VALUE: Partial<Record<BodyPart, number>> = { head: 0.3, eyes: 0.5, torso: 0.1 };

const BELT: readonly EquipSlot[] = ['belt1', 'belt2', 'belt3'];

// ── Геометрия и движение ───────────────────────────────────────────

export const cheb = chebyshev;

export function hasStatus(c: Combatant, id: StatusId): boolean {
  return c.statuses.some((s) => s.id === id);
}

/** ОД за шаг (покалеченная нога — 2). */
export function stepCost(c: Combatant): number {
  return engineStepCost(c);
}

/** Бесплатные шаги этого хода (рывок, §5.10 dash). */
export function freeStepsOf(c: Combatant): number {
  return freeSteps(c);
}

/** Встать перед движением, если лежит. */
export function standUpCost(c: Combatant): number {
  return hasStatus(c, 'prone') ? AP_CROUCH : 0;
}

/** Может ли двигаться (турель, сильный перегруз — нет). */
export function canWalk(c: Combatant): boolean {
  return canMove(c);
}

export function lineOfFire(map: CombatMap, from: Point, to: Point): { clear: boolean; cover: 0 | 1 | 2 } {
  return engineLineOfFire(map, from, to);
}

// ── Способы атаки ──────────────────────────────────────────────────

/** Способ атаки — профиль движка плюс запас патронов в рюкзаке. */
export interface AttackMode extends AttackProfile {
  reserve: number;
}

function withReserve(c: Combatant, p: AttackProfile): AttackMode {
  const ammo = p.weapon?.ammo;
  return { ...p, reserve: p.usesAmmo && ammo ? countItem(c.inventory, ammo) : 0 };
}

/** Профиль оружия не в руке (как weaponProfile движка) — чтобы оценить смену оружия. */
function holsteredProfile(c: Combatant, def: WeaponDef, stack: ItemStack): AttackProfile {
  const melee = def.skill === 'melee';
  const p: AttackProfile = {
    name: def.name, kind: 'weapon', itemUid: stack.uid, weapon: def, skill: def.skill, damage: def.damage,
    damageType: def.damageType, apCost: def.apCost, range: def.range, accuracy: def.accuracy, melee,
    usesAmmo: def.magazine > 0, loaded: stack.loaded ?? 0, magazine: def.magazine,
    damageBonus: melee ? meleeDamageBonus(effectiveAttributes(c.character).str) : 0, traits: def,
  };
  if (def.burst) p.burst = def.burst;
  return p;
}

/**
 * Атака из оружейного слота. Активный слот — attackOf движка (оружие, естественная атака или кулаки),
 * неактивный — оружие в нём или null.
 */
export function attackModeOf(c: Combatant, slot: 'weapon1' | 'weapon2' = c.inventory.activeWeapon): AttackMode | null {
  if (slot === c.inventory.activeWeapon) {
    const p = attackOf(c);
    return p ? withReserve(c, p) : null;
  }
  const stack = equippedItem(c.inventory, slot);
  const def = stack ? findItemDef(stack.defId) : undefined;
  if (!stack || !def || !isWeapon(def) || def.skill === 'explosives') return null;
  return withReserve(c, holsteredProfile(c, def, stack));
}

/** Вторая атака врага (`secondaryAttack`), если есть и доступна в этой фазе. */
export function secondaryModeOf(c: Combatant): AttackMode | null {
  const p = secondaryOf(c);
  return p ? withReserve(c, p) : null;
}

export function otherSlot(c: Combatant): 'weapon1' | 'weapon2' {
  return c.inventory.activeWeapon === 'weapon1' ? 'weapon2' : 'weapon1';
}

/** Нет патронов ни в магазине, ни в рюкзаке. */
export function isDry(m: AttackMode | null): boolean {
  return !m || (m.usesAmmo && m.loaded <= 0 && m.reserve <= 0);
}

// ── Шанс (spec 6.4) ────────────────────────────────────────────────

/** Уклонение цели против атаки (как targetDodge движка), с подменой бонуса неиспользованных ОД. */
export function dodgeOf(target: Combatant, melee: boolean, bonus = target.dodgeBonus): number {
  let d = bonus;
  if (hasStatus(target, 'prone')) d += melee ? -PRONE_MELEE_BONUS : PRONE_RANGED_DODGE;
  return d;
}

export interface HitOpts {
  /** Навык стрелка (кэш). */
  skill?: number;
  /** Бонус уклонения цели от ОД (для гипотетической цели — 0). */
  dodgeBonus?: number;
  burst?: boolean;
}

/**
 * Параметры броска с клетки `from` по цели на `targetPos` или null, если атака невозможна:
 * ближний бой не дотягивается, нет линии огня, цель дальше зрения стрелка (ИИ не палит вслепую).
 */
export function hitParams(
  state: CombatState,
  map: CombatMap,
  a: Combatant,
  m: AttackMode,
  from: Point,
  t: Combatant,
  targetPos: Point,
  opts: HitOpts = {},
): HitParams | null {
  const distance = chebyshev(from, targetPos);
  if (distance === 0) return null;
  if ((m.melee || m.traits.placed) && distance > m.range) return null;
  if (beyondArea(m.traits, distance) || !affects(m.traits, t)) return null;
  if (!m.melee && distance > Math.max(effectiveSight(a), m.range)) return null;
  const lof = engineLineOfFire(map, from, targetPos);
  if (!lof.clear) return null;
  return {
    skill: opts.skill ?? skillValue(a.character, m.skill),
    accuracy: m.accuracy,
    per: combatPer(a),
    distance,
    range: m.range,
    cover: m.melee ? 0 : lof.cover,
    dodge: dodgeOf(t, m.melee, opts.dodgeBonus ?? t.dodgeBonus),
    modifier: attackerModifier(state, a, opts.burst === true) + abilityHitModifier(state, a, t, { distance, damageType: m.damageType, from, targetPos }),
  };
}

/** Параметры удара вплотную (для оценки угрозы от бойца, который ещё должен подойти). */
export function meleeParams(state: CombatState, a: Combatant, m: AttackMode, t: Combatant, opts: HitOpts = {}): HitParams {
  return {
    skill: opts.skill ?? skillValue(a.character, m.skill),
    accuracy: m.accuracy,
    per: combatPer(a),
    distance: 1,
    range: m.range,
    cover: 0,
    dodge: dodgeOf(t, true, opts.dodgeBonus ?? t.dodgeBonus),
    modifier: attackerModifier(state, a, false) + abilityHitModifier(state, a, t, { distance: 1, damageType: m.damageType }),
  };
}

/** Шанс попадания 5..95 (формула движка). */
export function chanceOf(p: HitParams, part: BodyPart = 'torso'): number {
  return engineHitChance({ ...p, part });
}

/** Шанс попадания с текущих позиций; 0 — атака невозможна. */
export function hitChance(
  state: CombatState,
  map: CombatMap,
  a: Combatant,
  m: AttackMode,
  t: Combatant,
  part: BodyPart = 'torso',
  burst = false,
): number {
  const p = hitParams(state, map, a, m, a.pos, t, t.pos, { burst });
  return p ? chanceOf(p, part) : 0;
}

// ── Урон (spec 6.5) ────────────────────────────────────────────────

/**
 * Ожидаемый урон одного попадания с учётом брони и шанса крита. Неприцельное попадание считается
 * по торсу (55 % попаданий). `value` — урон плюс ценность эффектов крита, для сравнения вариантов.
 */
export function damageEstimate(
  state: CombatState,
  a: Combatant,
  m: AttackMode,
  t: Combatant,
  aimed?: BodyPart,
): { avg: number; max: number; value: number } {
  const part = aimed ?? 'torso';
  const armor = armorFor(t, part, m.damageType, m.traits.pierce);
  const crit = critChance(state, a, aimed, m.traits.critBonus) / 100;
  const by = targetMult(m.traits, t);
  const mult = CRIT_TABLE[part].mult * by;
  let sum = 0;
  let critSum = 0;
  const { min, max } = m.damage;
  for (let d = min; d <= max; d++) {
    sum += applyArmor((d + m.damageBonus) * by, armor.threshold, armor.resist);
    critSum += applyArmor((d + m.damageBonus) * mult, armor.threshold, armor.resist);
  }
  const n = Math.max(1, max - min + 1);
  const avg = ((1 - crit) * sum + crit * critSum) / n;
  const top = applyArmor((max + m.damageBonus) * mult, armor.threshold, armor.resist);
  return { avg, max: top, value: avg * (1 + crit * (CRIT_EFFECT_VALUE[part] ?? 0)) };
}

// ── Предметы ───────────────────────────────────────────────────────

export interface UsableItem {
  uid: string;
  defId: string;
  apCost: number;
  /** Лечение с учётом навыка Медицина (как doUseItem движка). */
  heal: number;
  /** Метательное (граната, коктейль) — профиль движка. */
  throwable?: AttackMode;
}

/** Лечащие расходники и метательное: сначала с пояса (дешевле), затем из рюкзака. */
export function usableItems(c: Combatant): UsableItem[] {
  const out: UsableItem[] = [];
  const seen = new Set<string>();
  const medBonus = skillValue(c.character, 'medicine') / 200;
  const add = (stack: ItemStack): void => {
    if (seen.has(stack.uid) || stack.count <= 0) return;
    const def = findItemDef(stack.defId);
    if (!def) return;
    const slot = slotOf(c.inventory, stack.uid);
    const belt = slot !== undefined && BELT.includes(slot);
    if (isConsumable(def)) {
      const base = def.effects.reduce((s, e) => s + Math.max(0, e.heal ?? 0), 0);
      if (base <= 0) return;
      seen.add(stack.uid);
      out.push({ uid: stack.uid, defId: def.id, apCost: def.apCost + (belt ? 0 : AP_BACKPACK_EXTRA), heal: Math.floor(base * (1 + medBonus)) });
    } else if (isWeapon(def) && def.skill === 'explosives') {
      if (slot === 'weapon1' || slot === 'weapon2') return;
      const p = attackOf(c, stack.uid);
      if (!p) return;
      seen.add(stack.uid);
      out.push({ uid: stack.uid, defId: def.id, apCost: p.apCost, heal: 0, throwable: withReserve(c, p) });
    }
  };
  for (const slot of BELT) {
    const uid = c.inventory.equipped[slot];
    const stack = uid === undefined ? undefined : findStack(c.inventory, uid);
    if (stack) add(stack);
  }
  for (const stack of c.inventory.items) add(stack);
  return out;
}
