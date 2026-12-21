/**
 * Сон (решение 2026-12-21): восстанавливает ОЗ, еда и вода не обязательны.
 * Скорость — 2 + Выносливость/2 ОЗ в час. Спать нельзя в бою и когда рядом виден враг
 * (проверку регистрирует текущая карта через setRestGate).
 */
import { derivedStats, effectiveAttributes } from '../model/character';
import type { Character } from '../model/types';

export const MAX_SLEEP_HOURS = 12;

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

/** Почему нельзя спать: ключ строки i18n или null. Ставит активная карта. */
let gate: () => 'pda.sleep.enemies' | null = () => null;
export function setRestGate(fn: (() => 'pda.sleep.enemies' | null) | null): void {
  gate = fn ?? (() => null);
}
export function restBlocked(): 'pda.sleep.enemies' | null {
  return gate();
}
