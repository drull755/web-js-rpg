/**
 * Контракт пошагового боя (spec 6). Общий для движка правил (src/rules/combat), ИИ (src/ai),
 * карты (LocalMapScene — режим боя, анимации) и UI боя (HUD, панель атаки).
 * Чистый TS, без Phaser. Меняется только по согласованию — от него зависят несколько модулей.
 *
 * Принцип: View отправляет Action в движок, движок возвращает массив CombatEvent,
 * View проигрывает их по очереди (анимации), затем запрашивает следующее действие.
 */
import type { Character, DamageType, Inventory, Modifier } from '../../model/types';
import type { Point } from '../../worldgen/types';

export type CombatantId = string;
export type Faction = 'player' | 'hostile' | 'neutral';
export type BodyPart = 'torso' | 'head' | 'eyes' | 'leftArm' | 'rightArm' | 'leftLeg' | 'rightLeg';
export const BODY_PARTS: readonly BodyPart[] = ['torso', 'head', 'eyes', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'];

export type StatusId = 'bleeding' | 'poisoned' | 'stunned' | 'crippledArm' | 'crippledLeg' | 'crippledHead' | 'prone';

export interface StatusEffect {
  id: StatusId;
  /** Ходов до окончания; undefined — до лечения. */
  turnsLeft?: number;
  /** Урон за ход (кровотечение, яд). */
  tickDamage?: number;
  modifiers?: Modifier[];
}

/** Профили ИИ (spec 6.6) + M6: `sniper` держит дальнюю дистанцию, `brute` прёт врукопашную, `turret` только стреляет. */
export type AiProfile = 'aggressive' | 'tactical' | 'coward' | 'beast' | 'support' | 'sniper' | 'brute' | 'turret';

/** Описание типа врага в content/enemies/*.json. */
export interface EnemyDef {
  id: string;
  name: string;
  /** Ключ спрайта/кадра (атлас карты). */
  sprite: string;
  level: number;
  faction: Faction;
  ai: AiProfile;
  /** Атрибуты/навыки задаются как у Character, недостающее — по умолчанию. */
  attributes: Partial<Character['attributes']>;
  skills: Partial<Record<string, number>>;
  maxHp: number;
  /** Естественная атака для зверей (если нет оружия). */
  naturalAttack?: { name: string; damage: { min: number; max: number }; damageType: DamageType; apCost: number; range: number };
  /** Снаряжение: id предметов, оружие надевается в weapon1. */
  equipment: string[];
  /** Природная броня. */
  armor?: { threshold: number; resist: Partial<Record<DamageType, number>> };
  /** Таблица лута с трупа. */
  lootTable?: string;
  xp: number;
  /** Радиус зрения в клетках. */
  sight: number;
}

/** Участник боя: игрок, враг, нейтрал. */
export interface Combatant {
  id: CombatantId;
  name: string;
  faction: Faction;
  pos: Point;
  hp: number;
  maxHp: number;
  ap: number;
  maxAp: number;
  /** Бонус уклонения от неиспользованных ОД (spec 6.2), сбрасывается в начале своего хода. */
  dodgeBonus: number;
  statuses: StatusEffect[];
  alive: boolean;
  /** Видел ли игрока / знает о нём (для старта и конца боя). */
  aware: boolean;
  /** Для игрока — ссылки на модель; для врагов — сгенерированные из EnemyDef. */
  character: Character;
  inventory: Inventory;
  enemyDefId?: string;
  ai?: AiProfile;
  naturalAttack?: EnemyDef['naturalAttack'];
  naturalArmor?: EnemyDef['armor'];
  sight: number;
}

export interface CombatState {
  /** Очередь по инициативе (spec 6.2). */
  order: CombatantId[];
  /** Индекс текущего в order. */
  turnIndex: number;
  round: number;
  combatants: Record<CombatantId, Combatant>;
  /** Игрок атаковал из скрытности — внезапный ход (spec 6.1). */
  surprise: boolean;
  over: boolean;
  outcome?: 'victory' | 'fled' | 'defeat';
}

export type Action =
  | { type: 'move'; path: Point[] }
  | { type: 'attack'; target: CombatantId; aimed?: BodyPart; burst?: boolean }
  | { type: 'reload' }
  | { type: 'useItem'; itemUid: string; target?: CombatantId }
  | { type: 'switchWeapon' }
  | { type: 'crouch' }
  | { type: 'endTurn' }
  | { type: 'flee' };

/** Предпросмотр атаки для UI и ИИ — без бросков. */
export interface AttackPreview {
  allowed: boolean;
  /** Причина, если нельзя: «Нет патронов», «Нет линии огня», «Не хватает ОД». */
  reason?: string;
  apCost: number;
  /** Шанс попадания 5..95. */
  hitChance: number;
  /** Шансы по частям тела для прицельного выстрела. */
  aimedChances: Record<BodyPart, number>;
  expectedDamage: { min: number; max: number };
  cover: 0 | 1 | 2;
  distance: number;
}

/** События для View: проигрываются по порядку. Текст для лога — в поле log. */
export type CombatEvent =
  | { type: 'combatStart'; surprise: boolean; log: string }
  | { type: 'turnStart'; who: CombatantId; round: number; log?: string }
  | { type: 'moved'; who: CombatantId; path: Point[]; apSpent: number }
  | { type: 'attack'; who: CombatantId; target: CombatantId; weaponName: string; aimed?: BodyPart; shots: number; log: string }
  | { type: 'miss'; who: CombatantId; target: CombatantId; log: string }
  | { type: 'hit'; who: CombatantId; target: CombatantId; damage: number; crit: boolean; part: BodyPart; log: string }
  | { type: 'status'; target: CombatantId; status: StatusId; added: boolean; log: string }
  | { type: 'death'; who: CombatantId; log: string }
  | { type: 'reload'; who: CombatantId; log: string }
  | { type: 'itemUsed'; who: CombatantId; itemName: string; log: string }
  | { type: 'weaponSwitched'; who: CombatantId; log?: string }
  | { type: 'apChanged'; who: CombatantId; ap: number; maxAp: number }
  | { type: 'hpChanged'; who: CombatantId; hp: number; maxHp: number }
  | { type: 'turnEnd'; who: CombatantId }
  | { type: 'combatEnd'; outcome: 'victory' | 'fled' | 'defeat'; xp: number; log: string }
  | { type: 'error'; log: string };

/** Карта для правил: проходимость, прозрачность, укрытия. Реализует сцена/движок поверх MapData. */
export interface CombatMap {
  width: number;
  height: number;
  isWalkable(x: number, y: number): boolean;
  isOpaque(x: number, y: number): boolean;
  /** Укрытие, которое даёт клетка: 0 — нет, 1 — половинное, 2 — полное. */
  coverAt(x: number, y: number): 0 | 1 | 2;
}
