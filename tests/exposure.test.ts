import { describe, expect, it } from 'vitest';
import { exposedCells } from '../src/rules/combat/exposure';
import { PLAYER_ID } from '../src/rules/combat/enemies';
import type { CombatMap, CombatState } from '../src/rules/combat/types';

const map = (wallX = -1): CombatMap => ({ width: 30, height: 1, isWalkable: () => true, isOpaque: (x) => x === wallX, coverAt: () => 0 });
const state = (extra: object = {}): CombatState =>
  ({ combatants: { [PLAYER_ID]: { pos: { x: 0, y: 0 }, alive: true }, far: { pos: { x: 14, y: 0 }, alive: true, ...extra } } }) as unknown as CombatState;

describe('стрелок из темноты', () => {
  it('открывается только выстреливший, и только пока по нему можно ответить', () => {
    expect(exposedCells(state(), map(), [])).toEqual([]);
    expect(exposedCells(state(), map(), ['far'])).toEqual([{ x: 14, y: 0 }]);
    expect(exposedCells(state(), map(7), ['far'])).toEqual([]); // ушёл за стену
    expect(exposedCells(state({ alive: false }), map(), ['far'])).toEqual([]);
    expect(exposedCells(state({ hidden: true }), map(), ['far'])).toEqual([]);
  });
});
