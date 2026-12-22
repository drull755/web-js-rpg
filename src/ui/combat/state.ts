/**
 * Последнее известное состояние боя для UI (как hudState): пересозданный HUD сразу видит,
 * идёт ли бой, чей ход, очередь и выбранную цель. Без Phaser — покрыто тестами.
 *
 * Модуль же переводит ОД игрока из шины боя в uiEvents('ap'), чтобы сегментный индикатор HUD
 * жил по одному источнику (hudState.ap): в бою — значения, вне боя — null (скрыт).
 */
import type { Creature } from './silhouettes';
import { t, type StringKey } from '../../core/i18n';
import type { AttackPreview, BodyPart } from '../../rules/combat/types';
import {
  combatEvents,
  type CombatOrderEntry,
  type CombatOutcome,
  type CombatTargetInfo,
  type CombatTurnInfo,
} from '../combatEvents';
import { uiEvents } from '../events';
import { getItemDef } from '../../model/content';
import { equippedItem } from '../../model/inventory';
import type { Inventory } from '../../model/types';
import { clip, fmt } from '../format';

export interface CombatUiState {
  active: boolean;
  turn: CombatTurnInfo | null;
  order: CombatOrderEntry[];
  ap: { ap: number; maxAp: number } | null;
  /** Можно ли сейчас сбежать (кнопка «БЕЖАТЬ»). */
  canFlee: boolean;
  target: CombatTargetInfo | null;
  /** Последний раунд текущего (или только что закончившегося) боя. */
  round: number;
  /** Статистика за игру — для экрана смерти. */
  stats: { fights: number; rounds: number };
  lastOutcome: { outcome: CombatOutcome; xp: number } | null;
}

export function initialCombatState(): CombatUiState {
  return { active: false, turn: null, order: [], ap: null, canFlee: false, target: null, round: 0, stats: { fights: 0, rounds: 0 }, lastOutcome: null };
}

/** События карты, которые меняют состояние UI боя. */
export type CombatUiInput =
  | { type: 'combatMode'; on: boolean }
  | { type: 'turn'; info: CombatTurnInfo }
  | { type: 'order'; order: CombatOrderEntry[] }
  | { type: 'playerAp'; ap: number; maxAp: number; canFlee?: boolean }
  | { type: 'targetSelected'; target: CombatTargetInfo | null }
  | { type: 'combatEnd'; outcome: CombatOutcome; xp: number };

/** Чистый переход состояния (мутирует и возвращает `s`). */
export function applyCombatInput(s: CombatUiState, e: CombatUiInput): CombatUiState {
  switch (e.type) {
    case 'combatMode':
      if (e.on && !s.active) {
        s.stats.fights += 1;
        s.round = 0;
        s.lastOutcome = null;
      }
      s.active = e.on;
      if (!e.on) {
        s.turn = null;
        s.order = [];
        s.ap = null;
        s.target = null;
      }
      break;
    case 'turn':
      if (e.info.round > s.round) {
        s.stats.rounds += e.info.round - s.round;
        s.round = e.info.round;
      }
      s.turn = e.info;
      // цель выбирают только в свой ход: в чужой панель атаки закрывается
      if (!e.info.isPlayer) s.target = null;
      break;
    case 'order':
      s.order = e.order;
      break;
    case 'playerAp':
      s.ap = { ap: e.ap, maxAp: e.maxAp };
      s.canFlee = e.canFlee ?? false;
      break;
    case 'targetSelected':
      s.target = e.target;
      break;
    case 'combatEnd':
      s.lastOutcome = { outcome: e.outcome, xp: e.xp };
      s.target = null;
      break;
  }
  return s;
}

/** Ход игрока: кнопки боя активны. До первого `turn` считаем, что ход не наш. */
export function isPlayerTurn(s: CombatUiState): boolean {
  return s.active && s.turn?.isPlayer === true;
}

export const combatUi: CombatUiState = initialCombatState();

combatEvents.on('combatMode', (on) => {
  applyCombatInput(combatUi, { type: 'combatMode', on });
  if (!on) uiEvents.emit('ap', null);
});
combatEvents.on('turn', (info) => applyCombatInput(combatUi, { type: 'turn', info }));
combatEvents.on('order', (order) => applyCombatInput(combatUi, { type: 'order', order }));
combatEvents.on('playerAp', ({ ap, maxAp, canFlee }) => {
  applyCombatInput(combatUi, { type: 'playerAp', ap, maxAp, canFlee });
  uiEvents.emit('ap', { current: ap, max: maxAp });
});
combatEvents.on('targetSelected', (target) => applyCombatInput(combatUi, { type: 'targetSelected', target }));
combatEvents.on('combatEnd', ({ outcome, xp }) => applyCombatInput(combatUi, { type: 'combatEnd', outcome, xp }));

// ── Подписи ────────────────────────────────────────────────────────

const COVER_KEYS: Record<AttackPreview['cover'], StringKey> = {
  0: 'combat.cover.none',
  1: 'combat.cover.half',
  2: 'combat.cover.full',
};

/** «УКРЫТИЕ: ПОЛОВИННОЕ». */
export function coverLine(cover: AttackPreview['cover']): string {
  return fmt(t('combat.cover'), { cover: t(COVER_KEYS[cover]) });
}

/** «УРОН 3–8» (одно число, если min = max). */
export function damageLine(d: AttackPreview['expectedDamage']): string {
  return fmt(t('combat.damage'), { dmg: d.min === d.max ? String(d.min) : `${d.min}–${d.max}` });
}

/** Шанс 5..95 → «67%». Нецелое округляем, мусор прижимаем к 0..100. */
export function chanceText(chance: number): string {
  const v = Number.isFinite(chance) ? Math.round(Math.min(100, Math.max(0, chance))) : 0;
  return `${v}%`;
}

/** Итог боя для плашки, `null` — плашку не показывать (смерть ведёт на экран смерти). */
export function outcomeText(outcome: CombatOutcome, xp: number): string | null {
  if (outcome === 'victory') return xp > 0 ? fmt(t('combat.end.victoryXp'), { xp }) : t('combat.end.victory');
  if (outcome === 'fled') return t('combat.end.fled');
  return null;
}

type PartKeys = Record<BodyPart, StringKey>;
const HUMAN_PARTS: PartKeys = {
  head: 'combat.part.head', eyes: 'combat.part.eyes', torso: 'combat.part.torso',
  leftArm: 'combat.part.leftArm', rightArm: 'combat.part.rightArm', leftLeg: 'combat.part.leftLeg', rightLeg: 'combat.part.rightLeg',
};
const PAW_PARTS: PartKeys = {
  head: 'combat.part.head', eyes: 'combat.part.eyes', torso: 'combat.part.body',
  leftArm: 'combat.part.beast.leftArm', rightArm: 'combat.part.beast.rightArm', leftLeg: 'combat.part.beast.leftLeg', rightLeg: 'combat.part.beast.rightLeg',
};
const ROBOT_PARTS: PartKeys = {
  head: 'combat.part.head', eyes: 'combat.part.sensors', torso: 'combat.part.hull',
  leftArm: 'combat.part.robot.leftArm', rightArm: 'combat.part.robot.rightArm', leftLeg: 'combat.part.robot.leftLeg', rightLeg: 'combat.part.robot.rightLeg',
};
const DRONE_PARTS: PartKeys = {
  head: 'combat.part.antenna', eyes: 'combat.part.camera', torso: 'combat.part.hull',
  leftArm: 'combat.part.drone.leftArm', rightArm: 'combat.part.drone.rightArm', leftLeg: 'combat.part.drone.leftLeg', rightLeg: 'combat.part.drone.rightLeg',
};
const TURRET_PARTS: PartKeys = {
  head: 'combat.part.dome', eyes: 'combat.part.scope', torso: 'combat.part.hull',
  leftArm: 'combat.part.turret.leftArm', rightArm: 'combat.part.turret.rightArm', leftLeg: 'combat.part.turret.leftLeg', rightLeg: 'combat.part.turret.rightLeg',
};
const WORM_PARTS: PartKeys = {
  head: 'combat.part.head', eyes: 'combat.part.eyes', torso: 'combat.part.body',
  leftArm: 'combat.part.worm.leftArm', rightArm: 'combat.part.worm.rightArm', leftLeg: 'combat.part.worm.leftLeg', rightLeg: 'combat.part.worm.rightLeg',
};
const BLOB_PARTS: PartKeys = {
  head: 'combat.part.head', eyes: 'combat.part.eyes', torso: 'combat.part.body',
  leftArm: 'combat.part.blob.leftArm', rightArm: 'combat.part.blob.rightArm', leftLeg: 'combat.part.blob.leftLeg', rightLeg: 'combat.part.blob.rightLeg',
};
const SWARM_PARTS: PartKeys = {
  head: 'combat.part.swarm.head', eyes: 'combat.part.swarm.eyes', torso: 'combat.part.swarm.torso',
  leftArm: 'combat.part.swarm.leftArm', rightArm: 'combat.part.swarm.rightArm', leftLeg: 'combat.part.swarm.leftLeg', rightLeg: 'combat.part.swarm.rightLeg',
};

const PART_KEYS: Record<Creature, PartKeys> = {
  human: HUMAN_PARTS, brute: HUMAN_PARTS,
  beast: PAW_PARTS, rat: PAW_PARTS, bug: PAW_PARTS, spider: PAW_PARTS, scorpion: PAW_PARTS, lizard: PAW_PARTS,
  worm: WORM_PARTS, blob: BLOB_PARTS, swarm: SWARM_PARTS,
  robot: ROBOT_PARTS, mech: ROBOT_PARTS, drone: DRONE_PARTS, turret: TURRET_PARTS,
};

export function partName(part: BodyPart, creature: Creature): string {
  return t(PART_KEYS[creature][part]);
}

/** Подпись кнопки части тела: «ГОЛОВА 45%». */
export function partLabel(part: BodyPart, creature: Creature, chance: number): string {
  return `${partName(part, creature)} ${chanceText(chance)}`;
}

/** Новая игра или выход в меню после смерти: забыть бой и статистику прошлого персонажа. */
export function resetCombatUi(): void {
  Object.assign(combatUi, initialCombatState());
  uiEvents.emit('ap', null);
}

const BELT_SLOTS = ['belt1', 'belt2', 'belt3'] as const;

/** Подпись слота пояса: имя в ширину слота и количество второй строкой. Пустой слот — «ПУСТО». */
export function beltLabel(inv: Inventory | undefined, slot: number, chars: number): { text: string; empty: boolean } {
  const st = inv ? equippedItem(inv, BELT_SLOTS[slot] ?? 'belt1') : undefined;
  if (!st) return { text: t('combat.belt.empty'), empty: true };
  const name = clip(getItemDef(st.defId).name.toUpperCase(), Math.max(3, chars));
  return { text: st.count > 1 ? `${name}\n${fmt(t('combat.belt.count'), { n: st.count })}` : name, empty: false };
}

