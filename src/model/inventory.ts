/**
 * Инвентарь (spec 7): вес вместо клеток, стопки, слоты экипировки, расходники, обмен с контейнерами.
 * Все функции мутируют переданные объекты (инвентарь, персонажа, контейнер) и не знают о UI.
 */
import { derivedStats, effectiveAttributes } from './character';
import { getItemDef, isArmor, isConsumable, isWeapon } from './content';
import { applyConsumableEffects } from './effects';
import { perkHealMult } from './perks';
import { hasKey, t as tr, tk } from '../core/i18n';
import { EQUIP_SLOTS, type Character, type ContainerState, type EquipSlot, type Inventory, type ItemStack } from './types';

// ── uid ────────────────────────────────────────────────────────────

let uidCounter = 0;

/** Уникальный id экземпляра предмета. Детерминирован (счётчик), без Math.random. */
export function makeUid(): string {
  uidCounter += 1;
  return `i${uidCounter.toString(36)}`;
}

/**
 * Сдвигает счётчик uid так, чтобы новые не совпали с уже существующими (после загрузки сохранения)
 * или сбрасывает его (тесты): `syncUidCounter([])` → 0.
 */
export function syncUidCounter(existing: Iterable<string>): void {
  let max = 0;
  for (const uid of existing) {
    const m = /^i([0-9a-z]+)$/.exec(uid);
    if (m?.[1]) max = Math.max(max, parseInt(m[1], 36));
  }
  uidCounter = max;
}

// ── Базовые операции ───────────────────────────────────────────────

export function emptyInventory(): Inventory {
  return { items: [], equipped: {}, activeWeapon: 'weapon1', money: 0 };
}

export function findStack(inv: Inventory, uid: string): ItemStack | undefined {
  return inv.items.find((s) => s.uid === uid);
}

/** Вес стопки, кг. */
export function stackWeight(s: ItemStack): number {
  return getItemDef(s.defId).weight * s.count;
}

/** Суммарный вес предметов, кг (жетоны не весят). */
export function totalWeight(inv: Inventory): number {
  return Math.round(inv.items.reduce((w, s) => w + stackWeight(s), 0) * 100) / 100;
}

export function isOverloaded(c: Character, inv: Inventory): boolean {
  return totalWeight(inv) > derivedStats(c).carryWeight;
}

/** Порог сильного перегруза: дальше нельзя двигаться (spec 7). */
export const HEAVY_OVERLOAD_FACTOR = 1.5;

/** none — норма; over — -2 ОД и без бега; immobile — нельзя двигаться. */
export function overloadState(c: Character, inv: Inventory): 'none' | 'over' | 'immobile' {
  const w = totalWeight(inv);
  const cap = derivedStats(c).carryWeight;
  if (w > cap * HEAVY_OVERLOAD_FACTOR) return 'immobile';
  return w > cap ? 'over' : 'none';
}

export interface NewStackOpts {
  condition?: number;
  loaded?: number;
}

/** Создаёт стопки нового предмета: одну для stackable, по одной на штуку для остальных. */
export function createStacks(defId: string, count = 1, opts: NewStackOpts = {}): ItemStack[] {
  const def = getItemDef(defId);
  if (count <= 0) return [];
  const withState = (s: ItemStack): ItemStack => {
    if (def.kind === 'weapon' || def.kind === 'armor') s.condition = opts.condition ?? def.maxCondition;
    if (def.kind === 'weapon' && def.magazine > 0) s.loaded = Math.min(def.magazine, opts.loaded ?? 0);
    return s;
  };
  if (def.stackable) return [withState({ uid: makeUid(), defId, count })];
  return Array.from({ length: count }, () => withState({ uid: makeUid(), defId, count: 1 }));
}

/** Кладёт стопку в список, сливая со стопкой того же предмета, если он складывается. Возвращает итоговую стопку. */
function putStack(list: ItemStack[], stack: ItemStack): ItemStack {
  if (getItemDef(stack.defId).stackable) {
    const same = list.find((s) => s.defId === stack.defId);
    if (same) {
      same.count += stack.count;
      return same;
    }
  }
  list.push(stack);
  return stack;
}

/**
 * Добавляет предмет. Для stackable — пополняет существующую стопку или создаёт новую,
 * для остальных — новые экземпляры с uid. Возвращает стопку, куда попал предмет (первую, если их несколько).
 */
export function addItem(inv: Inventory, defId: string, count = 1, opts: NewStackOpts = {}): ItemStack {
  const created = createStacks(defId, count, opts);
  const first = created[0];
  if (!first) throw new Error(`addItem: count должен быть > 0 (${defId})`);
  const result = putStack(inv.items, first);
  for (const s of created.slice(1)) putStack(inv.items, s);
  return result;
}

/** Сколько штук предмета (по defId) в инвентаре. */
export function countItem(inv: Inventory, defId: string): number {
  return inv.items.reduce((n, s) => (s.defId === defId ? n + s.count : n), 0);
}

/** Снимает предмет из всех слотов, где он надет. */
function clearSlots(inv: Inventory, uid: string): void {
  for (const slot of EQUIP_SLOTS) if (inv.equipped[slot] === uid) delete inv.equipped[slot];
}

/**
 * Убирает count штук (по умолчанию всю стопку). Возвращает убранную часть отдельной стопкой
 * (при частичном снятии — с новым uid) или null, если такого uid нет.
 */
export function removeItem(inv: Inventory, uid: string, count?: number): ItemStack | null {
  const idx = inv.items.findIndex((s) => s.uid === uid);
  const stack = inv.items[idx];
  if (!stack) return null;
  const n = Math.min(stack.count, count ?? stack.count);
  if (n <= 0) return null;
  if (n === stack.count) {
    inv.items.splice(idx, 1);
    clearSlots(inv, uid);
    return stack;
  }
  stack.count -= n;
  return { ...stack, uid: makeUid(), count: n };
}

// ── Экипировка ─────────────────────────────────────────────────────

const WEAPON_SLOTS = ['weapon1', 'weapon2'] as const;
const BELT_SLOTS: readonly EquipSlot[] = ['belt1', 'belt2', 'belt3'];

/** null — можно надеть, иначе причина для игрока. */
export function canEquip(c: Character, inv: Inventory, uid: string, slot: EquipSlot): string | null {
  const stack = findStack(inv, uid);
  if (!stack) return tr('inv.err.noItem');
  const def = getItemDef(stack.defId);
  const str = effectiveAttributes(c).str;

  if (slot === 'weapon1' || slot === 'weapon2') {
    if (!isWeapon(def)) return tr('inv.err.notWeapon');
    if (str < def.strRequired) return tr('inv.err.needStr', { n: def.strRequired });
    if (def.twoHanded) {
      const other = inv.equipped[slot === 'weapon1' ? 'weapon2' : 'weapon1'];
      const otherStack = other !== undefined && other !== uid ? findStack(inv, other) : undefined;
      const otherDef = otherStack ? getItemDef(otherStack.defId) : undefined;
      if (otherDef && isWeapon(otherDef) && otherDef.twoHanded) return tr('inv.err.twoTwoHanded');
    }
    return null;
  }
  if (slot === 'body' || slot === 'head') {
    if (!isArmor(def)) return tr('inv.err.notArmor');
    if (def.slot !== slot) return tr(slot === 'head' ? 'inv.err.notHead' : 'inv.err.isHead');
    return null;
  }
  // Пояс: расходники и метательное.
  if (isConsumable(def) || (isWeapon(def) && def.skill === 'explosives')) return null;
  return tr('inv.err.beltOnly');
}

/** Надевает без проверок (сначала canEquip). Предмет перемещается из другого слота, если был там. */
export function equip(inv: Inventory, uid: string, slot: EquipSlot): void {
  if (!findStack(inv, uid)) throw new Error(`equip: нет предмета ${uid}`);
  clearSlots(inv, uid);
  inv.equipped[slot] = uid;
}

export function unequip(inv: Inventory, slot: EquipSlot): void {
  delete inv.equipped[slot];
}

export function equippedItem(inv: Inventory, slot: EquipSlot): ItemStack | undefined {
  const uid = inv.equipped[slot];
  return uid === undefined ? undefined : findStack(inv, uid);
}

/** В каком слоте надет предмет. */
export function slotOf(inv: Inventory, uid: string): EquipSlot | undefined {
  return EQUIP_SLOTS.find((s) => inv.equipped[s] === uid);
}

/** Предметы для показа: надетое сверху в порядке слотов, остальное — как лежит. */
export function equippedFirst(inv: Inventory, items: readonly ItemStack[]): ItemStack[] {
  const rank = (s: ItemStack): number => {
    const slot = slotOf(inv, s.uid);
    return slot ? EQUIP_SLOTS.indexOf(slot) : EQUIP_SLOTS.length;
  };
  return [...items].sort((a, b) => rank(a) - rank(b));
}

export function activeWeapon(inv: Inventory): ItemStack | undefined {
  return equippedItem(inv, inv.activeWeapon);
}

export type ReloadBlocker = 'combat.err.nothingToReload' | 'combat.err.magFull' | 'combat.err.noAmmo';

/** Почему оружие `w` нельзя дозарядить из инвентаря (ключ строки), или null. */
export function reloadBlocker(inv: Inventory, w: ItemStack | undefined): ReloadBlocker | null {
  if (!w) return 'combat.err.nothingToReload';
  const def = getItemDef(w.defId);
  if (!isWeapon(def) || def.magazine <= 0 || !def.ammo) return 'combat.err.nothingToReload';
  if ((w.loaded ?? 0) >= def.magazine) return 'combat.err.magFull';
  const ammo = def.ammo;
  if (!inv.items.some((s) => s.defId === ammo && s.count > 0)) return 'combat.err.noAmmo';
  return null;
}

/** Дозарядить магазин оружия `w` патронами из инвентаря. Возвращает число заряженных патронов. */
export function loadMagazine(inv: Inventory, w: ItemStack): number {
  const def = getItemDef(w.defId);
  if (!isWeapon(def) || !def.ammo) return 0;
  let need = def.magazine - (w.loaded ?? 0);
  let moved = 0;
  for (const s of inv.items.filter((it) => it.defId === def.ammo)) {
    if (need <= 0) break;
    const n = Math.min(need, s.count);
    removeItem(inv, s.uid, n);
    need -= n;
    moved += n;
    w.loaded = (w.loaded ?? 0) + n;
  }
  return moved;
}

/** Перезарядка вне боя (без ОД): строка для лога. */
export function reloadOutOfCombat(inv: Inventory, w: ItemStack | undefined = activeWeapon(inv)): string {
  const why = reloadBlocker(inv, w);
  if (why || !w) return tr(why ?? 'combat.err.nothingToReload');
  loadMagazine(inv, w);
  const def = getItemDef(w.defId);
  return tr('inv.log.reload', { weapon: def.name, n: w.loaded ?? 0, max: isWeapon(def) ? def.magazine : 0 });
}

export function switchWeapon(inv: Inventory): void {
  inv.activeWeapon = inv.activeWeapon === 'weapon1' ? 'weapon2' : 'weapon1';
}

/** Первый свободный слот, подходящий предмету (для «надеть» одним тапом), или undefined. */
export function suggestSlot(c: Character, inv: Inventory, uid: string): EquipSlot | undefined {
  const stack = findStack(inv, uid);
  if (!stack) return undefined;
  const def = getItemDef(stack.defId);
  const candidates: readonly EquipSlot[] = isArmor(def) ? [def.slot] : isConsumable(def) ? BELT_SLOTS : isWeapon(def) ? WEAPON_SLOTS : [];
  const ok = candidates.filter((s) => canEquip(c, inv, uid, s) === null);
  return ok.find((s) => inv.equipped[s] === undefined) ?? ok[0];
}

// ── Расходники ─────────────────────────────────────────────────────

/** Использует одну штуку расходника. Возвращает строки для лога. */
export function useConsumable(c: Character, inv: Inventory, uid: string, roll: () => number = Math.random): string[] {
  const stack = findStack(inv, uid);
  if (!stack) return [tr('inv.err.gone')];
  const def = getItemDef(stack.defId);
  if (!isConsumable(def)) return [tr('inv.err.cantUse', { item: def.name })];
  if (def.oncePerCombat) return [tr('inv.err.combatOnly', { item: def.name })];
  const log: string[] = [tr('inv.log.use', { item: def.name })];
  const maxHp = derivedStats(c).maxHp;
  for (const eff of def.effects) {
    if (eff.heal !== undefined && eff.heal !== 0) {
      const before = c.hp;
      const heal = eff.heal > 0 ? Math.floor(eff.heal * perkHealMult(c)) : eff.heal;
      c.hp = Math.max(0, Math.min(maxHp, c.hp + heal));
      const d = c.hp - before;
      log.push(tr('inv.log.health', { d: d >= 0 ? `+${d}` : String(d), hp: c.hp, max: maxHp }));
    }
    if (eff.modifiers && eff.modifiers.length > 0) {
      const parts = eff.modifiers.map((m) => `${modifierName(m.target)} ${m.add >= 0 ? '+' : ''}${m.add}`).join(', ');
      log.push(eff.durationTurns ? tr('inv.log.effectFor', { n: eff.durationTurns, list: parts }) : tr('inv.log.effect', { list: parts }));
    }
  }
  log.push(...applyConsumableEffects(c, def, roll));
  removeItem(inv, uid, 1);
  return log;
}

// ── Обмен с контейнерами ───────────────────────────────────────────

/** null — можно выбросить/положить в контейнер, иначе причина. */
export function canDrop(inv: Inventory, uid: string): string | null {
  const stack = findStack(inv, uid);
  if (!stack) return tr('inv.err.noItem');
  if (getItemDef(stack.defId).kind === 'quest') return tr('inv.err.questDrop');
  return null;
}

/** Переносит count штук (по умолчанию всё) из списка предметов (контейнера) в инвентарь. */
export function transfer(from: ItemStack[], to: Inventory, uid: string, count?: number): boolean {
  const idx = from.findIndex((s) => s.uid === uid);
  const stack = from[idx];
  if (!stack) return false;
  const n = Math.min(stack.count, count ?? stack.count);
  if (n <= 0) return false;
  if (n === stack.count) {
    from.splice(idx, 1);
    putStack(to.items, stack);
  } else {
    stack.count -= n;
    putStack(to.items, { ...stack, uid: makeUid(), count: n });
  }
  return true;
}

/** Забрать всё из контейнера (предметы и жетоны). */
export function takeAll(container: ContainerState, to: Inventory): void {
  const items = container.items ?? [];
  while (items.length > 0) transfer(items, to, (items[0] as ItemStack).uid);
  to.money += container.money ?? 0;
  container.money = 0;
}

/** Забрать жетоны из контейнера. */
export function takeMoney(container: ContainerState, to: Inventory): number {
  const m = container.money ?? 0;
  to.money += m;
  container.money = 0;
  return m;
}

/** Кладёт count штук из инвентаря в контейнер (снимает с экипировки). Квестовые — нельзя. */
export function dropToContainer(inv: Inventory, container: ContainerState, uid: string, count?: number): boolean {
  if (canDrop(inv, uid) !== null) return false;
  const part = removeItem(inv, uid, count);
  if (!part) return false;
  container.items ??= [];
  putStack(container.items, part);
  return true;
}

/** Короткое имя цели модификатора для лога: атрибут, навык или производная характеристика. */
export function modifierName(target: string): string {
  for (const key of [`attr.short.${target}`, `skill.${target}`, `derived.short.${target}`]) if (hasKey(key)) return tk(key);
  return target;
}
