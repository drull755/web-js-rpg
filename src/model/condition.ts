/**
 * Износ и ремонт оружия и брони (spec 7). До половины прочности штрафов нет, дальше слабеют урон и защита,
 * у огнестрела появляются осечки; при нуле вещь работает как сильно изношенная, но не ломается насовсем.
 * Изнашивается только снаряжение игрока. Чистые функции; `condition` бывает дробным (попадание — единица с четвертью).
 */
import { getItemDef, isArmor, isWeapon } from './content';
import { countItem, equippedItem, removeItem } from './inventory';
import { EQUIP_SLOTS, type ArmorDef, type Inventory, type ItemStack, type WeaponDef } from './types';

export type WearTier = 'good' | 'worn' | 'bad';

export const WORN_BELOW = 0.5;
export const BAD_BELOW = 0.25;
/** Износ оружия за один выстрел или удар: обычный ствол доходит до половины прочности примерно за 60. */
export const WEAPON_WEAR = 1;
/** Каждая следующая пуля очереди изнашивает слабее первой. */
const BURST_WEAR = 0.25;
/** Износ брони за одно попадание. */
export const ARMOR_WEAR = 1.25;

/** Износ оружия за атаку из `shots` пуль. */
export const shotWear = (shots: number): number => WEAPON_WEAR + BURST_WEAR * Math.max(0, shots - 1);

/** Урон оружия, шанс осечки и доля защиты брони по степени износа. */
export const WEAR_PENALTY: Record<WearTier, { damage: number; misfire: number; armor: number }> = {
  good: { damage: 1, misfire: 0, armor: 1 },
  worn: { damage: 0.9, misfire: 0.03, armor: 0.85 },
  bad: { damage: 0.75, misfire: 0.08, armor: 0.65 },
};

/** Вещь изнашивается: оружие (кроме гранат и прочего одноразового) или броня. Иначе null. */
export function wearable(stack: Pick<ItemStack, 'defId'>): WeaponDef | ArmorDef | null {
  const def = getItemDef(stack.defId);
  if (isArmor(def)) return def.maxCondition > 1 ? def : null;
  return isWeapon(def) && def.skill !== 'explosives' && def.maxCondition > 1 ? def : null;
}

/** Доля прочности 0..1; у того, что не изнашивается, — 1. */
export function conditionRatio(stack: Pick<ItemStack, 'defId' | 'condition'>): number {
  const def = wearable(stack);
  if (!def || stack.condition === undefined) return 1;
  return Math.max(0, Math.min(1, stack.condition / def.maxCondition));
}

export function wearTier(stack: Pick<ItemStack, 'defId' | 'condition'>): WearTier {
  const r = conditionRatio(stack);
  return r >= WORN_BELOW ? 'good' : r >= BAD_BELOW ? 'worn' : 'bad';
}

/** Надетое оружие и броня, у которых прочность упала ниже половины. */
export const wornGear = (inv: Inventory): ItemStack[] =>
  EQUIP_SLOTS.flatMap((slot) => {
    const st = equippedItem(inv, slot);
    return st && wearTier(st) !== 'good' ? [st] : [];
  });

/** Износить вещь на `amount`. Возвращает новую степень, если она стала хуже, иначе null. */
export function wearDown(stack: ItemStack, amount: number): WearTier | null {
  const def = wearable(stack);
  if (!def || amount <= 0) return null;
  const before = wearTier(stack);
  stack.condition = Math.max(0, (stack.condition ?? def.maxCondition) - amount);
  const after = wearTier(stack);
  return after === before ? null : after;
}

// ── Ремонт своими руками ────────────────────────────────────────────

/**
 * Сырьё: железо (холодное оружие, латы, каски) — металлолом; огнестрел и самоделки — шестерёнки;
 * ткань, кожа, резина и маски — изолента; энергетическое и силовое — провода.
 */
export const REPAIR_MATERIALS = ['scrap_metal', 'gears', 'duct_tape', 'wires'] as const;
export type RepairMaterial = (typeof REPAIR_MATERIALS)[number];

/** Чем чинят вещь: `repairWith` из описания, иначе по виду. */
export function repairMaterial(def: WeaponDef | ArmorDef): RepairMaterial {
  if (def.repairWith) return def.repairWith as RepairMaterial;
  if (def.kind === 'armor') return 'scrap_metal';
  if (def.damageType === 'electric' || def.ammo === 'ammo_cell' || def.ammo === 'ammo_heavy_cell') return 'wires';
  return def.skill === 'melee' ? 'scrap_metal' : 'gears';
}

/** Сколько ценности вещи возвращает одна штука сырья. */
const VALUE_PER_UNIT = 60;
export const REPAIR_MINUTES = 10;

/** До какой доли прочности можно починить самому: навык 0 — 40 %, 100 — 100 %. */
export const repairCap = (skill: number): number => Math.min(1, 0.4 + 0.006 * Math.max(0, skill));

export type RepairBlocker = 'inv.repair.full' | 'inv.repair.skill' | 'inv.repair.noMaterial';

export interface RepairPlan {
  blocked: RepairBlocker | null;
  material: RepairMaterial;
  /** Сколько сырья уйдёт. */
  units: number;
  /** Прочность после ремонта. */
  to: number;
}

/** План ремонта на имеющемся сырье; null — вещь не чинится в принципе. */
export function repairPlan(inv: Inventory, stack: ItemStack, skill: number): RepairPlan | null {
  const def = wearable(stack);
  if (!def) return null;
  const now = stack.condition ?? def.maxCondition;
  const material = repairMaterial(def);
  const no = (blocked: RepairBlocker): RepairPlan => ({ blocked, material, units: 0, to: now });
  if (now >= def.maxCondition) return no('inv.repair.full');
  const cap = Math.floor(def.maxCondition * repairCap(skill));
  if (now >= cap) return no('inv.repair.skill');
  const have = countItem(inv, material);
  if (have <= 0) return no('inv.repair.noMaterial');
  const per = (def.maxCondition * VALUE_PER_UNIT) / Math.max(VALUE_PER_UNIT, def.value);
  const units = Math.min(have, Math.ceil((cap - now) / per));
  return { blocked: null, material, units, to: Math.min(cap, now + units * per) };
}

/** Починить: тратит сырьё. Возвращает выполненный план или null, если нельзя. */
export function repairItem(inv: Inventory, stack: ItemStack, skill: number): RepairPlan | null {
  const plan = repairPlan(inv, stack, skill);
  if (!plan || plan.blocked) return null;
  let left = plan.units;
  for (const s of inv.items.filter((i) => i.defId === plan.material)) {
    const n = Math.min(left, s.count);
    if (n > 0) removeItem(inv, s.uid, n);
    left -= n;
  }
  stack.condition = plan.to;
  return plan;
}

// ── Ремонт у мастера ────────────────────────────────────────────────

/** Доля цены вещи за полный ремонт. Выше, чем прибавка к цене продажи: чинить на продажу невыгодно. */
export const MASTER_RATE = 0.55;

/** Цена ремонта до 100 %; 0 — чинить нечего. */
export function masterPrice(stack: ItemStack): number {
  const def = wearable(stack);
  const missing = 1 - conditionRatio(stack);
  return def && missing > 0 ? Math.max(1, Math.round(def.value * missing * MASTER_RATE)) : 0;
}

/** Что мастер может починить: сперва надетое, потом самое изношенное. */
export function masterList(inv: Inventory): ItemStack[] {
  const worn = new Set(Object.values(inv.equipped));
  return inv.items
    .filter((s) => masterPrice(s) > 0)
    .sort((a, b) => Number(worn.has(b.uid)) - Number(worn.has(a.uid)) || conditionRatio(a) - conditionRatio(b));
}

/** Заплатить мастеру за выбранные вещи. Возвращает сумму или null, если не хватает денег или нечего чинить. */
export function repairByMaster(inv: Inventory, uids: ReadonlySet<string>): number | null {
  const list = masterList(inv).filter((s) => uids.has(s.uid));
  const total = list.reduce((sum, s) => sum + masterPrice(s), 0);
  if (!list.length || inv.money < total) return null;
  inv.money -= total;
  for (const s of list) s.condition = wearable(s)!.maxCondition;
  return total;
}
