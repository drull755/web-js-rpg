/**
 * Глобальное состояние игры (spec 3.3, 11): одно GameState на сессию, всё сериализуемо в JSON.
 * Чистый TS, без Phaser. Сохранения — src/save, игрок — src/model/session.ts (поверх game.player).
 */
import { EventBus } from '../core/events';
import { setGenderProvider } from '../core/i18n';
import { passMinutes } from './effects';
import { GAME_STATE_VERSION } from './gameState';
import type { GameState, LocationDiff, QuestState, WorldMap } from './gameState';
import type { PlayerState } from './types';

export type FlagValue = number | boolean | string;

export type GameEvents = {
  /** Любое заметное изменение (новая игра, загрузка, время, репутация…). */
  changed: GameState;
  /** Сменилась текущая локация (undefined — глобальная карта). */
  locationChanged: string | undefined;
  /** Изменился квест (зовёт модуль квестов через notifyQuestChanged). */
  questChanged: QuestState;
  flagChanged: { name: string; value: FlagValue | undefined };
};

export const gameEvents = new EventBus<GameEvents>();

let game: GameState | null = null;

export function hasGame(): boolean {
  return game !== null;
}

// пол героя для текстов `{g:он|она}` (src/core/i18n.ts)
setGenderProvider(() => (game?.player?.character?.gender === 'f' ? 'f' : 'm'));

export function getGame(): GameState {
  if (!game) throw new Error('Игра ещё не начата');
  return game;
}

/** Поставить состояние (новая игра, загрузка сохранения). */
export function setGame(g: GameState): void {
  game = g;
  gameEvents.emit('changed', g);
  gameEvents.emit('locationChanged', g.currentLocation);
}

/** Сбросить (выход в меню, смерть, тесты). */
export function clearGame(): void {
  game = null;
}

/** Сообщить подписчикам, что состояние поменяли напрямую. */
export function notifyGameChanged(): void {
  if (game) gameEvents.emit('changed', game);
}

// ── Новая игра ──────────────────────────────────────────────────────

export type WorldGenerator = (seed: number) => WorldMap;

/** Заглушка до генератора мира: 1×1 с одной стартовой локацией `start`. */
export function stubWorld(seed: number): WorldMap {
  return {
    width: 1,
    height: 1,
    cells: [{ biome: 'wasteland', danger: 1, revealed: true, locationId: 'start' }],
    locations: {
      start: {
        id: 'start',
        name: 'Пустошь', // данные (как в генераторе); переводится при показе — src/world/names.ts
        wx: 0,
        wy: 0,
        kind: 'wasteland',
        width: 64,
        height: 64,
        danger: 1,
        seed,
        discovered: true,
        visited: false,
      },
    },
    px: 0,
    py: 0,
  };
}

let worldGenerator: WorldGenerator = stubWorld;

/**
 * Генератор мира для newGame. Сессия мира регистрирует свой `generateWorld` при старте
 * (или newGame переходит на прямой импорт src/world/generate.ts, когда тот появится).
 */
export function setWorldGenerator(gen: WorldGenerator | null): void {
  worldGenerator = gen ?? stubWorld;
}

/** Стартовая локация: первая с visited/discovered в мире или `start`. */
function startLocation(world: WorldMap): string | undefined {
  if (world.locations['start']) return 'start';
  const cell = world.cells[world.py * world.width + world.px];
  return cell?.locationId;
}

export function createGameState(player: PlayerState, worldSeed: number): GameState {
  const world = worldGenerator(worldSeed);
  return {
    version: GAME_STATE_VERSION,
    worldSeed,
    time: { day: 1, minute: 8 * 60 },
    player,
    world,
    currentLocation: startLocation(world),
    locations: {},
    npcs: [],
    quests: [],
    flags: {},
    factions: {},
    stats: { fights: 0, kills: 0, daysSurvived: 0 },
  };
}

/** Создать и поставить новую игру. */
export function newGame(player: PlayerState, worldSeed: number): GameState {
  const g = createGameState(player, worldSeed);
  setGame(g);
  return g;
}

/** Случайный сид мира для новой игры. */
export function randomWorldSeed(): number {
  return Math.floor(Math.random() * 0x7fffffff);
}

// ── Локация ─────────────────────────────────────────────────────────

/** Перейти в локацию (undefined — на глобальную карту). */
export function setCurrentLocation(id: string | undefined): void {
  const g = getGame();
  if (g.currentLocation === id) return;
  g.currentLocation = id;
  gameEvents.emit('locationChanged', id);
  gameEvents.emit('changed', g);
}

/** Изменения локации; пустой создаётся при первом обращении. */
export function locationDiff(id: string): LocationDiff {
  const g = getGame();
  let d = g.locations[id];
  if (!d) {
    d = { containers: {}, killed: [] };
    g.locations[id] = d;
  }
  return d;
}

// ── Флаги ───────────────────────────────────────────────────────────

export function getFlag(name: string): FlagValue | undefined {
  return getGame().flags[name];
}

/** undefined — удалить флаг. */
export function setFlag(name: string, value: FlagValue | undefined): void {
  const flags = getGame().flags;
  if (flags[name] === value) return;
  if (value === undefined) delete flags[name];
  else flags[name] = value;
  gameEvents.emit('flagChanged', { name, value });
}

// ── Репутация ───────────────────────────────────────────────────────

export const REP_MIN = -100;
export const REP_MAX = 100;

export function getRep(faction: string): number {
  return getGame().factions[faction] ?? 0;
}

/** Изменить репутацию, с зажимом в −100..100. Возвращает новое значение. */
export function addRep(faction: string, delta: number): number {
  const g = getGame();
  const v = Math.max(REP_MIN, Math.min(REP_MAX, (g.factions[faction] ?? 0) + delta));
  g.factions[faction] = v;
  gameEvents.emit('changed', g);
  return v;
}

// ── Квесты ──────────────────────────────────────────────────────────

/** Модуль квестов меняет QuestState и сообщает об этом здесь. */
export function notifyQuestChanged(q: QuestState): void {
  gameEvents.emit('questChanged', q);
}

// ── Время ───────────────────────────────────────────────────────────

const DAY_MINUTES = 24 * 60;

/** Продвинуть время; дни переносятся, daysSurvived растёт с ними. */
export function advanceTime(minutes: number): void {
  if (minutes <= 0) return;
  const g = getGame();
  passMinutes(g.player.character, minutes);
  const total = g.time.minute + Math.floor(minutes);
  const days = Math.floor(total / DAY_MINUTES);
  g.time.minute = total % DAY_MINUTES;
  if (days > 0) {
    g.time.day += days;
    g.stats.daysSurvived += days;
  }
  gameEvents.emit('changed', g);
}
