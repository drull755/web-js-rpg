/**
 * Фикстуры для тестов ИИ: ASCII-карта боя, сборка участников и состояния, прогон хода и боя
 * на настоящем движке (src/rules/combat/engine.ts). Любое действие ИИ, которое движок отверг
 * (событие `error`), попадает в `errors` — тесты требуют, чтобы их не было.
 */
import { Rng } from '../src/core/rng';
import { newCharacter } from '../src/model/character';
import { addItem, emptyInventory, equip } from '../src/model/inventory';
import type { Attributes, Inventory } from '../src/model/types';
import { decide } from '../src/ai';
import { applyAction, currentCombatant, startCombat } from '../src/rules/combat/engine';
import { createEnemy, createPlayerCombatant } from '../src/rules/combat/enemies';
import type { CombatMapWithExits } from '../src/rules/combat/map';
import type { Action, AiProfile, CombatState, Combatant, Faction } from '../src/rules/combat/types';
import type { Point } from '../src/worldgen/types';

/** `.` пол, `#` стена (непроходима, непрозрачна), `c` ящик (непроходим, укрытие 1), `C` бетонный блок (укрытие 2). */
export function asciiMap(rows: string[]): CombatMapWithExits {
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  const at = (x: number, y: number): string => (x < 0 || y < 0 || x >= width || y >= height ? '#' : (rows[y]?.[x] ?? '#'));
  return {
    width,
    height,
    isWalkable: (x, y) => at(x, y) === '.',
    isOpaque: (x, y) => at(x, y) === '#',
    coverAt: (x, y) => (at(x, y) === 'c' ? 1 : at(x, y) === 'C' ? 2 : 0),
  };
}

export function openMap(w: number, h: number): CombatMapWithExits {
  return asciiMap(Array.from({ length: h }, () => '.'.repeat(w)));
}

const enemyRng = new Rng(1);
let seq = 0;

/** Сброс счётчика суффиксов id — для сравнения двух прогонов. */
export function resetIds(): void {
  seq = 0;
}

/** Враг из content/enemies; опционально — другая фракция, профиль, HP. */
export function enemy(defId: string, pos: Point, opts: { faction?: Faction; ai?: AiProfile; hp?: number } = {}): Combatant {
  const c = createEnemy(defId, pos, enemyRng, ++seq);
  if (opts.faction) c.faction = opts.faction;
  if (opts.ai) c.ai = opts.ai;
  if (opts.hp !== undefined) c.hp = opts.hp;
  c.aware = true;
  return c;
}

/** Игрок с заряженным пистолетом и патронами; `ai` — чтобы им играл ИИ. */
export function player(pos: Point, opts: { attrs?: Partial<Attributes>; weapon?: string; ai?: AiProfile } = {}): Combatant {
  const character = newCharacter('Тест');
  Object.assign(character.attributes, opts.attrs ?? {});
  const inventory: Inventory = emptyInventory();
  const w = addItem(inventory, opts.weapon ?? 'pistol', 1, { loaded: 99 });
  equip(inventory, w.uid, 'weapon1');
  addItem(inventory, 'ammo_9mm', 24);
  const c = createPlayerCombatant({ character, inventory }, pos);
  character.hp = c.maxHp;
  c.hp = c.maxHp;
  if (opts.ai) c.ai = opts.ai;
  return c;
}

/** Состояние боя, в котором сейчас ходит `current` с полными ОД. */
export function stateOf(combatants: Combatant[], current?: string): CombatState {
  const order = combatants.map((c) => c.id);
  for (const c of combatants) c.ap = c.maxAp;
  return {
    order,
    turnIndex: Math.max(0, current ? order.indexOf(current) : 0),
    round: 1,
    combatants: Object.fromEntries(combatants.map((c) => [c.id, c])),
    surprise: false,
    over: false,
  };
}

export interface RunLog {
  errors: string[];
  actions: { who: string; action: Action; label: string }[];
}

export const newLog = (): RunLog => ({ errors: [], actions: [] });

/**
 * Ход текущего участника на движке: decide → applyAction, пока ИИ не вернёт endTurn (его тоже применяем,
 * если `applyEnd`) или не кончатся ОД. Возвращает число действий.
 */
export function runTurn(state: CombatState, map: CombatMapWithExits, rng: Rng, log: RunLog, opts: { applyEnd?: boolean; maxActions?: number } = {}): number {
  const who = currentCombatant(state);
  if (!who) return 0;
  const max = opts.maxActions ?? 40;
  let n = 0;
  for (; n < max && !state.over; n++) {
    const c = decide(state, map, who.id, rng);
    log.actions.push({ who: who.id, action: c.action, label: c.label });
    if (c.action.type === 'endTurn') {
      if (opts.applyEnd) applyAction(state, map, rng, c.action);
      return n;
    }
    const ev = applyAction(state, map, rng, c.action);
    const err = ev.length === 1 && ev[0]?.type === 'error' ? ev[0].log : null;
    if (err) {
      log.errors.push(`${who.id}: ${err} — ${JSON.stringify(c.action)} (${c.label})`);
      if (opts.applyEnd) applyAction(state, map, rng, { type: 'endTurn' });
      return n;
    }
    if (currentCombatant(state)?.id !== who.id) return n + 1;
  }
  if (opts.applyEnd && !state.over && currentCombatant(state)?.id === who.id) applyAction(state, map, rng, { type: 'endTurn' });
  return n;
}

/** Бой «ИИ против ИИ» на движке: все участники (и игрок) под управлением ИИ. */
export function runBattle(combatants: Combatant[], map: CombatMapWithExits, rng: Rng, maxRounds = 60): RunLog & { state: CombatState; rounds: number; maxActionsPerTurn: number; turns: number } {
  const { state } = startCombat(combatants, map, rng, { surprise: false });
  const log = newLog();
  let maxActionsPerTurn = 0;
  let turns = 0;
  while (!state.over && state.round <= maxRounds && turns < maxRounds * Object.keys(state.combatants).length + 10) {
    maxActionsPerTurn = Math.max(maxActionsPerTurn, runTurn(state, map, rng, log, { applyEnd: true }));
    turns++;
  }
  return { ...log, state, rounds: state.round, maxActionsPerTurn, turns };
}
