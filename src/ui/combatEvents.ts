/**
 * Шина событий между картой (LocalMapScene, режим боя) и UI боя (HUD, панель атаки, экран смерти).
 * Карта владеет состоянием боя и движком; UI только показывает то, что пришло, и шлёт намерения игрока.
 */
import type { Creature } from './combat/silhouettes';
import { EventBus } from '../core/events';
import type { AttackPreview, BodyPart, CombatantId } from '../rules/combat/types';

export interface CombatOrderEntry {
  id: CombatantId;
  name: string;
  hp: number;
  maxHp: number;
  isPlayer: boolean;
  /** Ходит сейчас. */
  current: boolean;
}

export interface CombatTurnInfo {
  who: CombatantId;
  isPlayer: boolean;
  round: number;
}

export interface CombatTargetInfo {
  targetId: CombatantId;
  name: string;
  /** Текущие и максимальные ОЗ цели — для карточки цели. */
  hp: number;
  maxHp: number;
  preview: AttackPreview;
  /** Силуэт для прицельного выстрела (creatureFor); нет — человек. */
  creature?: Creature;
  /** Можно «Оглушить» (§5.10 nonLethal): цель не убивается, а падает без сознания. */
  canStun?: boolean;
}

export type CombatOutcome = 'victory' | 'fled' | 'defeat';

export type CombatEvents = {
  // ---- Карта → UI ----
  /** Вход в бой (true) и выход из него (false). */
  combatMode: boolean;
  /** Начался ход участника. */
  turn: CombatTurnInfo;
  /** Очередь ходов (по инициативе), живые участники. */
  order: CombatOrderEntry[];
  /** ОД игрока; canFlee — можно ли сейчас сбежать (игрок у края карты или выхода). */
  playerAp: { ap: number; maxAp: number; canFlee?: boolean };
  /** Выбрана цель (панель атаки) или выбор снят (null). */
  targetSelected: CombatTargetInfo | null;
  /** Бой закончился. */
  combatEnd: { outcome: CombatOutcome; xp: number };
  /** Игрок погиб — UI показывает экран смерти. */
  playerDied: void;

  // ---- UI → карта ----
  /** Атаковать выбранную цель. */
  attack: { aimed?: BodyPart; burst?: boolean; stun?: boolean };
  endTurn: void;
  reload: void;
  switchWeapon: void;
  crouch: void;
  /** Использовать предмет из слота пояса (индекс слота). */
  useBelt: number;
  flee: void;
  cancelTarget: void;
};

export const combatEvents = new EventBus<CombatEvents>();
