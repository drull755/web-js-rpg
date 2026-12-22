/**
 * Модель квестов (spec 8.1): определения квестов как конечных автоматов.
 * Определение (QuestDef) — неизменяемый контент из content/quests или процедурный генератор;
 * состояние (QuestState) живёт в GameState.quests (src/model/gameState.ts).
 * Всё сериализуемо в JSON: процедурные определения сохраняются во флагах игры.
 */
import type { QuestPoi } from '../model/gameState';
import type { SkillId } from '../model/types';

/** Фракции, на которые влияют квесты (spec 9.2). */
export const FACTIONS = ['settlers', 'order', 'rust', 'voice', 'woken', 'drifters'] as const;
export type FactionId = (typeof FACTIONS)[number];

// ── Условия ─────────────────────────────────────────────────────────

export type Condition =
  /** Цель текущей стадии выполнена (для ветвления после anyOf). */
  | { objective: string }
  /** Флаг игры равен value (без value — флаг истинный: не undefined/false/0/''). */
  | { flag: string; value?: number | boolean | string }
  /** Пол героя ('m' | 'f'). Пример: `{ "gender": "f" }`. */
  | { gender: 'm' | 'f' }
  /** Репутация фракции не ниже min (и не выше max, если задан). */
  | { rep: string; min?: number; max?: number }
  /** В инвентаре есть предмет (count, по умолчанию 1). */
  | { item: string; count?: number }
  /** Статус другого квеста. */
  | { quest: string; status: 'none' | 'active' | 'completed' | 'failed'; outcome?: string }
  | { all: Condition[] }
  | { any: Condition[] }
  | { not: Condition };

// ── Эффекты ─────────────────────────────────────────────────────────

export type Effect =
  | { type: 'xp'; amount: number }
  /** count < 0 — забрать предметы. */
  | { type: 'item'; item: string; count?: number }
  /** Жетоны; < 0 — забрать (не ниже нуля). */
  | { type: 'money'; amount: number }
  | { type: 'rep'; faction: string; delta: number }
  /** value undefined — удалить флаг. */
  | { type: 'flag'; flag: string; value?: number | boolean | string }
  /** Запись в журнал квеста (улика, подсказка). */
  | { type: 'note'; text: string }
  | { type: 'startQuest'; quest: string }
  | { type: 'failQuest'; quest: string };

// ── Цели ────────────────────────────────────────────────────────────

interface ObjectiveBase {
  /** Уникален в пределах стадии. */
  id: string;
  /** Текст цели в журнале. */
  text: string;
  /** Необязательная цель: не нужна для завершения стадии в режиме all. */
  optional?: boolean;
  /** Скрыта в журнале, пока не выполнена. */
  hidden?: boolean;
}

export type Objective = ObjectiveBase &
  (
    | { type: 'goto'; location: string; poi?: string }
    /**
     * Убить конкретного NPC (npc) или count врагов: типа enemyType (EnemyDef id) и/или в локации location.
     * Без enemyType — любые враги (в локации location, если задана).
     */
    | { type: 'kill'; npc?: string; enemyType?: string; count?: number; location?: string }
    /** Иметь count предметов; с deliverTo — отдать их NPC при разговоре (consume — забрать, по умолчанию да). */
    | { type: 'fetch'; item: string; count: number; deliverTo?: string; consume?: boolean }
    /** Поговорить. `report` — отчёт заказчику: в окне диалога своя строка, ответ — ветка в turnin.ink. */
    | { type: 'talk'; npc: string; knot?: string; report?: boolean }
    /** Успешная проверка навыка на объекте target (min — подсказка сложности для журнала). */
    | { type: 'skill'; skill: SkillId; target: string; min?: number; /** Или другим навыком: цель засчитает любой. */ alt?: { skill: SkillId; min: number }[] }
    | { type: 'flag'; flag: string; value: number | boolean | string }
  );

export type ObjectiveType = Objective['type'];

// ── Стадии ──────────────────────────────────────────────────────────

/** Переход после выполнения стадии: в другую стадию, к исходу (complete) или в провал. */
export interface StageTransition {
  when?: Condition;
  stage?: string;
  /** Завершить квест с этим исходом (ключ QuestDef.outcomes; '' — без исхода). */
  complete?: string;
  fail?: boolean;
}

export interface QuestStage {
  id: string;
  /** Текст стадии в журнале. */
  description: string;
  /** Где это происходит (id локации): для «ГДЕ» и метки на карте, когда по самим целям место не определить. */
  where?: string;
  objectives: Objective[];
  /** all — все обязательные цели (по умолчанию), anyOf — любая одна. */
  mode?: 'all' | 'anyOf';
  /**
   * Переходы проверяются по порядку, срабатывает первый с выполненным when (или без when).
   * Пусто — квест завершается без исхода.
   */
  next?: StageTransition[];
  /** Эффекты при входе в стадию. */
  onEnter?: Effect[];
}

export interface QuestOutcome {
  /** Короткое описание исхода в журнале. */
  title: string;
  effects?: Effect[];
}

/** Квестовая локация: если её нет в мире — мир должен её создать (см. questLocationRequests). */
export interface QuestLocation {
  name: string;
  kind?: 'wasteland' | 'ruins' | 'bunker' | 'cave' | 'camp';
  danger?: number;
  pois?: QuestPoi[];
  /** Не открывать на карте мира при старте квеста: локацию покажет флаг `reveal_<id>`. */
  hidden?: boolean;
}

/** NPC, которого вводит квест (процедурные «пропавшие», получатели груза). */
export interface QuestActor {
  id: string;
  name: string;
  sprite: string;
  faction: string;
}

export interface QuestDef {
  id: string;
  title: string;
  /** NPC-заказчик (id из NpcDef). */
  giver?: string;
  /** Имя заказчика для журнала (если NpcDef недоступен). */
  giverName?: string;
  /** Краткое описание в журнале и на доске объявлений. */
  summary?: string;
  /** Первая стадия — stages[0]. */
  stages: QuestStage[];
  /** Флаг, по которому квест начинается сам (сюжетный квест главы — по `chN_done` предыдущей). */
  autoStart?: string;
  onStart?: Effect[];
  /** Общие эффекты любого успешного исхода. */
  onComplete?: Effect[];
  onFail?: Effect[];
  outcomes?: Record<string, QuestOutcome>;
  /** Срок в игровых днях от начала; по истечении — провал. */
  timeLimitDays?: number;
  /** Провал при смерти NPC (если это не цель kill) или при флаге. */
  failOn?: { npcDead?: string[]; flags?: { flag: string; value?: number | boolean | string }[] };
  /** Локации, которые использует квест (id → описание), с POI для генератора. */
  locations?: Record<string, QuestLocation>;
  actors?: QuestActor[];
  /** Процедурный квест (шаблон), для журнала и доски. */
  procedural?: { template: ProceduralTemplate; danger: number; reward: number; args?: ProceduralArgs };
}

export type ProceduralTemplate = 'clear' | 'missing' | 'delivery' | 'salvage';

/** Параметры процедурного квеста, из которых тексты собираются на текущем языке (src/quests/procedural.ts). */
export interface ProceduralArgs {
  /** Локация-цель: id и название (по-русски, как в мире). */
  loc: string;
  locName: string;
  giver: string;
  giverName: string;
  money: number;
  /** Индекс имени в `quest.proc.people`. */
  person?: number;
  count?: number;
  days?: number;
  /** Локация, где квест выдан (доска хаба). */
  from?: string;
}

// ── События от других систем ────────────────────────────────────────

export type QuestEvent =
  | { type: 'kill'; enemyDefId: string; npcId?: string }
  | { type: 'pickup'; itemId: string; count: number }
  | { type: 'enterLocation'; locationId: string }
  /** `deliver: false` — поговорили, но не отчитались и ничего не отдали (для этого в окне есть свои строки). */
  | { type: 'talk'; npcId: string; knot?: string; deliver?: boolean }
  | { type: 'flag'; name: string; value: number | boolean | string | undefined }
  | { type: 'skillCheck'; skill: string; target: string; ok: boolean };

export type QuestStatusName = 'none' | 'active' | 'completed' | 'failed';
