/**
 * Лут (spec 7): бросок по таблицам с весами, вложенными таблицами `table:<id>` и minDanger.
 * Опасность локации (0..10) открывает записи с minDanger и поднимает вес редких предметов.
 */
import { hashSeed, Rng } from '../core/rng';
import { getItemDef, getLootTable, TABLE_REF } from './content';
import { createStacks } from './inventory';
import type { ContainerState, ItemStack, LootEntry, Rarity } from './types';

const MAX_DEPTH = 8;

/** Во сколько раз реже обычного выпадают оружие и броня в находках (не у торговцев и не с боссов). */
export const GEAR_SCARCITY = 0.4;
/** Больше стольких единиц оружия и брони в одной находке не бывает. */
export const GEAR_MAX = 1;
/** Прочность найденного снаряжения: от и до, доля. */
export const FOUND_CONDITION = { min: 0.25, max: 0.7 } as const;

export interface LootOptions {
  /** Без ограничений на оружие и броню: прилавки торговцев, трупы боссов. */
  plentiful?: boolean;
}

/** Оружие и броня, которыми пользуются долго (не гранаты). */
export const isGear = (defId: string): boolean => {
  const def = getItemDef(defId);
  return def.kind === 'armor' || (def.kind === 'weapon' && def.skill !== 'explosives');
};

/** Множитель веса записи по редкости предмета и опасности: чем опаснее, тем чаще редкое. */
export function rarityWeightFactor(rarity: Rarity, danger: number): number {
  const d = Math.max(0, Math.min(10, danger));
  switch (rarity) {
    case 'common': return 1;
    case 'uncommon': return 1 + 0.1 * d;
    case 'rare': return 1 + 0.25 * d;
    case 'unique': return 1 + 0.5 * d;
  }
}

/** Таблица из одного снаряжения (`weapons_any`, `armor_any`): ссылка на неё — тоже оружие или броня. */
const gearTable = (id: string): boolean => getLootTable(id).entries.every((e) => !e.item.startsWith(TABLE_REF) && isGear(e.item));

function entryWeight(e: LootEntry, danger: number, gear: number): number {
  if (e.item.startsWith(TABLE_REF)) return e.weight * (gearTable(e.item.slice(TABLE_REF.length)) ? gear : 1);
  return e.weight * rarityWeightFactor(getItemDef(e.item).rarity, danger) * (isGear(e.item) ? gear : 1);
}

function pickWeighted(entries: LootEntry[], rng: Rng, danger: number, gear: number): LootEntry | undefined {
  const weights = entries.map((e) => entryWeight(e, danger, gear));
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return undefined;
  let r = rng.next() * total;
  for (let i = 0; i < entries.length; i++) {
    r -= weights[i] as number;
    if (r < 0) return entries[i];
  }
  return entries[entries.length - 1];
}

function addStacks(out: ItemStack[], stacks: ItemStack[]): void {
  for (const s of stacks) {
    const same = getItemDef(s.defId).stackable ? out.find((o) => o.defId === s.defId) : undefined;
    if (same) same.count += s.count;
    else out.push(s);
  }
}

function roll(tableId: string, rng: Rng, danger: number, depth: number, out: ItemStack[], opts: LootOptions): number {
  if (depth > MAX_DEPTH) throw new Error(`rollLoot: слишком глубокая вложенность таблиц (${tableId})`);
  const t = getLootTable(tableId);
  if (t.chance !== undefined && !rng.chance(t.chance)) return 0;
  let money = t.money ? rng.int(t.money.min, t.money.max) : 0;
  const available = t.entries.filter((e) => (e.minDanger ?? 0) <= danger);
  if (available.length === 0) return money;
  const rolls = rng.int(t.rolls.min, t.rolls.max);
  for (let i = 0; i < rolls; i++) {
    const full = !opts.plentiful && out.filter((s) => isGear(s.defId)).length >= GEAR_MAX;
    const e = pickWeighted(available, rng, danger, opts.plentiful ? 1 : full ? 0 : GEAR_SCARCITY);
    if (!e) break;
    const count = e.count ? rng.int(e.count.min, e.count.max) : 1;
    if (e.item.startsWith(TABLE_REF)) {
      const sub = e.item.slice(TABLE_REF.length);
      for (let k = 0; k < count; k++) money += roll(sub, rng, danger, depth + 1, out, opts);
      continue;
    }
    const def = getItemDef(e.item);
    // Найденное оружие и броня потрёпаны.
    const stacks = createStacks(e.item, count).map((s) => {
      if ((def.kind === 'weapon' || def.kind === 'armor') && s.condition !== undefined)
        s.condition = Math.max(1, Math.round(def.maxCondition * (FOUND_CONDITION.min + (FOUND_CONDITION.max - FOUND_CONDITION.min) * rng.next())));
      return s;
    });
    addStacks(out, stacks);
  }
  return money;
}

/** Бросок по таблице. Детерминирован при одинаковом состоянии rng (кроме uid экземпляров). */
export function rollLoot(tableId: string, rng: Rng, danger = 0, opts: LootOptions = {}): { items: ItemStack[]; money: number } {
  const items: ItemStack[] = [];
  const money = roll(tableId, rng, danger, 0, items, opts);
  return { items, money };
}

/**
 * Заполняет контейнер при первом открытии: сид — `hashSeed(locationSeed, container.id)`, поэтому одна и та же
 * локация даёт тот же лут. Повторный вызов ничего не меняет.
 * `extraRolls` — дополнительные находки (перк «Барахольщик»): по первому предмету из отдельных бросков таблицы.
 */
export function openContainer(container: ContainerState, locationSeed: number | string, danger: number, extraRolls = 0): ContainerState {
  if (container.items !== undefined) return container;
  const { items, money } = rollLoot(container.lootTable, new Rng(hashSeed(locationSeed, container.id)), danger);
  for (let k = 0; k < extraRolls; k++) {
    const extra = rollLoot(container.lootTable, new Rng(hashSeed(locationSeed, container.id, 'extra', k)), danger).items[0];
    if (extra) addStacks(items, [extra]);
  }
  container.items = items;
  container.money = (container.money ?? 0) + money;
  return container;
}
