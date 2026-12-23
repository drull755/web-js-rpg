/**
 * Путешествие по глобальной карте (spec 4.2): шаг по клетке с тратой времени, открытие тумана
 * и локаций рядом, случайные встречи по опасности клетки и временные локации встреч.
 * Чистый TS, без Phaser; случайность — от сида мира, времени и клетки (воспроизводимо).
 */
import { hashSeed, Rng } from '../core/rng';
import { t } from '../core/i18n';
import { addRadiation, linkGear, radiationLevel, setSwamp } from '../model/effects';
import { advanceTime } from '../model/game';
import type { GameState, LocationDef } from '../model/gameState';
import { log } from '../ui/events';
import { cellIndex, discoverNear, revealAround, stepMinutes, type Cell } from './grid';
import { isHiddenStory } from './story';
import { isLocationLocked } from './zoneState';

export type EncounterType = 'ambush' | 'trader' | 'nothing';

export interface Encounter {
  type: EncounterType;
  /** Опасность клетки, где случилась встреча. */
  danger: number;
}

export interface StepResult {
  minutes: number;
  /** Локации, открытые на этом шаге. */
  discovered: LocationDef[];
  encounter?: Encounter;
}

/** Радиус, в котором игрок замечает локации и открывает туман. */
export const SIGHT_RADIUS = 1;
/** Облучение за клетку радиоактивных земель. */
export const RAD_PER_CELL = 2;
/** Размер временной локации встречи. */
export const ENCOUNTER_SIZE = 40;
export const ENCOUNTER_PREFIX = 'encounter:';
const ENCOUNTER_SEQ_FLAG = 'world.encounterSeq';

/**
 * Шанс встречи на клетку: 2 % на опасности 0, +0.6 % за уровень (8 % на 10). Дорога между соседними хабами
 * (15–35 клеток) занимает несколько часов, и за неё выходит в среднем одна-две встречи, а не четыре-шесть.
 */
export function encounterChance(danger: number): number {
  return 0.02 + Math.max(0, Math.min(10, danger)) * 0.006;
}

/** Какая встреча: засада вероятнее на опасных клетках. */
export function encounterType(rng: Rng, danger: number): EncounterType {
  const ambush = 0.3 + Math.max(0, Math.min(10, danger)) * 0.05;
  const r = rng.next();
  if (r < ambush) return 'ambush';
  if (r < ambush + 0.25) return 'trader';
  return 'nothing';
}

/** Встреча при входе в клетку или undefined. Детерминирована сидом мира, временем и клеткой. */
export function rollEncounter(game: GameState, at: Cell, danger: number): Encounter | undefined {
  const rng = new Rng(hashSeed(game.worldSeed, 'encounter', game.time.day, game.time.minute, at.x, at.y));
  if (!rng.chance(encounterChance(danger))) return undefined;
  return { type: encounterType(rng, danger), danger };
}

function irradiate(game: GameState): void {
  const c = game.player.character;
  linkGear(c, game.player.inventory);
  const before = radiationLevel(c);
  addRadiation(c, RAD_PER_CELL);
  if (radiationLevel(c) > before) log(t('map.radiation'));
}

/** Шаг в соседнюю клетку: время, туман, открытие локаций и бросок встречи. */
export function travelStep(game: GameState, to: Cell, opts: { encounters?: boolean } = {}): StepResult {
  const w = game.world;
  const minutes = stepMinutes(w, { x: w.px, y: w.py }, to);
  w.px = to.x;
  w.py = to.y;
  revealAround(w, to.x, to.y, SIGHT_RADIUS);
  const discovered = discoverNear(w, to.x, to.y, SIGHT_RADIUS, (d) => isHiddenStory(game.flags, d) || isLocationLocked(w, game.flags, d));
  advanceTime(minutes);
  const cell = w.cells[cellIndex(w, to.x, to.y)]!;
  // Радиоактивные земли понемногу облучают (защита — йод, костюм РХБЗ), болото включает бонусы костюма.
  if (cell.biome === 'radiation') irradiate(game);
  setSwamp(cell.biome === 'swamp');
  // В клетке с локацией встреч нет: там своя карта.
  const encounter = opts.encounters !== false && !cell.locationId ? rollEncounter(game, to, cell.danger) : undefined;
  return { minutes, discovered, encounter };
}

export const isEncounterId = (id: string | undefined): boolean => !!id && id.startsWith(ENCOUNTER_PREFIX);

/**
 * Временная локация встречи `encounter:<n>`: пустошь 40×40 с опасностью клетки. Её описание кладётся
 * в world.locations (чтобы «Продолжить» после автосохранения нашёл карту), к клетке не привязано
 * и удаляется при уходе (removeEncounter), diff не сохраняется.
 */
export function createEncounterLocation(game: GameState, enc: Encounter): LocationDef {
  const n = (Number(game.flags[ENCOUNTER_SEQ_FLAG]) || 0) + 1;
  game.flags[ENCOUNTER_SEQ_FLAG] = n;
  // Торговец один на все встречи: запись о прошлой стоянке не дала бы ему встать на новой.
  dropEncounterNpcs(game);
  const w = game.world;
  const id = `${ENCOUNTER_PREFIX}${n}`;
  const danger = enc.type === 'trader' ? Math.max(0, enc.danger - 2) : enc.danger;
  const def: LocationDef = {
    id,
    name: enc.type === 'ambush' ? 'Засада' : enc.type === 'trader' ? 'Стоянка торговца' : 'Пустошь',
    wx: w.px,
    wy: w.py,
    kind: 'wasteland',
    width: ENCOUNTER_SIZE,
    height: ENCOUNTER_SIZE,
    danger,
    seed: hashSeed(game.worldSeed, 'encounter-map', n),
    discovered: true,
    visited: false,
  };
  // Торговец — NPC (M4): POI для генератора/модуля NPC; пока он не умеет — просто хранится.
  if (enc.type === 'trader') def.pois = [{ id: 'road_trader', type: 'npc', npcId: 'road_trader' }];
  w.locations[id] = def;
  return def;
}

/** Убрать временную локацию встречи и её изменения. */
export function removeEncounter(game: GameState, id: string): void {
  if (!isEncounterId(id)) return;
  delete game.world.locations[id];
  delete game.locations[id];
  dropEncounterNpcs(game);
}

/** Временные локации удаляются — их жители не должны оставаться в GameState.npcs. */
function dropEncounterNpcs(game: GameState): void {
  game.npcs = game.npcs.filter((p) => !isEncounterId(p.locationId));
}
