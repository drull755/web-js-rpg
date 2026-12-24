/**
 * Сон (решение 2026-12-21): восстанавливает ОЗ, еда и вода не обязательны.
 * Скорость — 2 + Выносливость/2 ОЗ в час. Спать можно только в локации без живых врагов
 * (проверку регистрирует текущая карта через setRestGate).
 */
import { derivedStats, effectiveAttributes } from '../model/character';
import type { Character } from '../model/types';

/** На сколько часов можно лечь, кроме «до восстановления». */
export const SLEEP_HOURS = [1, 6, 12, 24] as const;
export const MAX_SLEEP_HOURS = 24;

export function healPerHour(c: Character): number {
  return 2 + Math.floor(effectiveAttributes(c).end / 2);
}

/** Сколько часов спать до полного восстановления (0 — здоров), не больше MAX_SLEEP_HOURS. */
export function hoursToHeal(c: Character): number {
  const missing = derivedStats(c).maxHp - c.hp;
  if (missing <= 0) return 0;
  return Math.min(MAX_SLEEP_HOURS, Math.ceil(missing / healPerHour(c)));
}

/** Проспать `hours` часов: восстанавливает ОЗ, возвращает сколько восстановлено. Время двигает вызывающий. */
export function sleepHeal(c: Character, hours: number): number {
  const max = derivedStats(c).maxHp;
  const before = c.hp;
  c.hp = Math.min(max, c.hp + healPerHour(c) * Math.max(0, Math.floor(hours)));
  return c.hp - before;
}

/** Почему нельзя спать — ключ строки i18n: враг рядом (или идёт бой) либо локация ещё не зачищена. */
export type RestBlock = 'pda.sleep.enemies' | 'pda.sleep.uncleared';

/** Спать можно только там, где не осталось ни одного живого врага, даже если игрок его ещё не видел. */
export function restBlockFor(
  engaged: boolean,
  units: Iterable<{ alive: boolean; faction: string; pos: { x: number; y: number } }>,
  visible: (x: number, y: number) => boolean,
): RestBlock | null {
  if (engaged) return 'pda.sleep.enemies';
  let left = false;
  for (const u of units) {
    if (!u.alive || u.faction !== 'hostile') continue;
    if (visible(u.pos.x, u.pos.y)) return 'pda.sleep.enemies';
    left = true;
  }
  return left ? 'pda.sleep.uncleared' : null;
}

/** Проверку ставит активная карта. */
let gate: () => RestBlock | null = () => null;
export function setRestGate(fn: (() => RestBlock | null) | null): void {
  gate = fn ?? (() => null);
}
export function restBlocked(): RestBlock | null {
  return gate();
}
