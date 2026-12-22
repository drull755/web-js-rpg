/** Помощники тестов глав 9–10: новая игра с полом, разговор по подстрокам, победа над отрядами zones.json. */
import { newCharacter } from '../src/model/character';
import { addRep, getFlag, getGame, newGame, setCurrentLocation, setFlag } from '../src/model/game';
import { countItem, emptyInventory } from '../src/model/inventory';
import { choose, endDialogue, startDialogue, type DialogueView } from '../src/story';
import { setStoryBridge } from '../src/story/bridge';
import { activeForces } from '../src/world/storyForces';
import { storyLocationSpec } from '../src/world/zones';

type FlagValue = number | boolean | string;
export type Gender = 'm' | 'f';
export const GENDERS: readonly Gender[] = ['m', 'f'];

export let skills: Record<string, number> = {};
export let attrs: Record<string, number> = {};

export function startLate(gender: Gender, flags: Record<string, FlagValue> = {}, reps: Record<string, number> = {}): void {
  const inventory = emptyInventory();
  inventory.money = 5000;
  newGame({ character: newCharacter('Тест', gender), inventory }, 1);
  skills = {};
  attrs = {};
  setStoryBridge({ skill: (id) => skills[id] ?? 0, attr: (id) => attrs[id] ?? 5 });
  for (const [f, v] of Object.entries(reps)) addRep(f, v);
  for (const [f, v] of Object.entries(flags)) setFlag(f, v);
}

export const items = (id: string): number => countItem(getGame().player.inventory, id);
export const texts = (v: DialogueView): string[] => v.choices.map((c) => c.text);
export const has = (v: DialogueView, t: string): boolean => v.choices.some((c) => c.text.includes(t));
export const disabled = (v: DialogueView, t: string): boolean => !!v.choices.find((c) => c.text.includes(t))?.disabled;

export function pick(v: DialogueView, text: string): DialogueView {
  const c = v.choices.find((ch) => ch.text.includes(text));
  if (!c) throw new Error(`Нет варианта «${text}» среди: ${texts(v).join(' | ')}`);
  if (c.disabled) throw new Error(`Вариант «${text}» закрыт`);
  return choose(c.index);
}

/** Разговор: узел и выборы по подстроке; в конце окно закрывается. */
export function talk(knot: string, ...picks: string[]): DialogueView {
  let v = startDialogue(knot);
  for (const p of picks) v = pick(v, p);
  endDialogue();
  return v;
}

/** Открыть разговор и посмотреть на варианты, ничего не выбирая. */
export function peek(knot: string): DialogueView {
  const v = startDialogue(knot);
  endDialogue();
  return v;
}

export const goTo = (id: string): void => setCurrentLocation(id);

/** Перебить отряды локации, волна за волной: ставит их `clearedFlag`. Возвращает id отрядов по порядку. */
export function winForces(locationId: string, only?: string): string[] {
  const out: string[] = [];
  for (let guard = 0; guard < 20; guard++) {
    const f = activeForces(locationId).find((x) => x.clearedFlag && (!only || x.id === only) && !out.includes(x.id));
    if (!f) break;
    out.push(f.id);
    setFlag(f.clearedFlag!, true);
  }
  return out;
}

/** Кто стоит в локации по zones.json при текущих флагах. */
export { rosterFor } from '../src/npcs/placement';
export { getFlag, setFlag, storyLocationSpec };
