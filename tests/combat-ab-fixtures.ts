/**
 * Фикстуры тестов боевых возможностей (§5.10): временные определения врагов (registerEnemyDef),
 * старт боя на настоящем движке и прокрутка ходов до нужного участника.
 */
import { Rng } from '../src/core/rng';
import { applyAction, currentCombatant, startCombat } from '../src/rules/combat/engine';
import { createEnemy, registerEnemyDef } from '../src/rules/combat/enemies';
import type { CombatMapWithExits } from '../src/rules/combat/map';
import type { CombatEvent, CombatState, Combatant } from '../src/rules/combat/types';
import type { Point } from '../src/worldgen/types';
import { openMap, player } from './ai-fixtures';

export const MAP: CombatMapWithExits = openMap(20, 12);

const base = {
  level: 3, faction: 'hostile', ai: 'aggressive', attributes: { str: 5, agi: 5, per: 5 }, skills: { melee: 40 },
  equipment: [] as string[], xp: 40, sight: 12, maxHp: 30, sprite: 'enemy-raider-knife',
  naturalAttack: { name: 'Удар', damage: { min: 2, max: 3 }, damageType: 'normal', apCost: 3, range: 1 },
};

/** Зарегистрировать тестового врага (id с префиксом t_). Возвращает id. */
export function def(id: string, extra: Record<string, unknown>): string {
  const warns = registerEnemyDef({ ...base, id, name: id, ...extra });
  if (warns.length) throw new Error(`Тестовый враг ${id}: ${warns.join('; ')}`);
  return id;
}

let seq = 0;

/** Дальний враг-«якорь»: бой не кончается, когда тестовый враг погиб. */
export function anchor(): Combatant {
  return mk(def('t_anchor', {}), { x: 19, y: 11 });
}
export function mk(defId: string, pos: Point, hp?: number): Combatant {
  const c = createEnemy(defId, pos, new Rng(1), `t${++seq}`);
  if (hp !== undefined) c.hp = hp;
  return c;
}

export { player };

/** Бой без внезапности; очередь задана порядком списка (инициатива игнорируется). */
export function fight(list: Combatant[], rng = new Rng(7)): { state: CombatState; events: CombatEvent[] } {
  return startCombat(list, MAP, rng, { surprise: false, keepOrder: true });
}

/** Прокрутить endTurn, пока не начнётся ход `id` (собирает события). */
export function turnOf(state: CombatState, id: string, rng = new Rng(5), max = 40): CombatEvent[] {
  const all: CombatEvent[] = [];
  for (let i = 0; i < max && currentCombatant(state)?.id !== id && !state.over; i++) all.push(...applyAction(state, MAP, rng, { type: 'endTurn' }));
  if (currentCombatant(state)?.id !== id) throw new Error(`не дошли до хода ${id}`);
  return all;
}

/** Завершить текущий ход и дойти до следующего хода `id`. */
export function nextTurnOf(state: CombatState, id: string, rng = new Rng(5)): CombatEvent[] {
  const ev = applyAction(state, MAP, rng, { type: 'endTurn' });
  return [...ev, ...turnOf(state, id, rng)];
}

export const abilityKinds = (ev: CombatEvent[]): string[] => ev.flatMap((e) => (e.type === 'ability' ? [e.kind] : []));
