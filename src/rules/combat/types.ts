/**
 * Контракт пошагового боя (spec 6). Общий для движка правил (src/rules/combat), ИИ (src/ai),
 * карты (LocalMapScene — режим боя, анимации) и UI боя (HUD, панель атаки).
 * Чистый TS, без Phaser. Меняется только по согласованию — от него зависят несколько модулей.
 *
 * Принцип: View отправляет Action в движок, движок возвращает массив CombatEvent,
 * View проигрывает их по очереди (анимации), затем запрашивает следующее действие.
 */
import type { AttackTraits, Character, DamageType, Inventory, Modifier } from '../../model/types';
import type { Point } from '../../worldgen/types';

export type CombatantId = string;
/**
 * Фракция участника боя. `player_ally` — сюжетный отряд под ИИ на стороне игрока (§5.10 `allyUnit`):
 * приказов не принимает, инвентаря у игрока не видно, опыта и трупов с лутом не даёт.
 */
export type Faction = 'player' | 'player_ally' | 'hostile' | 'neutral';
/** Сторона конфликта: игрок и его союзники — одна сторона. */
export type Side = 'player' | 'hostile' | 'neutral';
export function sideOf(f: Faction): Side {
  return f === 'player_ally' ? 'player' : f;
}
export type BodyPart = 'torso' | 'head' | 'eyes' | 'leftArm' | 'rightArm' | 'leftLeg' | 'rightLeg';
export const BODY_PARTS: readonly BodyPart[] = ['torso', 'head', 'eyes', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'];

export type StatusId = 'bleeding' | 'poisoned' | 'stunned' | 'crippledArm' | 'crippledLeg' | 'crippledHead' | 'prone' | 'blinded';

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

// ── Боевые возможности врагов (docs/story/chapters.md §5.10, схема — docs/enemies.md) ──

export interface DamageRange {
  min: number;
  max: number;
}

/** `aura`: модификатор попадания участникам в радиусе (кроме самого носителя). */
export interface AuraDef {
  radius: number;
  /** Прибавка к шансу попадания (может быть отрицательной). */
  hit: number;
  /** `allies` — своей стороне (пение хориста), `enemies` — противникам (помехи). */
  affects: 'allies' | 'enemies';
}
/** `repair`: в начале своего хода чинит раненую машину своей стороны вместо лечения. */
export interface RepairDef {
  amount: number;
  /** Дальность луча (Чебышёв), по умолчанию 3. */
  range?: number;
  /** ОД за ремонт, по умолчанию 3. */
  apCost?: number;
}
/** `ambush`: скрыт, пока противник дальше `reveal`; первая атака — внезапная (+20 к попаданию и криту). */
export interface AmbushDef {
  reveal: number;
}
/** `stealth`: не виден, пока противник дальше `reveal` клеток; атака раскрывает до начала его следующего хода. */
export interface StealthDef {
  reveal: number;
}
/** `summon` / `build`: раз в `every` своих ходов создаёт `count` врагов `enemy` рядом, живых призванных — не больше `max`. */
export interface SummonDef {
  enemy: string;
  every: number;
  count?: number;
  max?: number;
  /** Первый вызов на этом ходу носителя (по умолчанию = every). */
  first?: number;
  /** Доля ОЗ призванного (build: 0.5). */
  hpFraction?: number;
  /** Только с этой фазы босса (1 — исходная, 2 — после первого перехода…). */
  phase?: number;
}
/** `net`: бросок сети, цель теряет `apLoss` ОД в начале своего следующего хода. */
export interface NetDef {
  range: number;
  apLoss: number;
  /** Сколько раз за бой (по умолчанию 1). */
  uses?: number;
  apCost?: number;
}
/** `pull`: раз в `every` ходов подтягивает цель вплотную. */
export interface PullDef {
  range: number;
  every: number;
  apCost?: number;
}
/** `knockback`: попадание в ближнем бою отталкивает цель на `cells` клеток. */
export interface KnockbackDef {
  cells: number;
}
/** Зона на клетках: облако при смерти (`deathCloud`) или периодическая завеса (`zone`). */
export interface ZoneDef {
  /** Радиус квадрата (1 — 3×3). */
  radius: number;
  /** Длительность в раундах. */
  turns: number;
  /** Урон в начале хода участника, стоящего в зоне (без брони). */
  damage?: number;
  damageType?: DamageType;
  /** Модификатор попадания для стрелка или цели в зоне (завеса: -20). */
  hit?: number;
}
/** `zone`: раз в `every` ходов ставит зону вокруг цели (или себя, `on: 'self'`) в пределах `range`. */
export interface PeriodicZoneDef extends ZoneDef {
  every: number;
  /** Первый раз на этом ходу носителя (по умолчанию 1). */
  first?: number;
  range?: number;
  on?: 'target' | 'self';
}
/** `burrow`: раз в `every` ходов уходит под землю (неуязвим, ход пропускает) и на следующем ходу выныривает с ударом по области. */
export interface BurrowDef {
  every: number;
  radius: number;
  damage: DamageRange;
  damageType?: ZoneDef['damageType'];
}
/** Фаза босса: включается, когда ОЗ опускаются до `hpBelow` (доля от максимума) или ниже. */
export interface PhaseDef {
  hpBelow: number;
  ai?: AiProfile;
  /** Новые максимальные ОД. */
  ap?: number;
  armor?: { threshold: number; resist: Partial<Record<DamageType, number>> };
  sprite?: string;
  tint?: string;
  /** Новое имя (локализуется: `phases.N.name`). */
  name?: string;
  /** Строка в лог (локализуется: `phases.N.log`). */
  log?: string;
  /** Восстановить ОЗ (доля максимума). */
  heal?: number;
  /** Создать врагов рядом в момент смены фазы (пилот из корпуса). */
  spawn?: string[];
  /** Новая естественная атака (как naturalAttack; имя локализуется: `phases.N.attack.name`). */
  attack?: EnemyDef['naturalAttack'];
}
/** `telegraph`: раз в `every` ходов отмечает клетки удара вокруг цели; удар — в начале следующего хода носителя. */
export interface TelegraphDef {
  every: number;
  radius: number;
  range: number;
  damage: DamageRange;
  damageType?: ZoneDef['damageType'];
  /** Первый залп на этом ходу (по умолчанию 1). */
  first?: number;
}
/** `mines`: раз в `every` ходов ставит мину на свою клетку. */
export interface MinesDef {
  every: number;
  damage: DamageRange;
  damageType?: ZoneDef['damageType'];
  /** Мина видна игроку при Восприятии ≥ этого (по умолчанию 7). */
  detectPer?: number;
  /** Или при наличии этого предмета в инвентаре. */
  detectItem?: string;
  max?: number;
}
/** `dash`: `cells` шагов бесплатно в каждый свой ход. */
export interface DashDef {
  cells: number;
}
/** `cloak`: раз в `every` ходов невидим `turns` своих ходов. */
export interface CloakDef {
  every: number;
  turns?: number;
}
/** `mark`: помечает видимую цель противника; все его союзники получают +`hit` по ней, пока носитель жив. */
export interface MarkDef {
  hit: number;
  range?: number;
}
/** `decoys`: создаёт `count` ложных копий с 1 ОЗ (их атаки не наносят урона). */
export interface DecoysDef {
  count: number;
  /** Сколько раз за бой (по умолчанию 1). */
  uses?: number;
  /** Ход носителя, на котором впервые (по умолчанию 1). */
  first?: number;
}
/** `shield`: урон спереди (по направлению к ближайшему противнику) снижается на `reduction`. */
export interface ShieldDef {
  reduction: number;
}
/** `nonLethal`: «Оглушить» в ближнем бою кладёт без сознания вместо смерти. */
export interface NonLethalDef {
  /** Лут с трупа у оглушённого (по умолчанию false — нет трупа с лутом). */
  loot?: boolean;
  /** Дополнительный флаг-счётчик (например, `ch4_drowned_spared`). Общий счётчик — всегда `mercy_stuns`. */
  flag?: string;
}

/** Все поля возможностей EnemyDef. Имена — как в §5.10. */
export interface EnemyAbilities {
  /** Оттенок спрайта `#rrggbb`. */
  tint?: string;
  aura?: AuraDef | AuraDef[];
  repair?: RepairDef;
  ambush?: AmbushDef;
  stealth?: StealthDef;
  summon?: SummonDef;
  net?: NetDef;
  pull?: PullDef;
  knockback?: KnockbackDef;
  /** Доля нанесённого урона, которая лечит атакующего (0.5). */
  lifesteal?: number;
  /** Штраф к попаданию по этому врагу (кроме огня и взрывов). */
  evasion?: number;
  deathCloud?: ZoneDef;
  zone?: PeriodicZoneDef;
  burrow?: BurrowDef;
  phases?: PhaseDef[];
  /** Неуязвим, пока жив хоть один враг `enemy` его стороны; когда их нет — ОЗ не выше доли `hp`. */
  guardedBy?: { enemy: string; hp?: number };
  telegraph?: TelegraphDef;
  mines?: MinesDef;
  priorityTarget?: boolean;
  /** Уязвимые узлы: прицельное попадание по ногам отнимает ОД в начале следующего хода носителя. */
  weakPoints?: { part: 'legs'; apLoss: number }[];
  /** Зовёт на помощь: один раз за бой на ходу `turn` (3), если такого бойца рядом ещё нет. */
  callsHelp?: { enemy: string; turn?: number };
  /** Электрический удар по цели в воде бьёт всех, кто стоит в воде в этом радиусе от неё. */
  waterArc?: { radius: number };
  /** Светится: виден на карте и в тумане войны. */
  glow?: boolean;
  /** Поправка ОЗ, % — по выражению над флагами (применяет карта при расстановке). */
  hpMod?: { when: string; pct: number };
  dash?: DashDef;
  cloak?: CloakDef;
  mark?: MarkDef;
  decoys?: DecoysDef;
  shield?: ShieldDef;
  build?: SummonDef;
  nonLethal?: boolean | NonLethalDef;
  /**
   * Сюжетный союзник: `true` — создаётся с фракцией `player_ally`; объект (`{ when… }`) — только пометка,
   * союзником его делает глава через spawnAllies.
   */
  allyUnit?: boolean | Record<string, unknown>;
  /** Масштаб спрайта на карте (1 — как есть). */
  scale?: number;
  /** Прозрачность спрайта (0..1), например «эхо» 0.5. */
  alpha?: number;
  /** Попадание отнимает ОД в начале следующего хода цели (как сеть). */
  slowOnHit?: { apLoss: number };
  secondaryAttack?: SecondaryAttack;
  blind?: BlindDef;
  /** Буря не мешает: ни обзору, ни стрельбе. */
  ignoresStorm?: boolean;
  /** Носит с собой два таких метательных предмета. */
  throws?: string;
  /** Лечит людей: носит бинты. */
  heals?: boolean | 'humans';
  /** Облучение, которое игрок получает от каждого попадания. */
  radOnHit?: number;
}

/** Естественная атака: когти, встроенный ствол. `shots` — очередь за ту же цену. Свойства — как у оружия. */
export interface NaturalAttack extends AttackTraits {
  name: string;
  damage: DamageRange;
  damageType: DamageType;
  apCost: number;
  range: number;
  shots?: number;
}
/** `secondaryAttack`: вторая атака; какой бить, ИИ решает по ситуации. */
export interface SecondaryAttack extends NaturalAttack {
  /** Доступна с этой фазы (индекс в `phases`); нет поля — всегда. */
  fromPhase?: number;
}
/** `blind`: раз в `every` ходов ослепляет цель: Восприятие и обзор −`per` на `turns` ходов. */
export interface BlindDef {
  range: number;
  every: number;
  per: number;
  turns: number;
}

/** Описание типа врага в content/enemies/*.json. */
export interface EnemyDef extends EnemyAbilities {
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
  naturalAttack?: NaturalAttack;
  /** Снаряжение: id предметов, оружие надевается в weapon1. */
  equipment: string[];
  /** Природная броня. */
  armor?: { threshold: number; resist: Partial<Record<DamageType, number>> };
  /** Таблица лута с трупа. */
  lootTable?: string;
  /** Остаток патронов стрелка: лежит на трупе всегда, сверх таблицы лута. */
  ammoDrop?: { item: string; min: number; max: number };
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
  naturalAttack?: NaturalAttack;
  secondaryAttack?: SecondaryAttack;
  naturalArmor?: EnemyDef['armor'];
  sight: number;
  /** Текущий кадр и оттенок (меняются фазами босса); нет — из EnemyDef. */
  sprite?: string;
  tint?: string;
  /** Не виден противникам (засада, невидимость, под землёй): по нему нельзя целиться. */
  hidden?: boolean;
  /** Оглушён (nonLethal): alive = false, но не убит — нет трупа с лутом, счётчик милосердия. */
  downed?: boolean;
  /** Поправка атак от сюжета локации (zones.json → forceMods): множитель урона, −ОД цели при попадании. */
  mods?: { damage?: number; apLoss?: number };
  /** Рантайм боевых возможностей (только движок, src/rules/combat/abilities.ts). */
  ab?: AbilityRuntime;
}

/** Состояние возможностей участника в бою. */
export interface AbilityRuntime {
  /** Свои ходы с начала боя. */
  turns: number;
  /** Номер ходa, на котором возможность сработала последний раз. */
  last: Record<string, number>;
  /** Сколько раз за бой. */
  uses: Record<string, number>;
  /** Призыв отключён сюжетом (suppressSummons). */
  noSummon?: boolean;
  /** Индекс последней включённой фазы (-1 — нет). */
  phase: number;
  /** Потеря ОД в начале следующего хода и её причина: сеть, холод, ЭМИ. */
  apLoss?: number;
  apLossBy?: 'net' | 'cold' | 'emp' | 'shock' | 'legs';
  /** Сколько ОД на этом ходу отнял холод (грелка возвращает). */
  slowed?: number;
  /** Бесплатных шагов на этот ход (рывок). */
  freeSteps?: number;
  /** Неуязвим (под землёй). */
  invulnerable?: boolean;
  burrowed?: boolean;
  /** До какого своего хода невидим (маскировка). */
  cloakUntil?: number;
  /** Раскрыт атакой до начала своего хода (невидимость). */
  revealed?: boolean;
  /** Засада ещё не сработала. */
  ambushReady?: boolean;
  /** Помечена цель. */
  markTarget?: CombatantId;
  /** Ложная копия: чья. */
  decoyOf?: CombatantId;
  /** Кем призван (лимит summon/build). */
  summonedBy?: CombatantId;
  summonKind?: 'summon' | 'build';
  /** Куда смотрит щит (единичный шаг). */
  facing?: { x: number; y: number };
  /** Смерть уже обработана (облако, исчезновение копий). */
  deathDone?: boolean;
}

/** Клетки с эффектом (облако, завеса), видны всем. */
export interface CellZone {
  owner: CombatantId;
  cells: Point[];
  /** Действует до конца этого раунда включительно. */
  untilRound: number;
  damage?: number;
  damageType?: ZoneDef['damageType'];
  hit?: number;
  kind: 'cloud' | 'veil';
}

/** Отмеченные клетки удара (telegraph, выход из-под земли). */
export interface Telegraph {
  owner: CombatantId;
  cells: Point[];
  damage: DamageRange;
  damageType: DamageType;
  kind: 'strike' | 'burrow';
  /** Заряд игрока: ИИ его не замечает, свойства — у предмета. */
  traits?: AttackTraits;
}

export interface Mine {
  owner: CombatantId;
  pos: Point;
  damage: DamageRange;
  damageType: DamageType;
  detectPer: number;
  detectItem?: string;
  /** Свойства мины-предмета: только машины, радиус, оглушение. */
  traits?: AttackTraits;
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
  /** Зоны, отмеченные удары и мины (боевые возможности, §5.10). */
  zones?: CellZone[];
  telegraphs?: Telegraph[];
  mines?: Mine[];
  /** Счётчик для id призванных. */
  spawnSeq?: number;
}

export type Action =
  | { type: 'move'; path: Point[] }
  | { type: 'attack'; target: CombatantId; aimed?: BodyPart; burst?: boolean; /** «Оглушить» (ближний бой, цель с nonLethal). */ stun?: boolean; /** Второй атакой (`secondaryAttack`). */ alt?: boolean }
  | { type: 'reload' }
  /** `cell` — куда бросить гранату или поставить мину; `target` — в кого бросить, кого лечить. */
  | { type: 'useItem'; itemUid: string; target?: CombatantId; cell?: Point }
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
  | { type: 'death'; who: CombatantId; log: string; /** Не убит, а оглушён (nonLethal). */ downed?: boolean }
  /**
   * Сработала боевая возможность (§5.10). View пересинхронизирует из состояния: новые участники (`spawned`),
   * кадр и оттенок (фаза), видимость, клетки зон, ударов и мин.
   */
  | { type: 'ability'; who: CombatantId; kind: AbilityEventKind; target?: CombatantId; log?: string; spawned?: CombatantId[]; /** Центр взрыва. */ at?: Point }
  | { type: 'reload'; who: CombatantId; log: string }
  /** Снаряжение: осечка или износ — только строка в лог и обновление HUD. */
  | { type: 'gear'; who: CombatantId; log: string }
  | { type: 'itemUsed'; who: CombatantId; itemName: string; log: string }
  | { type: 'weaponSwitched'; who: CombatantId; log?: string }
  | { type: 'apChanged'; who: CombatantId; ap: number; maxAp: number }
  | { type: 'hpChanged'; who: CombatantId; hp: number; maxHp: number }
  | { type: 'turnEnd'; who: CombatantId }
  | { type: 'combatEnd'; outcome: 'victory' | 'fled' | 'defeat'; xp: number; log: string }
  | { type: 'error'; log: string };

export type AbilityEventKind =
  | 'summon' | 'build' | 'decoys' | 'phase' | 'telegraph' | 'strike' | 'zone' | 'mine' | 'mineBlast'
  | 'hide' | 'reveal' | 'repair' | 'net' | 'pull' | 'knockback' | 'lifesteal' | 'mark' | 'burrow' | 'emerge' | 'vanish'
  | 'blast' | 'blind' | 'charge';

/** Карта для правил: проходимость, прозрачность, укрытия. Реализует сцена/движок поверх MapData. */
export interface CombatMap {
  width: number;
  height: number;
  isWalkable(x: number, y: number): boolean;
  isOpaque(x: number, y: number): boolean;
  /** Укрытие, которое даёт клетка: 0 — нет, 1 — половинное, 2 — полное. */
  coverAt(x: number, y: number): 0 | 1 | 2;
  /** Стоит ли клетка в воде (лужа). Нет метода — воды на карте нет. */
  isWet?(x: number, y: number): boolean;
}
