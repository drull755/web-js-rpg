/**
 * ИИ врагов для пошагового боя (spec 6.6). Публичный API для карты/движка:
 *
 *   decideAction(state, map, self, rng) → одно действие на текущий момент хода.
 *
 * Карта вызывает его в цикле, пока у существа есть ОД и оно не вернуло `endTurn` (или `flee`).
 * Состояние не мутируется. Случайность — только через переданный rng (детерминизм по сиду).
 */
import type { Rng } from '../core/rng';
import type { Action, CombatMap, CombatState, CombatantId } from '../rules/combat/types';
import { choose, evaluate, type Candidate } from './utility';

export type { Candidate } from './utility';
export { evaluate, isHostile, isStationary } from './utility';
export { PROFILES, STATIONARY_ENEMY_IDS, type ProfileWeights } from './profiles';

export function decideAction(state: CombatState, map: CombatMap, self: CombatantId, rng: Rng): Action {
  return decide(state, map, self, rng).action;
}

/** То же, что decideAction, но с оценкой и описанием выбранного варианта (лог боя, отладка). */
export function decide(state: CombatState, map: CombatMap, self: CombatantId, rng: Rng): Candidate {
  const me = state.combatants[self];
  if (!me || !me.alive || state.over || me.ap <= 0) return { action: { type: 'endTurn' }, score: 0, label: 'нет ОД' };
  const best = choose(evaluate(state, map, self), rng);
  if (best.action.type === 'move' && best.action.path.length === 0) return { action: { type: 'endTurn' }, score: best.score, label: 'завершает ход' };
  return best;
}
