/**
 * Контракт состояния игры (spec 3.3, 4, 8, 9, 11). Общий для мира и переходов (M5),
 * сохранений (M5), квестов и диалогов (M4), NPC на карте (M4).
 * Чистый TS, без Phaser. Меняется только по согласованию — от него зависят несколько модулей.
 *
 * Всё, что здесь, сериализуется в JSON (сохранения): без классов, функций, Map/Set, typed arrays.
 */
import type { ContainerState, PlayerState } from './types';
import type { LocationKind } from '../worldgen/types';

export const GAME_STATE_VERSION = 1;

// ── Глобальная карта (spec 4.1) ─────────────────────────────────────

export type Biome = 'wasteland' | 'ruins' | 'radiation' | 'swamp' | 'mountains';

export interface WorldCell {
  biome: Biome;
  /** Уровень опасности 0..10. */
  danger: number;
  /** Игрок видел клетку (туман глобальной карты). */
  revealed: boolean;
  /** id локации в этой клетке, если есть. */
  locationId?: string;
}

export interface LocationDef {
  id: string;
  name: string;
  /** Клетка глобальной карты. */
  wx: number;
  wy: number;
  /** Генератор локальной карты; для ручных хабов — 'camp' + handmadeMap. */
  kind: LocationKind;
  /** Ручная карта (Tiled JSON в content/maps), если есть — генератор не используется (M6). */
  handmadeMap?: string;
  /** Размер карты в клетках. */
  width: number;
  height: number;
  danger: number;
  seed: number;
  discovered: boolean;
  visited: boolean;
  /** Сюжетная или квестовая локация: не перезаписывается случайными встречами. */
  story?: boolean;
  /** Пресет генератора (локации глав, src/worldgen/presets.ts). */
  preset?: import('../worldgen/presets').LocationPreset;
  /** Квестовые POI, которые генератор обязан разместить (spec 4.3 «квестовые крючки»). */
  pois?: QuestPoi[];
}

export interface QuestPoi {
  id: string;
  /** Что разместить: NPC, контейнер с предметом, объект для проверки навыка. */
  type: 'npc' | 'container' | 'object';
  npcId?: string;
  itemId?: string;
  /** Координаты заполняются генератором при первом входе. */
  x?: number;
  y?: number;
}

export interface WorldMap {
  width: number;
  height: number;
  /** Клетки по строкам, индекс = wy * width + wx. */
  cells: WorldCell[];
  locations: Record<string, LocationDef>;
  /** Текущая клетка игрока на глобальной карте. */
  px: number;
  py: number;
}

// ── Изменения локаций (spec 4.4) ────────────────────────────────────

export interface LocationDiff {
  /** Контейнеры, которые открывали (с актуальным содержимым), и трупы-контейнеры. */
  containers: Record<string, ContainerState>;
  /** Убитые враги/NPC: id из спавна (`groupId:index`) или npcId. */
  killed: string[];
  /** Сколько врагов какого типа убито здесь: цели «перебить» засчитывают и убитых до взятия задания. */
  slain?: Record<string, number>;
  /** Исследованные клетки (туман войны) — битовая маска в base64. */
  explored?: string;
  /** Где игрок был, когда ушёл/сохранился (для «Продолжить»). */
  playerPos?: { x: number; y: number };
}

// ── NPC (M4) ────────────────────────────────────────────────────────

export interface NpcDef {
  id: string;
  name: string;
  /** Ключ спрайта (как у врагов, src/rules/combat/sprites.ts). */
  sprite: string;
  faction: string;
  /** Узел ink, с которого начинается разговор. */
  dialogue?: string;
  /** Торговец: таблица ассортимента. */
  trader?: { lootTable: string; money: number; /** Чинит оружие и броню за деньги (окно торговли). */ repair?: boolean };
  /** Во что превращается в бою, если на него напасть (EnemyDef id). */
  combatAs?: string;
  /** Неуязвим (ключевой сюжетный NPC) — spec 19 открытый вопрос 4, по умолчанию false. */
  essential?: boolean;
}

/** NPC, размещённый в локации. */
export interface NpcPlacement {
  npcId: string;
  locationId: string;
  x: number;
  y: number;
}

// ── Квесты (spec 8) ─────────────────────────────────────────────────

export type QuestStatus = 'active' | 'completed' | 'failed';

export interface QuestState {
  id: string;
  status: QuestStatus;
  stage: string;
  /** Прогресс целей текущей стадии: id цели → счётчик (kill/fetch) или 1 (выполнено). */
  progress: Record<string, number>;
  /** Записи журнала, добавленные по ходу (подсказки, улики). */
  notes: string[];
  startedDay: number;
  /** Каким исходом завершён (для ветвлений). */
  outcome?: string;
}

// ── Состояние игры целиком ──────────────────────────────────────────

export interface GameTime {
  day: number;
  /** Минуты от полуночи, 0..1439. */
  minute: number;
}

export interface GameState {
  version: number;
  worldSeed: number;
  time: GameTime;
  player: PlayerState;
  world: WorldMap;
  /** id локации, в которой игрок сейчас; undefined — на глобальной карте. */
  currentLocation?: string;
  locations: Record<string, LocationDiff>;
  npcs: NpcPlacement[];
  quests: QuestState[];
  /** Общие с ink флаги и переменные. */
  flags: Record<string, number | boolean | string>;
  /** Репутация фракций −100..100. */
  factions: Record<string, number>;
  /** Сериализованное состояние ink (story.state.ToJson()). */
  inkState?: string;
  /** Статистика для экрана смерти и эпилога. */
  stats: { fights: number; kills: number; daysSurvived: number };
}

/**
 * Глобальный доступ к состоянию игры: реализует сессия сохранений в `src/model/game.ts`:
 *   getGame(): GameState, hasGame(): boolean, setGame(g: GameState): void,
 *   gameEvents (EventBus: 'changed' | 'locationChanged' | 'questChanged' | 'flagChanged'),
 *   newGame(player: PlayerState, worldSeed: number): GameState.
 * `src/model/session.ts` (getPlayer/setPlayer) продолжает работать и читает game.player.
 */
