/**
 * Стрелок из темноты: многие враги видят дальше игрока. Выстрелив, такой враг выдаёт себя и остаётся виден
 * до конца следующего хода игрока, пока между ними есть линия огня, — чтобы можно было ответить. Чистый TS.
 */
import type { Point } from '../../worldgen/types';
import { lineOfFire } from '../los';
import { PLAYER_ID } from './enemies';
import type { CombatantId, CombatMap, CombatState } from './types';

/** Клетки выдавших себя стрелков, которые сейчас надо открыть. */
export function exposedCells(state: CombatState, map: CombatMap, shooters: Iterable<CombatantId>): Point[] {
  const p = state.combatants[PLAYER_ID];
  if (!p) return [];
  const out: Point[] = [];
  for (const id of shooters) {
    const c = state.combatants[id];
    if (c?.alive && !c.hidden && lineOfFire(map, p.pos, c.pos).clear) out.push({ x: c.pos.x, y: c.pos.y });
  }
  return out;
}
