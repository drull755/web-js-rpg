/**
 * Быстрый переход между открытыми хабами глав (docs/story/chapters.md §7.3 п. 6): из хаба в другой
 * открытый хаб по кратчайшему пути через открытые зоны. Время тратится как при обычном пути, туман
 * по дороге рассеивается, но случайных встреч нет. Чистый TS, без Phaser.
 */
import type { GameState, LocationDef } from '../model/gameState';
import { findWorldPath, locationAt, pathMinutes, type Cell } from './grid';
import { isHiddenStory } from './story';
import { travelStep } from './travel';
import { isLocationLocked, lockedCellMask } from './zoneState';

/** Хабы глав (гл. 8 своего хаба не имеет — это возвращение в Колодец). */
export const FAST_TRAVEL_HUBS: readonly string[] = [
  'hub_well',
  'ch2_listeners_camp',
  'ch3_hook_market',
  'ch4_woken_village',
  'ch5_drifter_camp',
  'ch6_scriptorium',
  'ch7_sapper_camp',
  'ch9_council_camp',
];

/** Причалы, которые становятся хабами по флагу: переправа Якова (гл. 4, побочка «Плоскодонка»). */
const FLAG_HUBS: Readonly<Record<string, string>> = { ch4_ferry_landing: 'ch4_ferry_open' };

const isHub = (flags: GameState['flags'], id: string): boolean => FAST_TRAVEL_HUBS.includes(id) || (!!FLAG_HUBS[id] && !!flags[FLAG_HUBS[id]!]);

/** Хаб открыт для перехода: известен на карте, не скрыт сюжетом и его зона открыта. */
export function isHubOpen(game: GameState, def: LocationDef | undefined): def is LocationDef {
  return !!def && isHub(game.flags, def.id) && def.discovered && !isHiddenStory(game.flags, def) && !isLocationLocked(game.world, game.flags, def);
}

/** Хаб, в клетке которого стоит игрок (откуда можно быстро уйти), или undefined. */
export function currentHub(game: GameState): LocationDef | undefined {
  const w = game.world;
  const here = locationAt(w, w.px, w.py);
  return isHubOpen(game, here) ? here : undefined;
}

/** Путь быстрого перехода в хаб `toId` (без стартовой клетки) или null, если переход невозможен. */
export function fastTravelPath(game: GameState, toId: string): Cell[] | null {
  const w = game.world;
  const from = currentHub(game);
  const to = w.locations[toId];
  if (!from || !isHubOpen(game, to) || from.id === to.id) return null;
  const path = findWorldPath(w, { x: w.px, y: w.py }, { x: to.wx, y: to.wy }, lockedCellMask(w, game.flags));
  return path && path.length > 0 ? path : null;
}

/** Сколько игровых минут займёт быстрый переход (null — нельзя). */
export function fastTravelMinutes(game: GameState, toId: string): number | null {
  const path = fastTravelPath(game, toId);
  return path ? pathMinutes(game.world, { x: game.world.px, y: game.world.py }, path) : null;
}

export interface FastTravelResult {
  minutes: number;
  /** Локации, замеченные по дороге. */
  discovered: LocationDef[];
}

/** Перейти в хаб `toId`: шаги по пути без встреч. null — переход невозможен, ничего не изменилось. */
export function fastTravel(game: GameState, toId: string): FastTravelResult | null {
  const path = fastTravelPath(game, toId);
  if (!path) return null;
  let minutes = 0;
  const discovered: LocationDef[] = [];
  for (const c of path) {
    const res = travelStep(game, c, { encounters: false });
    minutes += res.minutes;
    discovered.push(...res.discovered);
  }
  return { minutes, discovered };
}
