/**
 * Профили поведения (spec 6.6): веса функций полезности. Все оценки ИИ — в «очках HP»:
 * ожидаемый нанесённый урон, ожидаемый полученный урон, вылеченное здоровье, плюс позиционные
 * поправки, переведённые в ту же шкалу.
 */
import type { AiProfile } from '../rules/combat/types';

export interface ProfileWeights {
  /** Множитель ожидаемого нанесённого урона. */
  attack: number;
  /** Неприятие ожидаемого урона по себе на клетке (укрытие, дистанция до угроз). */
  danger: number;
  /** Штраф за каждую клетку пути сверх желаемой дистанции до ближайшего врага. */
  approach: number;
  /** Штраф за клетку вне полосы эффективной дальности своего оружия. */
  keepRange: number;
  /** Желаемая дистанция как доля дальности оружия (для стрелков). */
  rangeFraction: number;
  /** Лечить себя, когда HP ниже этой доли. */
  healSelfBelow: number;
  /** Вес лечения союзников (0 — не лечит). */
  healAlly: number;
  /** Переход в режим бегства при HP ниже этой доли (0 — никогда). */
  fleeBelow: number;
  /** Бежать, если все союзники погибли. */
  fleeWhenAlone: boolean;
  /** Только ближний бой (или естественная атака), без предметов. */
  meleeOnly: boolean;
  /** Вес гранат. */
  grenade: number;
  /** Держаться не ближе этой дистанции к врагам (support). */
  backline: number;
  /** Ценность неиспользованного ОД (уклонение, spec 6.2) за очко, максимум 2 очка. */
  dodgeValue: number;
  /** Пригибается под огнём стрелков, если стоять всё равно придётся. */
  crouch: boolean;
}

export const PROFILES: Record<AiProfile, ProfileWeights> = {
  aggressive: {
    attack: 1.25, danger: 0.3, approach: 0.7, keepRange: 0, rangeFraction: 0.5,
    healSelfBelow: 0.25, healAlly: 0, fleeBelow: 0, fleeWhenAlone: false, meleeOnly: false,
    grenade: 1.0, backline: 0, dodgeValue: 0.1, crouch: false,
  },
  tactical: {
    attack: 1.0, danger: 1.5, approach: 0.25, keepRange: 0.5, rangeFraction: 0.75,
    healSelfBelow: 0.45, healAlly: 0.3, fleeBelow: 0, fleeWhenAlone: false, meleeOnly: false,
    grenade: 1.2, backline: 0, dodgeValue: 0.4, crouch: true,
  },
  coward: {
    attack: 0.8, danger: 2.0, approach: 0.1, keepRange: 0.4, rangeFraction: 1,
    healSelfBelow: 0.5, healAlly: 0, fleeBelow: 0.3, fleeWhenAlone: true, meleeOnly: false,
    grenade: 0.8, backline: 4, dodgeValue: 0.5, crouch: false,
  },
  beast: {
    attack: 1.3, danger: 0.1, approach: 1.0, keepRange: 0, rangeFraction: 0,
    healSelfBelow: 0, healAlly: 0, fleeBelow: 0, fleeWhenAlone: false, meleeOnly: true,
    grenade: 0, backline: 0, dodgeValue: 0, crouch: false,
  },
  support: {
    attack: 0.6, danger: 1.4, approach: 0.1, keepRange: 0.2, rangeFraction: 1,
    healSelfBelow: 0.5, healAlly: 1.6, fleeBelow: 0, fleeWhenAlone: false, meleeOnly: false,
    grenade: 0.6, backline: 5, dodgeValue: 0.4, crouch: true,
  },
  /** Снайпер (M6): стоит на всю дальность винтовки, отступает от подходящих, пригибается. */
  sniper: {
    attack: 1.1, danger: 1.2, approach: 0, keepRange: 0.9, rangeFraction: 1,
    healSelfBelow: 0.4, healAlly: 0, fleeBelow: 0, fleeWhenAlone: false, meleeOnly: false,
    grenade: 0, backline: 6, dodgeValue: 0.3, crouch: true,
  },
  /** Громила (M6): только ближний бой, идёт в лоб, на угрозы не смотрит. */
  brute: {
    attack: 1.4, danger: 0.05, approach: 1.2, keepRange: 0, rangeFraction: 0,
    healSelfBelow: 0, healAlly: 0, fleeBelow: 0, fleeWhenAlone: false, meleeOnly: true,
    grenade: 0, backline: 0, dodgeValue: 0, crouch: false,
  },
  /** Турель (M6): неподвижна, только стреляет; без предметов и уклонения. */
  turret: {
    attack: 1.0, danger: 0, approach: 0, keepRange: 0, rangeFraction: 1,
    healSelfBelow: 0, healAlly: 0, fleeBelow: 0, fleeWhenAlone: false, meleeOnly: false,
    grenade: 0, backline: 0, dodgeValue: 0, crouch: false,
  },
};

/** Запасной список неподвижных врагов, если в EnemyDef нет `immobile` (основной признак — isImmobile движка). */
export const STATIONARY_ENEMY_IDS = new Set<string>(['auto_turret', 'bunker_turret']);
