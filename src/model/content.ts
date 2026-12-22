/**
 * Загрузка и валидация контента (spec 5, 7): предметы, черты, лут-таблицы из `content/`.
 * JSON подключается через Vite (`import.meta.glob`, eager), поэтому работает и в сборке, и в Vitest.
 * Файл может содержать один объект или массив объектов. Ошибки контента бросаются при загрузке модуля
 * с именем файла и id — сломанный JSON не доживёт до игры.
 */
import {
  ATTRIBUTES,
  SKILLS,
  type ArmorDef,
  type ConsumableDef,
  type DamageType,
  type ItemDef,
  type LootTable,
  type Modifier,
  type TraitDef,
  type WeaponDef,
} from './types';
import { localize } from '../core/i18n';

const itemFiles = import.meta.glob('../../content/items/*.json', { eager: true, import: 'default' });
const traitFiles = import.meta.glob('../../content/traits/*.json', { eager: true, import: 'default' });
const lootFiles = import.meta.glob('../../content/loot/*.json', { eager: true, import: 'default' });

const ITEM_KINDS = ['weapon', 'armor', 'consumable', 'ammo', 'junk', 'quest', 'note'] as const;
const RARITIES = ['common', 'uncommon', 'rare', 'unique'] as const;
const DAMAGE_TYPES: readonly DamageType[] = ['normal', 'fire', 'explosive', 'electric', 'poison'];
const WEAPON_SKILLS = ['lightGuns', 'heavyGuns', 'improvised', 'melee', 'explosives'] as const;
const DERIVED_KEYS = ['maxHp', 'ap', 'carryWeight', 'initiative', 'critChance', 'skillPointsPerLevel'] as const;

/** Допустимые цели модификаторов: атрибуты, навыки, производные характеристики. */
export const MODIFIER_TARGETS: readonly string[] = [...ATTRIBUTES, ...SKILLS, ...DERIVED_KEYS];

/** Префикс ссылки на вложенную таблицу в LootEntry.item. */
export const TABLE_REF = 'table:';

type Raw = Record<string, unknown>;

function flatten(files: Record<string, unknown>): { file: string; obj: Raw }[] {
  const out: { file: string; obj: Raw }[] = [];
  for (const [path, data] of Object.entries(files)) {
    const file = path.replace(/^.*content\//, 'content/');
    const list = Array.isArray(data) ? data : [data];
    for (const obj of list) {
      if (typeof obj !== 'object' || obj === null) throw new Error(`${file}: ожидался объект, получено ${JSON.stringify(obj)}`);
      out.push({ file, obj: obj as Raw });
    }
  }
  return out;
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isRange = (v: unknown): v is { min: number; max: number } =>
  typeof v === 'object' && v !== null && isNum((v as Raw).min) && isNum((v as Raw).max) && (v as Raw).min as number <= ((v as Raw).max as number);

function checkModifiers(mods: unknown, where: string, errors: string[]): void {
  if (mods === undefined) return;
  if (!Array.isArray(mods)) return void errors.push(`${where}: modifiers должен быть массивом`);
  for (const m of mods as Raw[]) {
    if (!MODIFIER_TARGETS.includes(m.target as string)) errors.push(`${where}: неизвестная цель модификатора «${String(m.target)}»`);
    if (!isNum(m.add)) errors.push(`${where}: у модификатора нет числового add`);
  }
}

/** Ошибки особых свойств атаки (AttackTraits) у оружия или естественной атаки врага. */
export function attackTraitErrors(o: Record<string, unknown>): string[] {
  const e: string[] = [];
  const obj = (v: unknown): Raw => (typeof v === 'object' && v !== null ? (v as Raw) : {});
  const pos = (v: unknown): boolean => isNum(v) && v > 0;
  for (const k of ['critBonus', 'knockback', 'pierce', 'machineMult'] as const) if (o[k] !== undefined && !pos(o[k])) e.push(`${k} > 0`);
  for (const k of ['silent', 'machineOnly'] as const) if (o[k] !== undefined && typeof o[k] !== 'boolean') e.push(`${k} — true/false`);
  if (o.area !== undefined && (!['blast', 'cone', 'line'].includes(obj(o.area).shape as string) || !pos(obj(o.area).size))) e.push('area { shape: blast|cone|line, size }');
  if (o.chain !== undefined && (!isNum(o.chain) || o.chain < 2)) e.push('chain ≥ 2');
  if (o.machineStun !== undefined && o.machineStun !== 'all' && !pos(o.machineStun)) e.push("machineStun — число ОД или 'all'");
  if (o.blind !== undefined && (!pos(obj(o.blind).per) || !pos(obj(o.blind).turns))) e.push('blind { per, turns }');
  if (o.cloud !== undefined && (!pos(obj(o.cloud).radius) || !pos(obj(o.cloud).turns))) e.push('cloud { radius, turns }');
  if (o.placed !== undefined && o.placed !== 'mine' && o.placed !== 'charge') e.push('placed — mine или charge');
  return e;
}

const CURES: readonly string[] = ['bleeding', 'poisoned', 'limbs', 'slow'];
const EFFECT_KEYS: readonly string[] = ['heal', 'radiation', 'cure', 'restoreAp', 'durationTurns', 'modifiers', 'threshold', 'resist', 'radResist', 'slowImmune'];

function checkEffect(eff: Raw, where: string, e: string[]): void {
  checkModifiers(eff.modifiers, where, e);
  for (const k of Object.keys(eff)) if (!EFFECT_KEYS.includes(k)) e.push(`${where}: неизвестный эффект «${k}»`);
  if (eff.cure !== undefined && (!Array.isArray(eff.cure) || eff.cure.some((c) => !CURES.includes(c as string)))) e.push(`${where}: cure — ${CURES.join(', ')}`);
  for (const t of Object.keys((eff.resist ?? {}) as Raw)) if (!DAMAGE_TYPES.includes(t as DamageType)) e.push(`${where}: resist.${t}`);
  const timed = ['modifiers', 'threshold', 'resist', 'radResist', 'slowImmune'].some((k) => eff[k] !== undefined);
  if (timed && !(isNum(eff.durationTurns) && eff.durationTurns > 0)) e.push(`${where}: временному эффекту нужен durationTurns`);
}

/** Структурная проверка одного предмета. Возвращает список ошибок. */
function checkItem(o: Raw, where: string): string[] {
  const e: string[] = [];
  if (!isStr(o.id)) e.push(`${where}: нет id`);
  if (!ITEM_KINDS.includes(o.kind as never)) e.push(`${where}: неизвестный kind «${String(o.kind)}»`);
  if (!isStr(o.name)) e.push(`${where}: нет name`);
  if (typeof o.description !== 'string') e.push(`${where}: нет description`);
  if (!isNum(o.weight) || o.weight < 0) e.push(`${where}: weight должен быть числом ≥ 0`);
  if (!isNum(o.value) || o.value < 0) e.push(`${where}: value должен быть числом ≥ 0`);
  if (!RARITIES.includes(o.rarity as never)) e.push(`${where}: неизвестная rarity «${String(o.rarity)}»`);
  if (typeof o.stackable !== 'boolean') e.push(`${where}: нет stackable`);
  switch (o.kind) {
    case 'weapon':
      if (o.stackable && o.skill !== 'explosives') e.push(`${where}: оружие (кроме метательного) не складывается`);
      if (!WEAPON_SKILLS.includes(o.skill as never)) e.push(`${where}: неверный skill оружия «${String(o.skill)}»`);
      if (!isRange(o.damage)) e.push(`${where}: damage должен быть {min, max}`);
      if (!DAMAGE_TYPES.includes(o.damageType as DamageType)) e.push(`${where}: неверный damageType`);
      for (const k of ['apCost', 'range', 'accuracy', 'magazine', 'strRequired', 'maxCondition'] as const)
        if (!isNum(o[k])) e.push(`${where}: нет числового ${k}`);
      if (typeof o.twoHanded !== 'boolean') e.push(`${where}: нет twoHanded`);
      e.push(...attackTraitErrors(o).map((x) => `${where}: ${x}`));
      if (isNum(o.magazine) && o.magazine > 0 && !isStr(o.ammo)) e.push(`${where}: magazine > 0, но не указан ammo`);
      break;
    case 'armor':
      if (o.stackable) e.push(`${where}: броня не складывается`);
      if (o.slot !== 'body' && o.slot !== 'head') e.push(`${where}: slot брони должен быть body или head`);
      for (const k of ['threshold', 'stealthPenalty', 'maxCondition'] as const) if (!isNum(o[k])) e.push(`${where}: нет числового ${k}`);
      checkModifiers(o.modifiers, where, e);
      checkModifiers(o.swampModifiers, where, e);
      if (typeof o.resist !== 'object' || o.resist === null) e.push(`${where}: нет resist`);
      else
        for (const [t, v] of Object.entries(o.resist as Raw)) {
          if (!DAMAGE_TYPES.includes(t as DamageType)) e.push(`${where}: неизвестный тип урона в resist «${t}»`);
          if (!isNum(v) || v < 0 || v >= 1) e.push(`${where}: resist.${t} должен быть в [0, 1)`);
        }
      break;
    case 'consumable':
      if (!isNum(o.apCost)) e.push(`${where}: нет apCost`);
      if (!Array.isArray(o.effects) || o.effects.length === 0) e.push(`${where}: нет effects`);
      else for (const eff of o.effects as Raw[]) checkEffect(eff, where, e);
      if (o.addiction !== undefined && (!isNum(o.addiction) || o.addiction <= 0 || o.addiction > 1)) e.push(`${where}: addiction в (0, 1]`);
      break;
    case 'quest':
      if (o.weight !== 0) e.push(`${where}: квестовый предмет должен весить 0`);
      break;
    case 'note':
      if (!isStr(o.text)) e.push(`${where}: у записки нет text`);
      break;
  }
  return e;
}

function load(): {
  items: Map<string, ItemDef>;
  traits: Map<string, TraitDef>;
  loot: Map<string, LootTable>;
  errors: string[];
} {
  const errors: string[] = [];
  const items = new Map<string, ItemDef>();
  const traits = new Map<string, TraitDef>();
  const loot = new Map<string, LootTable>();

  for (const { file, obj } of flatten(itemFiles)) {
    const where = `${file}#${String(obj.id)}`;
    const e = checkItem(obj, where);
    if (items.has(obj.id as string)) e.push(`${where}: повторный id`);
    errors.push(...e);
    if (e.length === 0) items.set(obj.id as string, localize('items', obj.id as string, obj, ['name', 'description', 'text']) as unknown as ItemDef);
  }

  for (const { file, obj } of flatten(traitFiles)) {
    const where = `${file}#${String(obj.id)}`;
    if (!isStr(obj.id) || !isStr(obj.name) || typeof obj.description !== 'string') errors.push(`${where}: нужны id, name, description`);
    if (!Array.isArray(obj.modifiers)) errors.push(`${where}: нет modifiers`);
    checkModifiers(obj.modifiers, where, errors);
    if (traits.has(obj.id as string)) errors.push(`${where}: повторный id`);
    traits.set(obj.id as string, localize('traits', obj.id as string, obj, ['name', 'description']) as unknown as TraitDef);
  }

  for (const { file, obj } of flatten(lootFiles)) {
    const where = `${file}#${String(obj.id)}`;
    if (!isStr(obj.id)) errors.push(`${where}: нет id`);
    if (!isRange(obj.rolls)) errors.push(`${where}: rolls должен быть {min, max}`);
    if (obj.money !== undefined && !isRange(obj.money)) errors.push(`${where}: money должен быть {min, max}`);
    if (obj.chance !== undefined && (!isNum(obj.chance) || obj.chance < 0 || obj.chance > 1)) errors.push(`${where}: chance вне [0, 1]`);
    if (!Array.isArray(obj.entries) || obj.entries.length === 0) errors.push(`${where}: нет entries`);
    else
      for (const en of obj.entries as Raw[]) {
        if (!isStr(en.item)) errors.push(`${where}: запись без item`);
        if (!isNum(en.weight) || en.weight <= 0) errors.push(`${where}: у «${String(en.item)}» weight должен быть > 0`);
        if (en.count !== undefined && !isRange(en.count)) errors.push(`${where}: у «${String(en.item)}» count должен быть {min, max}`);
      }
    if (loot.has(obj.id as string)) errors.push(`${where}: повторный id`);
    loot.set(obj.id as string, obj as unknown as LootTable);
  }

  // Перекрёстные ссылки.
  for (const def of items.values()) {
    if (def.kind === 'weapon' && def.ammo !== undefined) {
      const ammo = items.get(def.ammo);
      if (!ammo) errors.push(`предмет ${def.id}: ammo «${def.ammo}» не существует`);
      else if (ammo.kind !== 'ammo') errors.push(`предмет ${def.id}: ammo «${def.ammo}» не патроны`);
    }
  }
  for (const t of loot.values()) {
    for (const en of t.entries ?? []) {
      if (en.item.startsWith(TABLE_REF)) {
        if (!loot.has(en.item.slice(TABLE_REF.length))) errors.push(`лут ${t.id}: нет таблицы «${en.item}»`);
      } else if (!items.has(en.item)) errors.push(`лут ${t.id}: нет предмета «${en.item}»`);
    }
  }
  // Циклы во вложенных таблицах.
  const state = new Map<string, 1 | 2>();
  const visit = (id: string, path: string[]): void => {
    if (state.get(id) === 2) return;
    if (state.get(id) === 1) return void errors.push(`лут: цикл вложенных таблиц ${[...path, id].join(' → ')}`);
    state.set(id, 1);
    for (const en of loot.get(id)?.entries ?? [])
      if (en.item.startsWith(TABLE_REF)) visit(en.item.slice(TABLE_REF.length), [...path, id]);
    state.set(id, 2);
  };
  for (const id of loot.keys()) visit(id, []);

  return { items, traits, loot, errors };
}

const db = load();
if (db.errors.length > 0) throw new Error(`Ошибки контента (${db.errors.length}):\n- ${db.errors.join('\n- ')}`);

export function getItemDef(id: string): ItemDef {
  const def = db.items.get(id);
  if (!def) throw new Error(`Неизвестный предмет: «${id}»`);
  return def;
}

/** Как getItemDef, но undefined вместо исключения. */
export function findItemDef(id: string): ItemDef | undefined {
  return db.items.get(id);
}

export function allItemDefs(): ItemDef[] {
  return [...db.items.values()];
}

export function getTrait(id: string): TraitDef {
  const t = db.traits.get(id);
  if (!t) throw new Error(`Неизвестная черта: «${id}»`);
  return t;
}

export function allTraits(): TraitDef[] {
  return [...db.traits.values()];
}

export function getLootTable(id: string): LootTable {
  const t = db.loot.get(id);
  if (!t) throw new Error(`Неизвестная лут-таблица: «${id}»`);
  return t;
}

export function allLootTables(): LootTable[] {
  return [...db.loot.values()];
}

export function isWeapon(def: ItemDef): def is WeaponDef {
  return def.kind === 'weapon';
}
export function isArmor(def: ItemDef): def is ArmorDef {
  return def.kind === 'armor';
}
export function isConsumable(def: ItemDef): def is ConsumableDef {
  return def.kind === 'consumable';
}

/** Сумма прибавок к цели из списка модификаторов. */
export function sumModifiers(mods: readonly Modifier[], target: Modifier['target']): number {
  let s = 0;
  for (const m of mods) if (m.target === target) s += m.add;
  return s;
}
