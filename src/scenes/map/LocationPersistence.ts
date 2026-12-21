/**
 * Изменения локации между визитами (spec 4.4): какие контейнеры открывали и что в них осталось,
 * трупы-контейнеры, убитые враги, исследованные клетки и позиция игрока — в LocationDiff
 * (`locationDiff(id)` из src/model/game.ts). Карта и базовые контейнеры восстанавливаются из сида,
 * поверх них накладывается diff. Без Phaser: сцена передаёт снимок и получает восстановленное.
 */
import type { LocationDiff } from '../../model/gameState';
import type { ContainerState } from '../../model/types';
import { decodeBits, encodeBits } from '../../world/bits';
import type { Point } from '../../worldgen/types';

export interface LocationSnapshot {
  containers: readonly ContainerState[];
  /** id убитых врагов этой сцены (spawnKillId). */
  killed: readonly string[];
  /** Маска исследованных клеток (FogOfWar.explored). */
  explored: ArrayLike<number>;
  playerPos: Point;
}

/** id врага из спавна для LocationDiff.killed: `groupId:index` (index — номер в списке спавна локации). */
export const spawnKillId = (groupId: string, index: number): string => `${groupId}:${index}`;

export const isCorpseId = (id: string): boolean => id.startsWith('corpse:');

/** Контейнер стоит сохранять: лут уже сгенерирован (открывали) или это труп. */
export const isChanged = (c: ContainerState): boolean => c.items !== undefined || isCorpseId(c.id);

/** Записать снимок в diff. Убитые объединяются с уже записанными (там могут быть NPC модуля M4). */
export function writeLocationDiff(diff: LocationDiff, snap: LocationSnapshot): void {
  for (const c of snap.containers) if (isChanged(c)) diff.containers[c.id] = structuredClone(c);
  const killed = new Set(diff.killed);
  for (const id of snap.killed) killed.add(id);
  diff.killed = [...killed];
  diff.explored = encodeBits(snap.explored);
  diff.playerPos = { x: snap.playerPos.x, y: snap.playerPos.y };
}

/**
 * Контейнеры локации с учётом diff: базовые по id заменяются сохранёнными (их содержимое),
 * трупы из diff добавляются. Возвращает новый массив, сохранённые состояния копируются.
 */
export function applyContainerDiff(base: readonly ContainerState[], diff: LocationDiff | undefined): ContainerState[] {
  if (!diff) return [...base];
  const saved = diff.containers;
  const out = base.map((c) => (saved[c.id] ? structuredClone(saved[c.id]!) : c));
  const have = new Set(base.map((c) => c.id));
  for (const [id, c] of Object.entries(saved)) if (!have.has(id)) out.push(structuredClone(c));
  return out;
}

export function killedSet(diff: LocationDiff | undefined): Set<string> {
  return new Set(diff?.killed ?? []);
}

/** Исследованные клетки из diff (пустая маска, если не сохранялись). */
export function exploredMask(diff: LocationDiff | undefined, size: number): Uint8Array {
  return decodeBits(diff?.explored, size);
}
