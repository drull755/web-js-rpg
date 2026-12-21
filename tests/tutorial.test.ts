/**
 * Туториал (M7): режиссёр подсказок, диалог Расти (обучение и пропуск), квест tut_basics,
 * настройка «Подсказки», тексты подсказок на двух языках.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { newCharacter } from '../src/model/character';
import { clearGame, getFlag, getGame, newGame, setFlag, type FlagValue } from '../src/model/game';
import { addItem, countItem, emptyInventory } from '../src/model/inventory';
import { setStoryBridge } from '../src/story/bridge';
import { choose, currentView, endDialogue, startDialogue, type DialogueView } from '../src/story';
import { getQuestState, notify, questStatus } from '../src/quests';
import { HINT_IDS, HINTS, TutorialDirector, type QuestStatus, type TutorialEnv } from '../src/tutorial/director';
import { gameTutorialEnv } from '../src/tutorial/env';
import { parseTutorialSettings, TutorialSettingsStore, tutorialSettings } from '../src/tutorial/settings';
import { FLAG, hintsVisible, toggleHints, TUT_QUEST, TUT_TOOLBOX } from '../src/tutorial/state';
import ru from '../content/i18n/ru.json';
import en from '../content/i18n/en.json';

let skills: Record<string, number> = {};

function startGame(): void {
  newGame({ character: newCharacter('Тест'), inventory: emptyInventory() }, 1);
  skills = {};
  setStoryBridge({ skill: (id) => skills[id] ?? 0, attr: () => 5 });
}

const items = (id: string): number => countItem(getGame().player.inventory, id);

function pick(v: DialogueView, text: string): DialogueView {
  const c = v.choices.find((ch) => ch.text.includes(text));
  if (!c) throw new Error(`Нет варианта «${text}» среди: ${v.choices.map((ch) => ch.text).join(' | ')}`);
  expect(c.disabled, `«${c.text}» доступен`).toBeFalsy();
  return choose(c.index);
}

/** Разговор с Расти: выборы по подстроке; окно закрывается. */
function talk(...picks: string[]): DialogueView {
  let v = startDialogue('mentor_rusty', 'mentor_rusty');
  for (const p of picks) v = pick(v, p);
  const last = v;
  endDialogue();
  return last;
}

beforeEach(() => {
  tutorialSettings.setHints(true);
  startGame();
});

afterEach(() => {
  if (currentView()) endDialogue();
  setStoryBridge(null);
  clearGame();
  tutorialSettings.setHints(true);
});

// ── Режиссёр на подделке ────────────────────────────────────────────

interface FakeEnv extends TutorialEnv {
  flags: Record<string, FlagValue | undefined>;
  stage?: string;
  status: QuestStatus;
  inv: Set<string>;
  eq: Set<string>;
  empty: boolean;
}

function fakeEnv(over: Partial<TutorialEnv> = {}): FakeEnv {
  const env: FakeEnv = {
    flags: {},
    stage: undefined,
    status: 'none',
    inv: new Set<string>(),
    eq: new Set<string>(),
    empty: false,
    flag: (n) => env.flags[n],
    setFlag: (n, v) => {
      env.flags[n] = v;
    },
    questStatus: () => env.status,
    questStage: () => env.stage,
    hintsVisible: () => env.flags[FLAG.hints] !== false,
    hasItem: (id) => env.inv.has(id),
    equipped: (id) => env.eq.has(id),
    weaponEmpty: () => env.empty,
    currentLocation: () => 'start',
    ...over,
  };
  return env;
}

describe('режиссёр подсказок', () => {
  it('бой с пустым магазином: после ОД — про перезарядку, пока магазин пуст', () => {
    const env = fakeEnv();
    env.empty = true;
    const d = new TutorialDirector(env);
    d.on({ type: 'combatStart' });
    expect(d.pick('combat')?.id).toBe('combat_ap');
    d.dismiss('combat_ap');
    expect(d.pick('combat')?.id).toBe('combat_reload');
    env.empty = false;
    expect(d.pick('combat')).toBeUndefined();
    d.on({ type: 'playerTurn', ap: 7, maxAp: 8 });
    expect(d.pick('combat')).toBeUndefined();
  });

  it('новая игра: сначала «идти», потом «Расти машет»; каждая — один раз', () => {
    const env = fakeEnv();
    const d = new TutorialDirector(env);
    d.on({ type: 'mapReady' });
    expect(d.pick('map')?.id).toBe('walk');
    d.dismiss('walk');
    expect(d.pick('map')?.id).toBe('talk_rusty');
    expect(d.pick('container')).toBeUndefined();
    d.dismiss('talk_rusty');
    d.on({ type: 'mapReady' });
    expect(d.pick('map')).toBeUndefined();
    expect(env.flags[FLAG.seen('walk')]).toBe(true);
    expect(d.objective()).toEqual({ kind: 'npc', id: 'mentor_rusty' });
    expect(d.objectiveIsGreeting()).toBe(true);
  });

  it('сценарий по стадиям квеста: сарай → ящик Расти → крыса → доклад → торговка и выход', () => {
    const env = fakeEnv();
    const d = new TutorialDirector(env);
    d.on({ type: 'mapReady' });
    // Расти дал квест: «Расти машет» устарела, не показываем.
    env.status = 'active';
    env.stage = 'shed';
    d.on({ type: 'dialogueEnded', npcId: 'mentor_rusty' });
    // «Идти» тоже устарела: игрок уже дошёл до Расти.
    expect(d.pick('map')?.id).toBe('shed');
    expect(d.needsShed()).toBe(true);
    expect(d.objective()).toEqual({ kind: 'container', id: 'poi:tut_shed' });
    d.dismiss('shed');

    d.on({ type: 'containerOpened' });
    expect(d.pick('container')?.id).toBe('container');
    d.dismiss('container');
    env.inv.add(TUT_TOOLBOX).add('sawed_off');
    d.on({ type: 'containerClosed' });
    expect(d.pick('map')?.id).toBe('equip');
    d.on({ type: 'pdaOpened', tab: 'inv' });
    expect(d.pick('pda')?.id).toBe('equip_inv');
    env.eq.add('sawed_off');
    expect(d.pick('pda')).toBeUndefined();
    expect(d.pick('map')?.id).toBe('deliver');
    d.dismiss('deliver');

    env.inv.delete(TUT_TOOLBOX);
    env.flags[FLAG.toolbox] = true;
    env.stage = 'fight';
    expect(d.needsShed()).toBe(false);
    expect(d.needsRat()).toBe(true);
    d.on({ type: 'questChanged' });
    expect(d.pick('map')?.id).toBe('rat');
    expect(d.objective()).toEqual({ kind: 'enemy', group: 'tut:rat' });
    d.dismiss('rat');

    d.on({ type: 'combatStart' });
    expect(d.pick('combat')?.id).toBe('combat_ap');
    d.dismiss('combat_ap');
    d.on({ type: 'targetSelected' });
    expect(d.pick('combat')?.id).toBe('combat_attack');
    d.dismiss('combat_attack');
    d.on({ type: 'playerTurn', ap: 4, maxAp: 8 });
    expect(d.pick('combat')?.id).toBe('combat_end');
    d.dismiss('combat_end');
    d.on({ type: 'round', round: 1 });
    expect(d.pick('combat')).toBeUndefined();
    d.on({ type: 'round', round: 2 });
    expect(d.pick('combat')?.id).toBe('combat_cover');
    d.dismiss('combat_cover');

    env.stage = 'report';
    d.on({ type: 'questChanged' });
    expect(d.pick('map')?.id).toBe('report');
    d.dismiss('report');
    d.on({ type: 'dialogueView', hasCheck: true });
    expect(d.pick('dialogue')?.id).toBe('checks');
    d.dismiss('checks');

    env.status = 'completed';
    env.stage = undefined;
    d.on({ type: 'questChanged' });
    d.on({ type: 'dialogueEnded', npcId: 'mentor_rusty' });
    expect(d.pending()).toEqual(['reward', 'trader', 'exit']);
    for (const id of ['reward', 'trader', 'exit']) {
      expect(d.pick('map')?.id).toBe(id);
      d.dismiss(id);
    }
    expect(d.objective()).toEqual({ kind: 'exit' });
    d.on({ type: 'worldMap' });
    expect(env.flags[FLAG.left]).toBe(true);
    expect(d.objective()).toBeUndefined();
    expect(d.pick('world')?.id).toBe('world');
    d.dismiss('world');
    expect(d.pick('world')?.id).toBe('world_hub');
  });

  it('пропуск обучения: ни сценарных, ни общих подсказок, рамок и крысы', () => {
    const env = fakeEnv();
    env.flags[FLAG.skip] = true;
    env.flags[FLAG.hints] = false;
    const d = new TutorialDirector(env);
    d.on({ type: 'mapReady' });
    d.on({ type: 'containerOpened' });
    d.on({ type: 'combatStart' });
    d.on({ type: 'worldMap' });
    for (const ctx of ['map', 'container', 'combat', 'world'] as const) expect(d.pick(ctx)).toBeUndefined();
    expect(d.objective()).toBeUndefined();
    expect(d.needsRat()).toBe(false);
    expect(d.needsShed()).toBe(false);
  });

  it('подсказки выключены, но обучение идёт: ящик и крыса всё равно ставятся', () => {
    const env = fakeEnv();
    env.flags[FLAG.hints] = false;
    env.status = 'active';
    env.stage = 'shed';
    const d = new TutorialDirector(env);
    d.on({ type: 'mapReady' });
    expect(d.pick('map')).toBeUndefined();
    expect(d.needsShed()).toBe(true);
    env.stage = 'fight';
    expect(d.needsRat()).toBe(true);
  });

  it('пропустивший обучение с включёнными подсказками видит только общие', () => {
    const env = fakeEnv();
    env.flags[FLAG.skip] = true;
    const d = new TutorialDirector(env);
    d.on({ type: 'mapReady' });
    expect(d.pick('map')).toBeUndefined();
    d.on({ type: 'containerOpened' });
    expect(d.pick('container')?.id).toBe('container');
  });

  it('сценарные подсказки — только в стартовом лагере', () => {
    const env = fakeEnv({ currentLocation: () => 'hub_well' });
    const d = new TutorialDirector(env);
    d.on({ type: 'mapReady' });
    expect(d.pick('map')).toBeUndefined();
    expect(d.objective()).toBeUndefined();
  });
});

// ── Диалог Расти и квест на настоящих ink и квестах ────────────────

describe('Расти: обучение и пропуск', () => {
  it('«Бывал» — пропуск: флаги, обрез с патронами, дальше обычное меню', () => {
    const v = talk('Бывал');
    expect(getFlag(FLAG.skip)).toBe(true);
    expect(getFlag(FLAG.hints)).toBe(false);
    expect(hintsVisible()).toBe(false);
    expect(questStatus(TUT_QUEST)).toBe('none');
    expect(items('sawed_off')).toBe(1);
    expect(items('ammo_shell')).toBe(6);
    expect(v.choices.some((c) => c.text.includes('Где я?'))).toBe(true);
    // Второй разговор — сразу меню, без вопроса.
    const again = startDialogue('mentor_rusty', 'mentor_rusty');
    expect(again.choices.some((c) => c.text.includes('Бывал'))).toBe(false);
    expect(again.choices.some((c) => c.text.includes('Чем я могу помочь'))).toBe(true);
    endDialogue();
    const d = new TutorialDirector(gameTutorialEnv);
    d.on({ type: 'mapReady' });
    expect(d.pick('map')).toBeUndefined();
  });

  it('обучение целиком: ящик → крыса → доклад с проверками навыков → награда', () => {
    const d = new TutorialDirector(gameTutorialEnv);
    d.on({ type: 'mapReady' });
    expect(d.pick('map')?.id).toBe('walk');

    talk('Нет', 'Сейчас принесу');
    expect(questStatus(TUT_QUEST)).toBe('active');
    expect(getQuestState(TUT_QUEST)?.stage).toBe('shed');
    expect(d.needsShed()).toBe(true);
    // Без ящика Расти напоминает.
    talk('Иду');

    addItem(getGame().player.inventory, TUT_TOOLBOX, 1);
    notify({ type: 'pickup', itemId: TUT_TOOLBOX, count: 1 });
    talk('Сейчас разберусь');
    expect(items(TUT_TOOLBOX)).toBe(0);
    expect(getQuestState(TUT_QUEST)?.stage).toBe('fight');
    expect(d.needsRat()).toBe(true);
    talk('Иду');

    notify({ type: 'kill', enemyDefId: 'giant_rat' });
    expect(getQuestState(TUT_QUEST)?.stage).toBe('report');
    expect(getFlag(FLAG.ratDead)).toBe(true);

    const xp = getGame().player.character.xp;
    const money = getGame().player.inventory.money;
    let v = startDialogue('mentor_rusty', 'mentor_rusty');
    const per = v.choices.find((c) => c.text.includes('Кто-то их гонит'));
    const speech = v.choices.find((c) => c.text.includes('в долг'));
    expect(per?.check).toMatchObject({ skill: 'per', value: 4 });
    expect(speech?.check).toMatchObject({ skill: 'speech', value: 50 });
    expect(speech?.disabled).toBe(true);
    expect(questStatus(TUT_QUEST)).toBe('completed');
    expect(getGame().player.character.xp).toBe(xp + 150);
    expect(getGame().player.inventory.money).toBe(money + 25);
    v = pick(v, 'Кто-то их гонит');
    expect(v.choices.some((c) => c.text.includes('Пойду я'))).toBe(true);
    endDialogue();
    d.on({ type: 'dialogueEnded', npcId: 'mentor_rusty' });
    expect(d.objective()).toEqual({ kind: 'exit' });
  });

  it('с хорошим Красноречием можно выпросить патроны', () => {
    talk('Нет', 'Сейчас принесу');
    setFlag(FLAG.toolbox, true);
    notify({ type: 'kill', enemyDefId: 'giant_rat' });
    skills.speech = 60;
    talk('в долг', 'Пойду я');
    expect(items('ammo_shell')).toBe(2);
  });

  it('старое сохранение: Расти уже знаком, но обучение не решено — вопрос задаётся один раз', () => {
    talk('Нет', 'Сейчас принесу');
    clearGame();
    startGame();
    const first = startDialogue('mentor_rusty', 'mentor_rusty');
    expect(first.choices.some((c) => c.text.includes('Бывал'))).toBe(true);
    endDialogue();
  });
});

// ── Настройка и флаги ──────────────────────────────────────────────

describe('настройка «Подсказки»', () => {
  it('разбор и сохранение', () => {
    expect(parseTutorialSettings(null)).toEqual({ hints: true });
    expect(parseTutorialSettings('{"hints":false}')).toEqual({ hints: false });
    expect(parseTutorialSettings('мусор')).toEqual({ hints: true });
    const mem = new Map<string, string>();
    const store = new TutorialSettingsStore({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v) });
    store.setHints(false);
    expect(new TutorialSettingsStore({ getItem: (k) => mem.get(k) ?? null, setItem: () => {} }).hints).toBe(false);
  });

  it('пункт меню в игре переключает сохранение и общую настройку', () => {
    expect(hintsVisible()).toBe(true);
    toggleHints();
    expect(hintsVisible()).toBe(false);
    expect(getFlag(FLAG.hints)).toBe(false);
    expect(tutorialSettings.hints).toBe(false);
    toggleHints();
    expect(hintsVisible()).toBe(true);
    expect(getFlag(FLAG.hints)).toBeUndefined();
  });

  it('включить подсказки в КПК после «Бывал» — общие подсказки снова видны', () => {
    talk('Бывал');
    toggleHints();
    const d = new TutorialDirector(gameTutorialEnv);
    d.on({ type: 'containerOpened' });
    expect(d.pick('container')?.id).toBe('container');
  });
});

describe('тексты подсказок', () => {
  it('у каждой подсказки есть текст на ru и en', () => {
    const r = ru as Record<string, string>;
    const e = en as Record<string, string>;
    for (const id of HINT_IDS) {
      expect(r[`tut.hint.${id}`], `ru: ${id}`).toBeTruthy();
      expect(e[`tut.hint.${id}`], `en: ${id}`).toBeTruthy();
    }
    for (const k of ['tut.title', 'tut.tap', 'set.hints']) {
      expect(r[k]).toBeTruthy();
      expect(e[k]).toBeTruthy();
    }
  });

  it('у подсказок с кнопкой — существующий ключ кнопки', () => {
    for (const h of Object.values(HINTS))
      if (h.target?.kind === 'text' && h.target.key) expect((ru as Record<string, string>)[h.target.key], h.id).toBeTruthy();
  });
});
