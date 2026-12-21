/**
 * Взлом замков (навык Взлом, spec 5). Чистый TS, без Phaser.
 *
 * Шанс = 50 + навык − сложность, в пределах 5..95; если навык выше сложности на 30 и больше —
 * открывается без броска. Попытка одна на текущее значение навыка: после неудачи замок ждёт,
 * пока Взлом вырастет (иначе навык ничего бы не решал — игрок просто тапал бы до успеха).
 * Ключ из инвентаря открывает всегда. Бросок детерминирован от сида локации, id ящика и навыка.
 */
import { hashSeed, Rng } from '../core/rng';

export const LOCKPICK_AUTO_MARGIN = 30;
/** Игровые минуты на попытку. */
export const LOCKPICK_MINUTES = 5;

export function lockpickChance(skill: number, difficulty: number): number {
  if (skill - difficulty >= LOCKPICK_AUTO_MARGIN) return 100;
  return Math.max(5, Math.min(95, Math.round(50 + skill - difficulty)));
}

export type LockpickResult =
  | { kind: 'key' }
  | { kind: 'opened'; chance: number }
  | { kind: 'failed'; chance: number }
  /** Уже пробовали с этим (или большим) навыком — ждать роста навыка. */
  | { kind: 'retryLater'; chance: number };

export interface LockState {
  difficulty: number;
  keyId?: string;
  /** Значение навыка при последней неудачной попытке. */
  failedAt?: number;
}

export function attemptLockpick(
  lock: LockState,
  skill: number,
  hasKey: (id: string) => boolean,
  seed: { location: number; container: string },
): LockpickResult {
  if (lock.keyId && hasKey(lock.keyId)) return { kind: 'key' };
  const chance = lockpickChance(skill, lock.difficulty);
  if (lock.failedAt !== undefined && skill <= lock.failedAt && chance < 100) return { kind: 'retryLater', chance };
  const roll = new Rng(hashSeed(seed.location, 'lockpick', seed.container, skill)).int(1, 100);
  if (roll <= chance) return { kind: 'opened', chance };
  lock.failedAt = skill;
  return { kind: 'failed', chance };
}
