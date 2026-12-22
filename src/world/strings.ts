/** Тексты глобальной карты и переходов между локациями. */
import { t as tr, tRecord, tTable } from '../core/i18n';
import type { Biome } from '../model/gameState';
import type { GameTime } from '../model/gameState';
import type { LocationKind } from '../worldgen/types';

export const BIOME_NAMES: Readonly<Record<Biome, string>> = tRecord({
  wasteland: 'world.biome.wasteland',
  ruins: 'world.biome.ruins',
  radiation: 'world.biome.radiation',
  swamp: 'world.biome.swamp',
  mountains: 'world.biome.mountains',
});

export const KIND_NAMES: Readonly<Record<LocationKind, string>> = tRecord({
  wasteland: 'world.kind.wasteland',
  ruins: 'world.kind.ruins',
  bunker: 'world.kind.bunker',
  cave: 'world.kind.cave',
  camp: 'world.kind.camp',
});

/** Тексты глобальной карты и выхода с локации (ключи world.*). */
export const WORLD_STRINGS = tTable('world', [
  'title',
  'unknown',
  'danger',
  'here',
  'path',
  'cells',
  'hours',
  'noPath',
  'mountains',
  'enter',
  'go',
  'stop',
  'menu',
  'tapHint',
  'traveling',
  'discovered',
  'arrived',
  'menuTitle',
  'menuConfirm',
  'yes',
  'no',
  'visited',
  'notVisited',
  'encounterAmbushTitle',
  'encounterAmbush',
  'encounterTraderTitle',
  'encounterTrader',
  'encounterNothingTitle',
  'encounterNothing',
  'toFight',
  'approach',
  'passBy',
  'lookAround',
  'onward',
  'leaveTitle',
  'leaveConfirm',
  'leave',
  'stay',
  'leaveCombat',
  'exitHint',
  'fled',
  'mapLegendYou',
  'mapLegendLoc',
  'zoneLocked',
  'zoneLockedHint',
  'reserve',
  'reserveHint',
  'fastGo',
] as const);

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** «ДЕНЬ 3 · 14:05». */
export function formatTime(t: GameTime): string {
  return tr('world.time', { day: t.day, time: `${pad2(Math.floor(t.minute / 60))}:${pad2(t.minute % 60)}` });
}

/** «~6 ч» / «~1.5 ч» из минут; меньше часа — «~20 мин». */
export function formatHours(minutes: number): string {
  if (minutes < 60) return tr('world.minutes', { n: Math.round(minutes / 5) * 5 || Math.round(minutes) });
  const h = Math.round((minutes / 60) * 2) / 2;
  return `~${h} ${WORLD_STRINGS.hours}`;
}
