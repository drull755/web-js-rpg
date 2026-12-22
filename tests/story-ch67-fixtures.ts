/** Общие помощники тестов глав 6 и 7: игра с флагами прошлых глав, разговоры, события карты. */
import { expect } from 'vitest';
import { setLocale } from '../src/core/i18n';
import { newCharacter } from '../src/model/character';
import { getFlag, getGame, newGame, setFlag, setCurrentLocation } from '../src/model/game';
import { addItem, countItem, emptyInventory } from '../src/model/inventory';
import { notifyQuests } from '../src/npcs/questLink';
import { getQuestState, notify } from '../src/quests';
import { choose, currentView, endDialogue, startDialogue, type DialogueView } from '../src/story';
import { setStoryBridge } from '../src/story/bridge';
import { ensurePlacements } from '../src/npcs/placement';
import { loadHandmadeMap } from '../src/maps/handmade';
import { generateWorld } from '../src/world';
import { storyLocationSpec } from '../src/world/zones';

export type Gender = 'm' | 'f';
export let skills: Record<string, number> = {};
export let attrs: Record<string, number> = {};

export function startGame(gender: Gender, flags: Record<string, string | number | boolean> = {}, money = 0): void {
  const inventory = emptyInventory();
  inventory.money = money;
  const character = newCharacter('Тест');
  character.gender = gender;
  newGame({ character, inventory }, 1);
  skills = {};
  attrs = {};
  setStoryBridge({ skill: (id) => skills[id] ?? 0, attr: (id) => attrs[id] ?? 5 });
  for (const [k, v] of Object.entries(flags)) setFlag(k, v);
}

export const items = (id: string): number => countItem(getGame().player.inventory, id);
export const give = (id: string, n = 1): void => {
  addItem(getGame().player.inventory, id, n);
  notify({ type: 'pickup', itemId: id, count: n });
};
export const texts = (v: DialogueView): string => v.choices.map((c) => c.text).join(' | ');
export const has = (v: DialogueView, text: string): boolean => v.choices.some((c) => c.text.includes(text));
export const isDisabled = (v: DialogueView, text: string): boolean | undefined => v.choices.find((c) => c.text.includes(text))?.disabled;

export function pick(v: DialogueView, text: string): DialogueView {
  const c = v.choices.find((ch) => ch.text.includes(text));
  if (!c) throw new Error(`Нет варианта «${text}» среди: ${texts(v)}\nСтроки: ${v.lines.join('\n')}`);
  return choose(c.index);
}

/** Разговор с NPC (`npcId`) или объектом: событие talk, выборы по подстроке, закрытие окна. */
export function talk(knot: string, npcId: string | undefined, ...picks: string[]): DialogueView {
  let v = startDialogue(knot, npcId);
  for (const p of picks) v = pick(v, p);
  endDialogue();
  if (npcId) notify({ type: 'talk', npcId, knot });
  return v;
}

/** Открыть разговор и посмотреть, не выбирая. */
export function peek(knot: string, npcId?: string): DialogueView {
  const v = startDialogue(knot, npcId);
  endDialogue();
  return v;
}

export const enter = (id: string): void => {
  setCurrentLocation(id);
  notify({ type: 'enterLocation', locationId: id });
};
export const kill = (enemyDefId: string): void => notifyQuests({ type: 'kill', enemyDefId });
export const stage = (quest: string): string | undefined => getQuestState(quest)?.stage;
export const outcome = (quest: string): string | undefined => getQuestState(quest)?.outcome;

/**
 * Случайные прогулки по узлу: ни одна ветка не падает и каждая заканчивается. `setup` готовит игру,
 * сид — номер попытки. Возвращает все показанные строки и варианты.
 */
export function walk(knot: string, npcId: string | undefined, setup: (i: number) => void, tries = 60): string[] {
  const seen = new Set<string>();
  for (let i = 0; i < tries; i++) {
    setup(i);
    let x = i * 7919 + 13;
    const rnd = (n: number): number => {
      x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff;
      return (x >> 8) % n;
    };
    let v = startDialogue(knot, npcId);
    let guard = 0;
    for (;;) {
      for (const l of v.lines) seen.add(l);
      for (const c of v.choices) seen.add(c.text);
      if (v.ended) break;
      const open = v.choices.filter((c) => !c.disabled);
      expect(open.length, `${knot}: нет доступных вариантов: ${texts(v)}`).toBeGreaterThan(0);
      if (++guard > 60) {
        const exit = open.find((c) => c.exit);
        expect(exit, `${knot}: не выйти из разговора: ${texts(v)}`).toBeDefined();
        v = choose(exit!.index);
        continue;
      }
      v = choose(open[rnd(open.length)]!.index);
    }
    if (currentView()) endDialogue();
  }
  return [...seen];
}

/** Кто стоит в сюжетной локации при текущих флагах (карта — ручная или пустая площадка хаба). */
export function residents(locationId: string): string[] {
  const g = getGame();
  if (Object.keys(g.world.locations).length < 5) g.world = generateWorld(1);
  const spec = storyLocationSpec(locationId)!;
  return ensurePlacements(g, locationId, loadHandmadeMap(spec.handmadeMap ?? 'hub_well')).map((p) => p.npcId).sort();
}

export { getFlag, setFlag };

// ── Прогулки по узлам (story-ch6-walk, story-ch7-walk) ─────────────

export type Knot = [string, string?];
const TRIES = 36;
const SKILLS = ['speech', 'lockpick', 'stealth', 'electronics', 'explosives', 'medicine', 'repair'];
export const DONE = { act1_done: true, ch2_done: true, ch3_done: true, ch4_done: true, ch5_done: true, ch2_voice_answer: 'refuse' };

export function base(i: number, flags: Record<string, string | number | boolean>): void {
  startGame(i % 2 ? 'f' : 'm', flags, 300);
  const k = i % 5 === 0 ? 0 : 100;
  for (const s of SKILLS) skills[s] = k;
  for (const a of ['per', 'int']) attrs[a] = k ? 9 : 4;
}

export function runWalk(loc: 'ru' | 'en', [knot, npc]: Knot, setup: (i: number) => void): void {
  setLocale(loc);
  const lines = walk(knot, npc, setup, TRIES);
  expect(lines.length).toBeGreaterThan(1);
  if (loc === 'en') for (const l of lines) expect(l, knot).not.toMatch(/[А-Яа-яЁё]/);
}
