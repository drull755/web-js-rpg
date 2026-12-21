/**
 * Миграции формата сохранений (spec 11). `migrations[n]` переводит состояние версии n в n+1.
 * При повышении GAME_STATE_VERSION добавьте сюда шаг и тест на него.
 */
import { GAME_STATE_VERSION } from '../model/gameState';
import { t as tr } from '../core/i18n';
import { SaveError } from './schema';

export type RawState = Record<string, unknown>;
export type Migration = (s: RawState) => RawState;

/**
 * v0 → v1: черновые состояния до появления контракта (без version и части разделов) —
 * дописываем недостающие пустые разделы.
 */
const v0to1: Migration = (s) => ({
  ...s,
  locations: s.locations ?? {},
  npcs: s.npcs ?? [],
  quests: s.quests ?? [],
  flags: s.flags ?? {},
  factions: s.factions ?? {},
  stats: s.stats ?? { fights: 0, kills: 0, daysSurvived: 0 },
  time: s.time ?? { day: 1, minute: 480 },
  version: 1,
});

export const migrations: Record<number, Migration> = {
  0: v0to1,
};

/** Довести сырое состояние до `target` по цепочке миграций. Версия без поля = 0. */
export function migrate(
  raw: unknown,
  table: Record<number, Migration> = migrations,
  target: number = GAME_STATE_VERSION,
): RawState {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new SaveError(tr('save.err.noState'));
  }
  let s = raw as RawState;
  let v = typeof s.version === 'number' ? s.version : 0;
  if (!Number.isInteger(v) || v < 0) throw new SaveError(tr('save.err.badVersion', { v }));
  while (v < target) {
    const step = table[v];
    if (!step) throw new SaveError(tr('save.err.noMigration', { v }));
    s = step(s);
    v += 1;
    s.version = v;
  }
  return s;
}
