/**
 * Сюжетные места мира (M6, spec 9.4): хаб «Колодец» рядом со стартом и четыре локации акта 1.
 * Хаб открыт с начала; сюжетные локации скрыты, пока сюжет не выставит флаг `reveal_<id>`
 * (`set_flag` из ink → gameEvents.flagChanged). Скрытую локацию нельзя заметить, проходя мимо.
 * Чистый TS, без Phaser.
 */
import { gameEvents, getGame, hasGame } from '../model/game';
import type { GameState, LocationDef, WorldMap } from '../model/gameState';
import type { LocationKind } from '../worldgen/types';
import { cellIndex } from './grid';
import { allZoneStoryLocations, ZONES } from './zones';

export const HUB_ID = 'hub_well';
export const HUB_NAME = 'Колодец';
/** Ручная карта хаба (content/maps/hub_well.json) и её размер. */
export const HUB_MAP = 'hub_well';
export const HUB_SIZE = { w: 64, h: 48 } as const;
/** Хаб — на таком расстоянии (Чебышёв) от старта. */
export const HUB_DIST = { min: 2, max: 4 } as const;

export interface StoryLocationSpec {
  id: string;
  name: string;
  kind: LocationKind;
  /** Расстояние от старта (Чебышёв): ближе — раньше по сюжету. */
  dist: { min: number; max: number };
  /**
   * Опасность локальной карты — по сюжету, а не по клетке мира: иначе первая миссия выпадает
   * с рейдер-боссами и мутантами, а бункер — с опасностью 8–10.
   */
  danger: number;
}

/** Сюжетные локации акта 1. */
export const STORY_LOCATIONS: readonly StoryLocationSpec[] = [
  { id: 'radio_tower', name: 'Радиовышка', kind: 'ruins', dist: { min: 4, max: 8 }, danger: 2 },
  { id: 'order_archive', name: 'Архив Ордена', kind: 'ruins', dist: { min: 5, max: 11 }, danger: 2 },
  { id: 'rust_market', name: 'Ржавый рынок', kind: 'camp', dist: { min: 5, max: 11 }, danger: 2 },
  { id: 'signal_bunker', name: 'Бункер Сигнал', kind: 'bunker', dist: { min: 8, max: 20 }, danger: 3 },
];

export const STORY_LOCATION_IDS: readonly string[] = STORY_LOCATIONS.map((s) => s.id);

/** Жители сюжетных локаций (не ручных карт): встают у входа, как в лагере. */
export const STORY_ROSTERS: Readonly<Record<string, readonly string[]>> = {
  rust_market: ['rust_gunsmith'],
};

/** Мирные сюжетные локации: обычный спавн врагов там не появляется (рынок Ржавых). */
export const PEACEFUL_LOCATIONS: ReadonlySet<string> = new Set([
  'rust_market',
  ...allZoneStoryLocations().filter((l) => l.peaceful).map((l) => l.id),
]);
/** Названия, занятые сюжетом: процедурные локации их не берут. */
export const RESERVED_NAMES: ReadonlySet<string> = new Set([
  HUB_NAME,
  ...STORY_LOCATIONS.map((s) => s.name),
  ...allZoneStoryLocations().map((l) => l.name),
  ...ZONES.map((z) => z.name),
]);

/**
 * Локации, которые открывает только флаг `reveal_<id>`: акт 1 и сюжетные локации глав без
 * `revealedOnUnlock` (те открываются вместе с зоной, src/world/zoneState.ts).
 */
export const REVEAL_BY_FLAG_IDS: readonly string[] = [
  ...STORY_LOCATION_IDS,
  ...allZoneStoryLocations().filter((l) => !l.revealedOnUnlock).map((l) => l.id),
];

/** Флаг, открывающий сюжетную локацию на глобальной карте. */
export const revealFlag = (id: string): string => `reveal_${id}`;

/** Сюжетная локация ещё скрыта: флаг `reveal_<id>` не выставлен. */
export function isHiddenStory(flags: GameState['flags'], def: Pick<LocationDef, 'id' | 'discovered'>): boolean {
  return !def.discovered && REVEAL_BY_FLAG_IDS.includes(def.id) && !flags[revealFlag(def.id)];
}

/** Открыть локацию на карте мира (клетка видна). Возвращает true, если она была скрыта. */
export function revealLocation(world: WorldMap, id: string): boolean {
  const def = world.locations[id];
  if (!def || def.discovered) return false;
  def.discovered = true;
  world.cells[cellIndex(world, def.wx, def.wy)]!.revealed = true;
  return true;
}

/** Открыть сюжетные локации, чьи флаги уже выставлены (после загрузки или set_flag до подписки). */
export function syncStoryReveals(game: GameState): string[] {
  const out: string[] = [];
  for (const id of REVEAL_BY_FLAG_IDS) if (game.flags[revealFlag(id)] && revealLocation(game.world, id)) out.push(id);
  return out;
}

let offReveal: (() => void) | undefined;

/** Подписка на флаги `reveal_<id>` (один раз за жизнь приложения). */
export function installStoryReveals(): void {
  if (offReveal) return;
  const offFlag = gameEvents.on('flagChanged', ({ name, value }) => {
    if (!value || !name.startsWith('reveal_') || !hasGame()) return;
    const id = name.slice('reveal_'.length);
    if (REVEAL_BY_FLAG_IDS.includes(id)) revealLocation(getGame().world, id);
  });
  const offChanged = gameEvents.on('changed', (g) => {
    syncStoryReveals(g);
  });
  offReveal = () => {
    offFlag();
    offChanged();
  };
}

/** Для тестов: снять подписку. */
export function uninstallStoryReveals(): void {
  offReveal?.();
  offReveal = undefined;
}
