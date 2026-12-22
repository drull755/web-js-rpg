/**
 * Адаптер карты к движку боя (src/rules/combat) и ИИ (src/ai). Все вызовы правил из сцены — здесь,
 * чтобы контроллер боя не зависел от точных сигнатур модулей других сессий.
 */
import { t as tr } from '../../core/i18n';
import type { Rng } from '../../core/rng';
import { addXp, effectiveAttributes, skillValue } from '../../model/character';
import { getGame, hasGame } from '../../model/game';
import { applyHpMod } from '../../world/storyForces';
import type { ContainerState, PlayerState } from '../../model/types';
import { decideAction } from '../../ai';
import { applyAction, currentCombatant as engineCurrent, endCombatRewards, fleeAllowed, startCombat } from '../../rules/combat/engine';
import { PLAYER_ID as ENGINE_PLAYER_ID, createEnemy, createPlayerCombatant, getEnemyDef } from '../../rules/combat/enemies';
import { combatMapFrom } from '../../rules/combat/map';
import { effectiveSight, moveCost as engineMoveCost, previewAttack, previewThrow, attackOf } from '../../rules/combat/rules';
import { enemySprite } from '../../rules/combat/sprites';
import type { Action, AttackPreview, CombatEvent, CombatMap, CombatState, Combatant, CombatantId } from '../../rules/combat/types';
import { lineOfFire } from '../../rules/los';
import { concealedOutside } from '../../rules/combat/abilities';
import { Rng as RngClass, hashSeed } from '../../core/rng';
import type { MapData, Point } from '../../worldgen/types';
import type { SheetCrop } from './tileset';

export const PLAYER_ID: CombatantId = ENGINE_PLAYER_ID;

/** Труп-контейнер от движка (снаряжение врага + бросок по его lootTable, items уже заполнен). */
export type CorpseLoot = ContainerState;

export function combatMap(map: MapData): CombatMap {
  return combatMapFrom(map);
}

const spawnRng = new RngClass(hashSeed('spawn-enemies'));

export function enemyFromSpawn(defId: string, pos: Point, idSuffix: string): Combatant {
  const c = createEnemy(defId, pos, spawnRng, idSuffix);
  if (hasGame()) applyHpMod(c, getGame().flags);
  return c;
}

/** Ключ текстуры, кадр в листе и цвет заглушки для врага. */
export function enemySpriteCrop(c: Combatant): { key: string; crop: SheetCrop | undefined; color: string } {
  const sprite = c.sprite ?? (c.enemyDefId ? getEnemyDef(c.enemyDefId).sprite : 'enemy');
  return { key: `map-${sprite}`, crop: enemySprite(sprite), color: c.ai === 'beast' ? '#6a5a40' : '#8a4a3a' };
}

export function playerCombatant(player: PlayerState, pos: Point): Combatant {
  return createPlayerCombatant(player, pos);
}

/** Враг видит клетку: круг радиуса зрения (как FOV) и чистая линия обзора — без броска Скрытности. */
export function canSee(enemy: Combatant, at: Point, map: CombatMap): boolean {
  const r = effectiveSight(enemy);
  const dx = enemy.pos.x - at.x;
  const dy = enemy.pos.y - at.y;
  if (dx * dx + dy * dy > r * r + r) return false;
  return lineOfFire(map, enemy.pos, at).clear;
}

/**
 * Вне боя: заметил ли враг игрока (spec 6.1) — видит его и проигрывает бросок против Скрытности.
 * В движке такой проверки нет (его checkAwareness работает внутри боя), поэтому она здесь.
 * Шанс заметить: 95 % вплотную, падает с расстоянием и Скрытностью, растёт с Восприятием врага, 10..95 %.
 * Бросается на каждом шаге игрока или врага, поэтому подолгу ходить у врага под носом не выйдет.
 */
export function noticeChance(enemy: Combatant, player: Combatant): number {
  const r = Math.max(1, effectiveSight(enemy));
  const d = Math.max(Math.abs(enemy.pos.x - player.pos.x), Math.abs(enemy.pos.y - player.pos.y));
  const stealth = skillValue(player.character, 'stealth');
  const per = effectiveAttributes(enemy.character).per;
  const near = 1 - 0.5 * Math.min(1, d / r);
  const p = near * (1 - stealth / 120) + (per - 5) * 0.04 + (enemy.aware ? 0.3 : 0);
  return Math.max(0.1, Math.min(0.95, p));
}

export function checkAwareness(enemy: Combatant, player: Combatant, map: CombatMap, rng: Rng): boolean {
  if (!enemy.alive || enemy.faction !== 'hostile' || !canSee(enemy, player.pos, map)) return false;
  // Засада и невидимость (§5.10): пока игрок дальше `reveal`, враг ждёт.
  if (concealedOutside(enemy, player.pos)) return false;
  return rng.chance(noticeChance(enemy, player));
}

export function start(
  player: Combatant,
  enemies: Combatant[],
  map: CombatMap,
  rng: Rng,
  surprise: boolean,
): { state: CombatState; events: CombatEvent[] } {
  return startCombat([player, ...enemies], map, rng, { surprise });
}

/** Текущий участник; undefined — очередь пуста (бой фактически окончен). */
export function currentCombatant(s: CombatState): Combatant | undefined {
  return engineCurrent(s);
}

export function apply(s: CombatState, map: CombatMap, action: Action, rng: Rng): CombatEvent[] {
  return applyAction(s, map, rng, action);
}

export function decide(s: CombatState, map: CombatMap, self: Combatant, rng: Rng): Action {
  return decideAction(s, map, self.id, rng);
}

export function preview(s: CombatState, map: CombatMap, attacker: CombatantId, target: CombatantId): AttackPreview {
  return previewAttack(s, map, attacker, target);
}

/** Бросок предмета в клетку: по врагу на ней — как атака, иначе в землю (или установка мины). */
export function previewItemAt(s: CombatState, map: CombatMap, who: CombatantId, itemUid: string, cell: Point): Pick<AttackPreview, 'allowed' | 'reason' | 'apCost' | 'hitChance'> {
  const ground = previewThrow(s, map, who, itemUid, cell);
  const on = Object.values(s.combatants).find((c) => c.alive && c.faction === 'hostile' && !c.hidden && c.pos.x === cell.x && c.pos.y === cell.y);
  if (!on || attackOf(s.combatants[who]!, itemUid)?.traits.placed) return ground;
  return previewAttack(s, map, who, on.id, { itemUid });
}

export function moveCost(s: CombatState, who: CombatantId, path: readonly Point[]): number {
  return engineMoveCost(s, who, path);
}

export function canFlee(s: CombatState, map: CombatMap): { allowed: boolean; reason?: string } {
  return fleeAllowed(s, map) ? { allowed: true } : { allowed: false, reason: tr('combat.log.fleeEdge') };
}

/** Опыт и трупы-контейнеры (по id врага). Лут детерминирован от сида локации и id врага. */
export function rewards(s: CombatState, locationSeed: number, danger: number): { xp: number; corpses: Record<CombatantId, CorpseLoot> } {
  const corpses: Record<CombatantId, CorpseLoot> = {};
  const { xp, containers } = endCombatRewards(s, new RngClass(hashSeed(locationSeed, 'corpses', s.round)), danger);
  for (const c of containers) corpses[c.id.replace(/^corpse:/, '')] = c;
  return { xp, corpses };
}

/** HP игрока из участника боя в модель (character и inventory — общие объекты). */
export function syncPlayer(player: PlayerState, c: Combatant): void {
  player.character.hp = Math.max(0, c.hp);
}

/** Начислить опыт; возвращает число новых уровней. */
export function grantXp(player: PlayerState, xp: number): number {
  return addXp(player.character, xp).levelsGained;
}
