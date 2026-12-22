/**
 * Рантайм диалогов на ink (spec 9.1): одна общая история на игру, внешние функции к модели игры,
 * синхронизация переменных ink с флагами игры и сериализация состояния для сохранений.
 * Чистый TS, без Phaser: DialogueScene только рисует `currentView()` и зовёт `choose()`.
 *
 * Жизненный цикл: новая игра → чистая история; загрузка сохранения → история из `GameState.inkState`
 * (подхватывается само по смене объекта игры). После каждого разговора состояние ink пишется
 * обратно в `GameState.inkState`, так что сохранениям достаточно сохранить GameState.
 */
import { Story } from 'inkjs';
import mainStory from '../../content/story/main.ink';
import mainStoryEn, { fallbacks as enFallbacks } from '../../content/story/main.ink?locale=en';
import { getLocale, i18nEvents, type Locale } from '../core/i18n';
import { gameEvents, getGame, hasGame, type FlagValue } from '../model/game';
import type { GameState } from '../model/gameState';
import type { AttributeId, SkillId } from '../model/types';
import { skillCheckXp } from '../model/leveling';
import { getStoryBridge, type StoryBridge } from './bridge';
import { storyEvents, type DialogueRef } from './events';
import { checkLabel, isAttributeId, parseTags } from './tags';

export { storyEvents } from './events';
export type { DialogueRef, StoryEvents } from './events';
export { setStoryBridge } from './bridge';

export interface DialogueCheck {
  /** Навык или атрибут. */
  skill: SkillId | AttributeId;
  value: number;
  /** Хватает ли навыка сейчас. */
  ok: boolean;
  /** Подпись для UI: `[Красноречие 60]`. */
  label: string;
}

export interface DialogueChoice {
  /** Индекс для `choose()`. */
  index: number;
  text: string;
  check?: DialogueCheck;
  /** Проверка с `#lock` не пройдена — выбрать нельзя. */
  disabled?: boolean;
  /** Вариант «Уйти» (`#exit`): им закрывается диалог по «Назад». */
  exit?: boolean;
}

export interface DialogueView {
  knot: string;
  npcId?: string;
  speaker?: string;
  portrait?: string;
  /** Новые строки с последнего выбора. */
  lines: string[];
  choices: DialogueChoice[];
  /** История дошла до END/DONE: остаётся только закрыть окно. */
  ended: boolean;
}

type PendingAction = { type: 'trade'; npcId: string } | { type: 'combat' };

/** Скомпилированная история по языку: en собрана из content/story/en/*, без зеркала — русские файлы. */
const SOURCES: Record<Locale, Record<string, unknown>> = { ru: mainStory, en: mainStoryEn };
/** Подмена истории в тестах (setStorySource); null — история текущего языка. */
let override: string | Record<string, unknown> | null = null;
const warnedFallback = new Set<Locale>();

function currentSource(): string | Record<string, unknown> {
  if (override) return override;
  const l = getLocale();
  if (l === 'en' && enFallbacks.length && import.meta.env?.DEV && !warnedFallback.has(l)) {
    warnedFallback.add(l);
    console.warn(`[i18n] ink без перевода (${l}), показан русский: ${enFallbacks.join(', ')}`);
  }
  return SOURCES[l];
}
let story: Story | null = null;
let view: DialogueView | null = null;
let pending: PendingAction[] = [];
let inkErrors: string[] = [];
/** Не писать в флаги, пока сами переносим флаги в ink. */
let syncingIn = false;

// ── История ─────────────────────────────────────────────────────────

/**
 * Служебные переменные ink, которые не являются флагами игры: `npc_id` — с кем говорим
 * (ставится перед каждым разговором, нужен общим узлам вроде `generic_villager`) и `gender` —
 * пол героя ("m" | "f", тоже перед каждым разговором; объявлена в common.ink, читают её `g()` и ветки).
 */
const LOCAL_VARS: ReadonlySet<string> = new Set(['npc_id', 'gender']);

/** Имена глобальных переменных ink (VAR), синхронизируемых с флагами. В inkjs нет публичного списка. */
function globalNames(s: Story): string[] {
  const vs = s.variablesState as unknown as { _defaultGlobalVariables?: Map<string, unknown> };
  return vs._defaultGlobalVariables ? [...vs._defaultGlobalVariables.keys()].filter((n) => !LOCAL_VARS.has(n)) : [];
}

/** Записать переменную ink, не трогая флаги игры. Необъявленную — пропустить. */
function setLocalVar(s: Story, name: string, value: string): void {
  if (!s.variablesState.GlobalVariableExistsWithName(name)) return;
  syncingIn = true;
  try {
    s.variablesState.$(name, value);
  } finally {
    syncingIn = false;
  }
}

const isFlagValue = (v: unknown): v is FlagValue => typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string';

function checkPasses(b: StoryBridge, id: string, value: number): boolean {
  return (isAttributeId(id) ? b.attr(id) : b.skill(id)) >= value;
}

function bindExternals(s: Story): void {
  const b = (): StoryBridge => getStoryBridge();
  const num = (v: unknown): number => (typeof v === 'number' ? v : Number(v) || 0);
  const str = (v: unknown): string => String(v ?? '');
  // чтение — безопасно для упреждающего вычисления ink (lookahead)
  const pure: Record<string, (...a: unknown[]) => unknown> = {
    skill: (id) => b().skill(str(id)),
    attr: (id) => b().attr(str(id)),
    check: (id, v) => checkPasses(b(), str(id), num(v)),
    has_item: (id) => b().itemCount(str(id)) > 0,
    item_count: (id) => b().itemCount(str(id)),
    money: () => b().money(),
    get_flag: (name) => b().getFlag(str(name)) ?? 0,
    rep: (f) => b().rep(str(f)),
    quest_status: (id) => b().questStatus(str(id)),
  };
  const effects: Record<string, (...a: unknown[]) => unknown> = {
    give_item: (id, n) => b().giveItem(str(id), num(n)),
    take_item: (id, n) => b().takeItem(str(id), num(n)),
    give_money: (n) => b().giveMoney(num(n)),
    take_money: (n) => b().takeMoney(num(n)),
    set_flag: (name, v) => b().setFlag(str(name), isFlagValue(v) ? v : undefined),
    add_rep: (f, d) => b().addRep(str(f), num(d)),
    start_quest: (id) => b().startQuest(str(id)),
    set_quest_stage: (id, st) => b().setQuestStage(str(id), str(st)),
    complete_objective: (q, o) => b().completeObjective(str(q), str(o)),
    complete_quest: (id, outcome) => b().completeQuest(str(id), str(outcome) || undefined),
    fail_quest: (id) => b().failQuest(str(id)),
    hurt: (n) => b().hurt(num(n)),
    debuff: (id, a, add, h) => b().debuff(str(id), str(a), num(add), num(h)),
    add_xp: (n) => b().addXp(num(n)),
    start_trade: (npcId) => void pending.push({ type: 'trade', npcId: str(npcId) || view?.npcId || '' }),
    start_combat: () => void pending.push({ type: 'combat' }),
  };
  for (const [name, fn] of Object.entries(pure)) s.BindExternalFunction(name, fn, true);
  for (const [name, fn] of Object.entries(effects)) s.BindExternalFunction(name, fn, false);
}

function observeFlags(s: Story): void {
  for (const name of globalNames(s)) {
    s.ObserveVariable(name, (varName: string, value: unknown) => {
      if (syncingIn || !isFlagValue(value)) return;
      getStoryBridge().setFlag(varName, value);
    });
  }
}

/** Флаги игры → переменные ink (у кого есть флаг с тем же именем). */
function syncFlagsIn(s: Story): void {
  const b = getStoryBridge();
  syncingIn = true;
  try {
    for (const name of globalNames(s)) {
      const f = b.getFlag(name);
      if (f !== undefined && s.variablesState.$(name) !== f) s.variablesState.$(name, f);
    }
  } finally {
    syncingIn = false;
  }
}

/** Разобранная история и её источник: разбор всех глав дорогой, поэтому экземпляр один на язык. */
let cached: { source: string | Record<string, unknown>; story: Story } | null = null;

/** История с чистым состоянием: та же разобранная, пока не сменился язык (или источник в тестах). */
function createStory(): Story {
  const source = currentSource();
  if (cached?.source === source) {
    // сброс заново выполняет объявления VAR — их значения по умолчанию не должны попасть в флаги игры
    syncingIn = true;
    try {
      cached.story.ResetState();
    } finally {
      syncingIn = false;
    }
    inkErrors = [];
    return cached.story;
  }
  const s = new Story(source as never);
  s.allowExternalFunctionFallbacks = false;
  s.onError = (message: string, type: number) => {
    // ErrorType: 1 — предупреждение, 2 — ошибка
    if (type === 2) inkErrors.push(message);
    else console.warn(`[ink] ${message}`);
  };
  bindExternals(s);
  observeFlags(s);
  cached = { source, story: s };
  return s;
}

function getStory(): Story {
  if (!story) story = createStory();
  return story;
}

/** Подменить скомпилированную историю (тесты) и начать её заново. */
export function setStorySource(json: string | Record<string, unknown> | null): void {
  override = json;
  resetStory();
}

/** Чистая история (новая игра). */
export function resetStory(): void {
  story = createStory();
  view = null;
  pending = [];
  syncFlagsIn(story);
}

// ── Диалог ──────────────────────────────────────────────────────────

function advance(s: Story): DialogueView {
  if (!view) throw new Error('Диалог не начат');
  const lines: string[] = [];
  while (s.canContinue) {
    const text = s.Continue()?.trim() ?? '';
    const tags = parseTags(s.currentTags);
    if (tags.speaker) view.speaker = tags.speaker;
    if (tags.portrait) view.portrait = tags.portrait;
    if (text) lines.push(text);
  }
  const b = getStoryBridge();
  const choices: DialogueChoice[] = s.currentChoices.map((c) => {
    const tags = parseTags(c.tags);
    const choice: DialogueChoice = { index: c.index, text: c.text.trim() };
    if (tags.check) {
      const ok = checkPasses(b, tags.check.id, tags.check.value);
      choice.check = { skill: tags.check.id, value: tags.check.value, ok, label: checkLabel(tags.check.id, tags.check.value) };
      if (tags.lock && !ok) choice.disabled = true;
    }
    if (tags.exit) choice.exit = true;
    return choice;
  });
  view.lines = lines;
  view.choices = choices;
  view.ended = choices.length === 0;
  if (inkErrors.length) {
    const msg = inkErrors.join('; ');
    inkErrors = [];
    throw new Error(`ink: ${msg}`);
  }
  return view;
}

/** Начать разговор с узла ink (`knot` или `knot.stitch`). */
export function startDialogue(knot: string, npcId?: string): DialogueView {
  const s = getStory();
  if (view && !view.ended) endDialogue();
  syncFlagsIn(s);
  pending = [];
  view = { knot, npcId, lines: [], choices: [], ended: false };
  setLocalVar(s, 'npc_id', npcId ?? '');
  setLocalVar(s, 'gender', getStoryBridge().gender());
  s.ChoosePathString(knot);
  storyEvents.emit('dialogueStarted', { knot, npcId });
  return advance(s);
}

/** Выбрать вариант по `DialogueChoice.index`. Неактивный или несуществующий вариант — ошибка. */
export function choose(index: number): DialogueView {
  const s = getStory();
  if (!view || view.ended) throw new Error('Нет активного диалога');
  const c = view.choices.find((ch) => ch.index === index);
  if (!c) throw new Error(`Нет варианта ${index}`);
  if (c.disabled) throw new Error(`Вариант ${index} недоступен`);
  // Пройденная проверка навыка — опыт (spec 5.4), один раз за реплику (флаг xpcheck:…).
  if (c.check?.ok) {
    const b = getStoryBridge();
    const key = `xpcheck:${view.knot}:${c.check.skill}:${c.check.value}:${c.text.slice(0, 24)}`;
    if (!b.getFlag(key)) {
      b.setFlag(key, true);
      b.addXp(skillCheckXp(c.check.value));
    }
  }
  s.ChooseChoiceIndex(index);
  return advance(s);
}

/** Узел-меню разговора: к нему возвращаемся, когда варианты устарели. */
const HUBS = ['hub', 'trade_hub'] as const;

/**
 * Ответ на сдачу предметов и на отчёт: реплики из ink-функции `turnin(квест)`, без них — `fallback(квест)`.
 * Звать после того, как квесты продвинуты. Варианты собираются заново: вопросы о закрытом квесте уходят.
 */
export function deliveryReply(questIds: readonly string[], fallback: (questId: string) => string): DialogueView {
  if (!view) throw new Error('Диалог не начат');
  const s = getStory();
  const lines: string[] = [];
  for (const id of questIds) {
    const r = hasKnot('turnin') ? (s.EvaluateFunction('turnin', [id], true) as { output?: string } | null) : null;
    const own = (r?.output ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
    lines.push(...(own.length ? own : [fallback(id)]));
  }
  const root = view.knot.split('.')[0]!;
  const hub = view.ended ? undefined : HUBS.find((h) => s.KnotContainerWithName(root)?.namedContent.has(h));
  if (hub) {
    s.ChoosePathString(`${root}.${hub}`);
    advance(s);
    view.lines = [...lines, ...view.lines];
  } else view.lines = lines;
  return view;
}

/** Есть ли в истории узел (knot) с таким именем — например, пока сюжет M6 не написан. */
export function hasKnot(name: string): boolean {
  try {
    return !!getStory().KnotContainerWithName(name);
  } catch {
    return false;
  }
}

/** Текущее состояние разговора; null — разговора нет. */
export function currentView(): DialogueView | null {
  return view;
}

export function isDialogueActive(): boolean {
  return view !== null;
}

/**
 * Закрыть разговор: пишет состояние ink в игру, шлёт `dialogueEnded`, затем отложенные
 * `tradeRequested` / `combatRequested` из ink. Зовёт DialogueScene при закрытии окна.
 */
export function endDialogue(): void {
  if (!view) return;
  const ref: DialogueRef = { knot: view.knot, npcId: view.npcId };
  const actions = pending;
  view = null;
  pending = [];
  if (hasGame()) getGame().inkState = saveInkState();
  storyEvents.emit('dialogueEnded', ref);
  for (const a of actions) {
    if (a.type === 'trade') storyEvents.emit('tradeRequested', { npcId: a.npcId });
    else storyEvents.emit('combatRequested', { npcId: ref.npcId });
  }
}

// ── Сохранения ──────────────────────────────────────────────────────

/** Состояние ink для `GameState.inkState`. */
export function saveInkState(): string {
  return getStory().state.ToJson();
}

/** Восстановить состояние ink из сохранения; пусто — чистая история. Флаги игры главнее. */
export function loadInkState(json: string | undefined | null): void {
  if (!json) {
    resetStory();
    return;
  }
  const s = createStory();
  s.state.LoadJson(json);
  story = s;
  view = null;
  pending = [];
  syncFlagsIn(s);
}

/** Значение переменной ink (отладка, тесты). */
export function inkVariable(name: string): unknown {
  return getStory().variablesState.$(name);
}

// ── Связь с игрой ───────────────────────────────────────────────────

let boundGame: GameState | null = null;

/**
 * Смена языка: та же история на другом языке. Состояние (переменные, посещения) переносится — зеркала
 * совпадают по структуре; если не загрузилось, история начинается заново, а переменные берутся из флагов.
 * Текущий разговор не переносится: язык меняют только вне диалога.
 */
i18nEvents.on('changed', () => {
  if (override || !story) return;
  const json = story.state.ToJson();
  view = null;
  pending = [];
  try {
    loadInkState(json);
  } catch (e) {
    console.warn('[i18n] состояние ink не перенеслось, история заново', e);
    resetStory();
  }
});

/** Новая игра или загрузка: история из её inkState (или чистая). */
gameEvents.on('changed', (g) => {
  if (g === boundGame) return;
  boundGame = g;
  loadInkState(g.inkState);
});

/** Флаг поменяли снаружи (квесты, карта) — переносим в переменную ink с тем же именем. */
gameEvents.on('flagChanged', ({ name, value }) => {
  if (!story || value === undefined || LOCAL_VARS.has(name) || !story.variablesState.GlobalVariableExistsWithName(name)) return;
  if (story.variablesState.$(name) === value) return;
  syncingIn = true;
  try {
    story.variablesState.$(name, value);
  } finally {
    syncingIn = false;
  }
});
