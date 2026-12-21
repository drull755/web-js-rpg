/**
 * Контракт модели персонажа и предметов (spec 5, 7). Общий для правил (src/rules, src/model),
 * контента (content/*.json), экранов (src/scenes, src/ui) и карты (контейнеры, лут).
 * Чистый TS, без Phaser. Меняется только по согласованию — от него зависят несколько модулей.
 */

// ── Атрибуты и навыки ──────────────────────────────────────────────

export type AttributeId = 'str' | 'agi' | 'end' | 'per' | 'int' | 'cha';
export const ATTRIBUTES: readonly AttributeId[] = ['str', 'agi', 'end', 'per', 'int', 'cha'];
export const ATTR_MIN = 1;
export const ATTR_MAX = 10;
export const ATTR_BASE = 5;
/** Свободные очки при создании персонажа сверх базовых 5 в каждом атрибуте (spec 5.1). */
export const ATTR_CREATION_POOL = 5;

export type Attributes = Record<AttributeId, number>;

export type SkillId =
  | 'lightGuns'
  | 'heavyGuns'
  | 'improvised'
  | 'melee'
  | 'explosives'
  | 'medicine'
  | 'lockpick'
  | 'electronics'
  | 'repair'
  | 'stealth'
  | 'speech'
  | 'barter'
  | 'survival';

export const SKILLS: readonly SkillId[] = [
  'lightGuns', 'heavyGuns', 'improvised', 'melee', 'explosives', 'medicine', 'lockpick',
  'electronics', 'repair', 'stealth', 'speech', 'barter', 'survival',
];
export const TAG_SKILL_COUNT = 3;
export const TAG_SKILL_BONUS = 20;
export const SKILL_CAP = 150;

/** Производные характеристики (spec 5.2) — всегда вычисляются, не хранятся. */
export interface DerivedStats {
  maxHp: number;
  ap: number;
  carryWeight: number;
  initiative: number;
  critChance: number;
  skillPointsPerLevel: number;
}

/** Модификатор от черты, перка, предмета или состояния. */
export interface Modifier {
  target: AttributeId | SkillId | keyof DerivedStats;
  /** Прибавка (может быть отрицательной). */
  add: number;
}

export interface TraitDef {
  id: string;
  name: string;
  description: string;
  modifiers: Modifier[];
}

/** Пол героя: выбирается при создании, влияет на тексты (ink `g()`, `tc`) и ветки сюжета. */
export type Gender = 'm' | 'f';
export const GENDERS: readonly Gender[] = ['m', 'f'];

export interface Character {
  name: string;
  /** Старые сохранения без поля читаются как 'm' (см. src/save/schema.ts). */
  gender: Gender;
  level: number;
  xp: number;
  /** Атрибуты без учёта модификаторов. */
  attributes: Attributes;
  /** Очки навыков, вложенные игроком (без базы и бонуса профильности). */
  skillInvested: Record<SkillId, number>;
  tagSkills: SkillId[];
  traits: string[];
  perks: string[];
  unspentSkillPoints: number;
  hp: number;
}

// ── Предметы ───────────────────────────────────────────────────────

export type ItemKind = 'weapon' | 'armor' | 'consumable' | 'ammo' | 'junk' | 'quest' | 'note';
export type Rarity = 'common' | 'uncommon' | 'rare' | 'unique';
export type DamageType = 'normal' | 'fire' | 'explosive' | 'electric' | 'poison';

interface ItemDefBase {
  id: string;
  kind: ItemKind;
  name: string;
  description: string;
  /** Вес одной штуки, кг. */
  weight: number;
  /** Базовая цена в жетонах. */
  value: number;
  rarity: Rarity;
  /** Ключ кадра иконки (атлас UI); может отсутствовать — тогда рисуется заглушка по kind. */
  icon?: string;
  /** Складывается ли в стопку. Оружие и броня — нет. */
  stackable: boolean;
}

export interface WeaponDef extends ItemDefBase {
  kind: 'weapon';
  skill: Extract<SkillId, 'lightGuns' | 'heavyGuns' | 'improvised' | 'melee' | 'explosives'>;
  damage: { min: number; max: number };
  damageType: DamageType;
  apCost: number;
  /** Эффективная дальность в клетках (1 — ближний бой). */
  range: number;
  accuracy: number;
  /** Ёмкость магазина; 0 — без патронов (ближний бой). */
  magazine: number;
  ammo?: string;
  burst?: { shots: number; apCost: number };
  strRequired: number;
  twoHanded: boolean;
  /** Максимальная прочность. */
  maxCondition: number;
}

export interface ArmorDef extends ItemDefBase {
  kind: 'armor';
  slot: 'body' | 'head';
  threshold: number;
  resist: Partial<Record<DamageType, number>>;
  stealthPenalty: number;
  maxCondition: number;
}

export interface ConsumableDef extends ItemDefBase {
  kind: 'consumable';
  /** Эффекты при использовании (лечение и модификаторы на время). */
  effects: { heal?: number; radiation?: number; modifiers?: Modifier[]; durationTurns?: number }[];
  apCost: number;
}

export interface SimpleItemDef extends ItemDefBase {
  kind: 'ammo' | 'junk' | 'quest' | 'note';
  /** Для записок — текст. */
  text?: string;
}

export type ItemDef = WeaponDef | ArmorDef | ConsumableDef | SimpleItemDef;

/** Конкретный предмет в мире или инвентаре. */
export interface ItemStack {
  /** Уникальный id экземпляра. */
  uid: string;
  defId: string;
  count: number;
  /** Текущая прочность для оружия и брони. */
  condition?: number;
  /** Патроны в магазине для оружия. */
  loaded?: number;
}

export type EquipSlot = 'weapon1' | 'weapon2' | 'body' | 'head' | 'belt1' | 'belt2' | 'belt3';
export const EQUIP_SLOTS: readonly EquipSlot[] = ['weapon1', 'weapon2', 'body', 'head', 'belt1', 'belt2', 'belt3'];

export interface Inventory {
  items: ItemStack[];
  /** Слот → uid предмета из items. Надетый предмет остаётся в items. */
  equipped: Partial<Record<EquipSlot, string>>;
  activeWeapon: 'weapon1' | 'weapon2';
  /** Валюта (жетоны). */
  money: number;
}

// ── Лут и контейнеры ───────────────────────────────────────────────

export interface LootEntry {
  /** id предмета или `table:<id>` для вложенной таблицы. */
  item: string;
  weight: number;
  count?: { min: number; max: number };
  minDanger?: number;
}

export interface LootTable {
  id: string;
  rolls: { min: number; max: number };
  /** Шанс, что таблица вообще что-то выдаст, 0..1. */
  chance?: number;
  money?: { min: number; max: number };
  entries: LootEntry[];
}

export interface ContainerState {
  /** Стабильный id внутри локации, например `c:12:40`. */
  id: string;
  x: number;
  y: number;
  /** Имя для UI: «Ящик», «Бочка», «Останки». */
  name: string;
  lootTable: string;
  /** Лут генерируется при первом открытии (сид локации + id), затем хранится здесь. */
  items?: ItemStack[];
  money?: number;
  /** `failedAt` — навык Взлом при последней неудаче (повтор — когда навык вырастет). */
  locked?: { difficulty: number; keyId?: string; failedAt?: number };
}

// ── Состояние сессии игрока (до появления сохранений в M5) ───────────

export interface PlayerState {
  character: Character;
  inventory: Inventory;
}
