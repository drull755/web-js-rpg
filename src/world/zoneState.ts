/**
 * Открытие зон глав (docs/story/chapters.md §7.3) поверх GameState. Чистый TS, без Phaser.
 *
 * - Зона без `unlockFlag` (zone_ch1) открыта с начала. Остальные закрыты, пока не выставлен флаг
 *   `ch{N-1}_done`: клетки закрытой зоны чёрные и непроходимы (`lockedCellMask` → findWorldPath),
 *   её локации нельзя заметить.
 * - Флаг появился (gameEvents.flagChanged) → `unlockZone`: туман над прямоугольником снят, локации
 *   с `revealedOnUnlock` видны, в лог — «Открыта зона: …», карта мира получает событие `opened`
 *   (анимация тумана и камера к зоне). Остальные локации главы открывает `reveal_<id>` (src/world/story.ts).
 * - `ch1_done` ставится вместе с `act1_done` (и для старых сохранений при загрузке).
 * - При входе в локацию зоны — погода зоны (src/rules/weather.ts) и флаг `zone_chN_seen`.
 */
import { t } from '../core/i18n';
import { EventBus } from '../core/events';
import { setSwamp } from '../model/effects';
import { gameEvents, getGame, hasGame, setFlag } from '../model/game';
import type { GameState, LocationDef, WorldMap } from '../model/gameState';
import { setWeather } from '../rules/weather';
import { log } from '../ui/events';
import { evalFlagExpr } from '../worldgen/spawn';
import { cellIndex } from './grid';
import { locName } from './names';
import { revealLocation } from './story';
import {
  ZONE_MAP_H,
  ZONE_MAP_W,
  ZONES,
  storyLocationSpec,
  zoneAtCell,
  zoneOfStoryLocation,
  zoneOpenFlag,
  zoneSeenFlag,
  type ZoneDef,
} from './zones';

type Flags = GameState['flags'];

/** Мир разбит на зоны (96×64). Старые миры до встраивания — без зон. */
export const hasZones = (w: Pick<WorldMap, 'width' | 'height'>): boolean => w.width === ZONE_MAP_W && w.height === ZONE_MAP_H;

export function isZoneUnlocked(flags: Flags, z: ZoneDef): boolean {
  return !z.unlockFlag || !!flags[z.unlockFlag];
}

/** Зона локации: сюжетная локация главы — её зона (для гл. 8 — слой), иначе — по клетке. */
export function locationZone(w: WorldMap, def: Pick<LocationDef, 'id' | 'wx' | 'wy'>): ZoneDef | undefined {
  return zoneOfStoryLocation(def.id) ?? (hasZones(w) ? zoneAtCell(def.wx, def.wy) : undefined);
}

/** Зона клетки (только зоны с прямоугольником). */
export function cellZone(w: WorldMap, x: number, y: number): ZoneDef | undefined {
  return hasZones(w) ? zoneAtCell(x, y) : undefined;
}

/** Клетка закрыта: зона главы ещё не открыта или это резерв вне зон (закрыт до глав 11+). */
export function isCellLocked(w: WorldMap, flags: Flags, x: number, y: number): boolean {
  if (!hasZones(w)) return false;
  const z = zoneAtCell(x, y);
  return !z || !isZoneUnlocked(flags, z);
}

/** Резерв вне зон: закрыт «стеной гор» всегда; на карте чёрный, как и закрытые зоны. */
export const LOCKED_ZONE = 1;
export const LOCKED_RESERVE = 2;

/** Локация в ещё закрытой зоне (её нельзя заметить и в неё нельзя войти). */
export function isLocationLocked(w: WorldMap, flags: Flags, def: Pick<LocationDef, 'id' | 'wx' | 'wy'>): boolean {
  const z = locationZone(w, def);
  return !!z && !isZoneUnlocked(flags, z);
}

/** Маска закрытых клеток (1 — нельзя идти) или undefined, если закрытых нет. */
export function lockedCellMask(w: WorldMap, flags: Flags): Uint8Array | undefined {
  if (!hasZones(w)) return undefined;
  const mask = new Uint8Array(w.width * w.height).fill(LOCKED_RESERVE);
  for (const z of ZONES) {
    if (!z.rect) continue;
    const v = isZoneUnlocked(flags, z) ? 0 : LOCKED_ZONE;
    for (let y = z.rect.y; y < z.rect.y + z.rect.h; y++) mask.fill(v, y * w.width + z.rect.x, y * w.width + z.rect.x + z.rect.w);
  }
  return mask;
}

/** События для сцены карты мира. */
export const zoneEvents = new EventBus<{ opened: ZoneDef }>();

/** Зона, открытая, пока карта мира была закрыта: сцена покажет её при входе. */
let pendingFocus: ZoneDef | undefined;

/** Забрать зону, к которой надо подвинуть камеру (один раз). */
export function takeZoneFocus(): ZoneDef | undefined {
  const z = pendingFocus;
  pendingFocus = undefined;
  return z;
}

/** Название зоны на текущем языке. */
export const zoneName = (z: ZoneDef): string => locName({ name: z.name });

/**
 * Применить открытие зоны: снять туман с прямоугольника, показать локации `revealedOnUnlock`,
 * поставить `zone_chN_open`. Возвращает false, если уже применено или мир без зон.
 */
export function unlockZone(game: GameState, z: ZoneDef): boolean {
  const w = game.world;
  if (!hasZones(w) || game.flags[zoneOpenFlag(z.id)]) return false;
  if (z.rect) {
    for (let y = z.rect.y; y < z.rect.y + z.rect.h; y++) {
      for (let x = z.rect.x; x < z.rect.x + z.rect.w; x++) w.cells[cellIndex(w, x, y)]!.revealed = true;
    }
  }
  for (const l of z.storyLocations) if (l.revealedOnUnlock) revealLocation(w, l.id);
  game.flags[zoneOpenFlag(z.id)] = true;
  return true;
}

function announce(z: ZoneDef): void {
  log(t('world.zoneOpened', { name: zoneName(z) }));
  pendingFocus = z;
  zoneEvents.emit('opened', z);
}

/**
 * Привести состояние в порядок (после загрузки или флагов, выставленных до подписки):
 * `act1_done` → `ch1_done`, зоны с выставленным флагом — открыты. Возвращает открытые сейчас.
 */
export function syncZones(game: GameState, opts: { announce?: boolean } = {}): ZoneDef[] {
  if (game.flags['act1_done'] && !game.flags['ch1_done']) game.flags['ch1_done'] = true;
  const out: ZoneDef[] = [];
  for (const z of ZONES) {
    if (z.unlockFlag && isZoneUnlocked(game.flags, z) && unlockZone(game, z)) {
      out.push(z);
      if (opts.announce) announce(z);
    } else if (z.unlockFlag && isZoneUnlocked(game.flags, z)) {
      // зона открыта раньше, а её входную локацию добавили в zones.json позже (upgradeWorld дописал её в мир)
      for (const l of z.storyLocations) if (l.revealedOnUnlock) revealLocation(game.world, l.id);
    }
  }
  return out;
}

/** Погода и флаг «был в зоне» для текущей локации. */
export function applyLocationZone(game: GameState, id: string | undefined): void {
  const def = id ? game.world.locations[id] : undefined;
  const z = def ? locationZone(game.world, def) : undefined;
  setSwamp(def ? game.world.cells[cellIndex(game.world, def.wx, def.wy)]?.biome === 'swamp' : false);
  const own = id ? storyLocationSpec(id)?.weather : undefined;
  const zoneWeather = z && (!z.weatherWhen || evalFlagExpr(z.weatherWhen, game.flags)) ? z.weather : null;
  setWeather(own !== undefined ? own : zoneWeather);
  if (z && !game.flags[zoneSeenFlag(z.id)]) setFlag(zoneSeenFlag(z.id), true);
}

let off: (() => void) | undefined;

/** Подписки движка зон (один раз за жизнь приложения). */
export function installZones(): void {
  if (off) return;
  const offFlag = gameEvents.on('flagChanged', ({ name, value }) => {
    if (!value || !hasGame()) return;
    const g = getGame();
    if (name === 'act1_done' && !g.flags['ch1_done']) {
      setFlag('ch1_done', true);
      return;
    }
    for (const z of ZONES) if (z.unlockFlag === name && unlockZone(g, z)) announce(z);
  });
  const offLoc = gameEvents.on('locationChanged', (id) => {
    if (hasGame()) applyLocationZone(getGame(), id);
  });
  off = () => {
    offFlag();
    offLoc();
  };
}

/** Для тестов: снять подписки. */
export function uninstallZones(): void {
  off?.();
  off = undefined;
  pendingFocus = undefined;
}
