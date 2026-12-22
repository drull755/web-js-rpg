/**
 * Движок квестов (spec 8): квесты — конечные автоматы поверх GameState.quests.
 * Другие системы шлют события через notify(); движок продвигает цели текущих стадий, проверяет
 * переходы, применяет эффекты (опыт, предметы, жетоны, репутация, флаги), пишет в лог HUD
 * и рассылает questEvents + gameEvents.questChanged. Чистый TS, без Phaser.
 */
import { t, type StringKey } from '../core/i18n';
import { EventBus } from '../core/events';
import { addRep, gameEvents, getGame, hasGame, locationDiff, notifyQuestChanged, setFlag } from '../model/game';
import type { QuestState } from '../model/gameState';
import { addXp } from '../model/character';
import { findItemDef } from '../model/content';
import { addItem, countItem, emptyInventory, removeItem } from '../model/inventory';
import { notifyPlayerChanged } from '../model/session';
import type { Inventory } from '../model/types';
import { log } from '../ui/events';
import { locName } from '../world/names';
import { attachQuestPois } from './procedural';
import { ensureQuestLocations } from '../world/questLocations';
import { getQuestDef, manualQuestDefs, persistQuestDef } from './registry';
import type { Condition, Effect, Objective, QuestDef, QuestEvent, QuestStage, QuestStatusName } from './types';

export type QuestEvents = {
  started: QuestState;
  /** Прогресс целей или смена стадии. */
  updated: QuestState;
  completed: QuestState;
  failed: QuestState;
};

export const questEvents = new EventBus<QuestEvents>();

/** Флаг с id отслеживаемого квеста (маркер цели на карте рисует мир). */
export const TRACKED_FLAG = 'trackedQuest';

// ── Хранилище ───────────────────────────────────────────────────────

function store(): QuestState[] {
  return getGame().quests;
}

function findState(id: string): QuestState | undefined {
  if (!hasGame()) return undefined;
  return store().find((q) => q.id === id);
}

function today(): number {
  return hasGame() ? getGame().time.day : 1;
}

function inventory(): Inventory | undefined {
  return hasGame() ? getGame().player.inventory : undefined;
}

// ── Текст ───────────────────────────────────────────────────────────

function tx(key: StringKey, vars: Record<string, string | number> = {}): string {
  return t(key).replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

export function factionName(id: string): string {
  const key = `quest.faction.${id}` as StringKey;
  const s = t(key);
  return s ?? id;
}

// ── Цели ────────────────────────────────────────────────────────────

/** Сколько нужно набрать в progress[id], чтобы цель считалась выполненной. */
export function objectiveNeed(o: Objective): number {
  if (o.type === 'kill') return o.npc ? 1 : Math.max(1, o.count ?? 1);
  if (o.type === 'fetch' && !o.deliverTo) return Math.max(1, o.count);
  return 1;
}

/** Ключ прогресса «сколько предметов есть» у fetch с доставкой. */
const haveKey = (o: Objective) => `${o.id}.have`;

export function isObjectiveDone(q: QuestState, o: Objective): boolean {
  return (q.progress[o.id] ?? 0) >= objectiveNeed(o);
}

/** Счётчик для журнала: [сейчас, нужно] или undefined для целей без счётчика. */
export function objectiveCounter(q: QuestState, o: Objective): [number, number] | undefined {
  if (o.type === 'kill' && !o.npc && (o.count ?? 1) > 1) return [Math.min(q.progress[o.id] ?? 0, o.count ?? 1), o.count ?? 1];
  if (o.type === 'fetch' && o.count > 1) {
    const have = o.deliverTo ? (isObjectiveDone(q, o) ? o.count : (q.progress[haveKey(o)] ?? 0)) : (q.progress[o.id] ?? 0);
    return [Math.min(have, o.count), o.count];
  }
  return undefined;
}

export function currentStage(q: QuestState, def = getQuestDef(q.id)): QuestStage | undefined {
  return def?.stages.find((s) => s.id === q.stage);
}

function stageDone(q: QuestState, stage: QuestStage): boolean {
  if (stage.objectives.length === 0) return false;
  if (stage.mode === 'anyOf') return stage.objectives.some((o) => isObjectiveDone(q, o));
  const required = stage.objectives.filter((o) => !o.optional);
  return required.length > 0 && required.every((o) => isObjectiveDone(q, o));
}

// ── Условия ─────────────────────────────────────────────────────────

function flagTruthy(v: unknown): boolean {
  return v !== undefined && v !== false && v !== 0 && v !== '';
}

export function checkCondition(c: Condition, q?: QuestState): boolean {
  if ('all' in c) return c.all.every((x) => checkCondition(x, q));
  if ('any' in c) return c.any.some((x) => checkCondition(x, q));
  if ('not' in c) return !checkCondition(c.not, q);
  if ('objective' in c) {
    if (!q) return false;
    const o = currentStage(q)?.objectives.find((x) => x.id === c.objective);
    return !!o && isObjectiveDone(q, o);
  }
  if (!hasGame()) return false;
  const g = getGame();
  if ('gender' in c) return g.player.character.gender === c.gender;
  if ('flag' in c) return c.value === undefined ? flagTruthy(g.flags[c.flag]) : g.flags[c.flag] === c.value;
  if ('rep' in c) {
    const v = g.factions[c.rep] ?? 0;
    return v >= (c.min ?? -Infinity) && v <= (c.max ?? Infinity);
  }
  if ('item' in c) return countItem(g.player.inventory, c.item) >= (c.count ?? 1);
  if ('quest' in c) {
    if (questStatus(c.quest) !== c.status) return false;
    return c.outcome === undefined || findState(c.quest)?.outcome === c.outcome;
  }
  return false;
}

// ── Эффекты ─────────────────────────────────────────────────────────

function removeItemsByDef(inv: Inventory, defId: string, count: number): number {
  let left = count;
  for (const s of [...inv.items]) {
    if (left <= 0) break;
    if (s.defId !== defId) continue;
    const n = Math.min(left, s.count);
    removeItem(inv, s.uid, n);
    left -= n;
  }
  return count - left;
}

function applyEffects(effects: Effect[] | undefined, q: QuestState | undefined): void {
  if (!effects?.length || !hasGame()) return;
  const g = getGame();
  let playerChanged = false;
  for (const e of effects) {
    switch (e.type) {
      case 'xp': {
        const { levelsGained } = addXp(g.player.character, e.amount);
        log(tx('quest.log.xp', { n: e.amount }));
        if (levelsGained > 0) log(tx('quest.log.levelUp', { level: g.player.character.level }));
        playerChanged = true;
        break;
      }
      case 'item': {
        const n = e.count ?? 1;
        const name = findItemDef(e.item)?.name ?? e.item;
        if (n > 0) {
          addItem(g.player.inventory, e.item, n);
          log(tx('quest.log.itemGot', { item: name, n }));
        } else if (n < 0) {
          const removed = removeItemsByDef(g.player.inventory, e.item, -n);
          if (removed > 0) log(tx('quest.log.itemLost', { item: name, n: removed }));
        }
        playerChanged = true;
        break;
      }
      case 'money': {
        const inv = g.player.inventory;
        const before = inv.money;
        inv.money = Math.max(0, inv.money + Math.floor(e.amount));
        const d = inv.money - before;
        if (d !== 0) log(tx(d > 0 ? 'quest.log.moneyGot' : 'quest.log.moneyLost', { n: Math.abs(d) }));
        playerChanged = true;
        break;
      }
      case 'rep': {
        addRep(e.faction, e.delta);
        log(tx('quest.log.rep', { faction: factionName(e.faction), delta: e.delta > 0 ? `+${e.delta}` : String(e.delta) }));
        break;
      }
      case 'flag':
        setFlag(e.flag, e.value);
        break;
      case 'note':
        if (q && !q.notes.includes(e.text)) q.notes.push(e.text);
        break;
      case 'startQuest':
        startQuest(e.quest);
        break;
      case 'failQuest':
        failQuest(e.quest);
        break;
    }
  }
  if (playerChanged) notifyPlayerChanged();
}

// ── Очередь событий (эффекты могут порождать новые события) ─────────

let depth = 0;
const queue: QuestEvent[] = [];

function batch<T>(fn: () => T): T {
  depth++;
  try {
    return fn();
  } finally {
    depth--;
    if (depth === 0 && queue.length > 0) {
      const ev = queue.shift() as QuestEvent;
      notify(ev);
    }
  }
}

// ── Изменения состояния ─────────────────────────────────────────────

function changed(q: QuestState, kind: keyof QuestEvents): void {
  questEvents.emit(kind, q);
  notifyQuestChanged(q);
}

/**
 * Сколько нужных врагов уже убито в месте цели. Враги не возрождаются, поэтому убитые до этой стадии тоже
 * считаются. Только для целей с типом врага: «любых» в месте могли перебить по другому заданию.
 * Старые сохранения не знают `slain` — там считаем убитых из группы, поставленной ради этой цели (questGroupId).
 */
function slainFor(q: QuestState, o: Objective): number {
  if (o.type !== 'kill' || o.npc || !o.enemyType || !o.location) return 0;
  const diff = getGame().locations[o.location];
  if (!diff) return 0;
  const group = `quest:${q.id}:${o.id}:`;
  return Math.max(diff.slain?.[o.enemyType] ?? 0, diff.killed.filter((id) => id.startsWith(group)).length);
}

/** Враг, нужный какому-нибудь заданию в этом месте, убит — запомнить, даже если задание ещё не взято. */
function recordKill(enemyType: string): void {
  const loc = getGame().currentLocation;
  const wanted = (o: Objective): boolean => o.type === 'kill' && o.enemyType === enemyType && o.location === loc;
  if (!loc || !manualQuestDefs().some((d) => d.stages.some((s) => s.objectives.some(wanted)))) return;
  const slain = (locationDiff(loc).slain ??= {});
  slain[enemyType] = (slain[enemyType] ?? 0) + 1;
}

/** Сверить цели стадии с текущим миром: предметы в инвентаре, флаги, текущая локация. */
function syncStage(q: QuestState, stage: QuestStage): boolean {
  if (!hasGame()) return false;
  const g = getGame();
  let dirty = false;
  for (const o of stage.objectives) {
    if (isObjectiveDone(q, o)) continue;
    if (o.type === 'fetch') {
      const have = Math.min(countItem(g.player.inventory, o.item), o.count);
      const key = o.deliverTo ? haveKey(o) : o.id;
      if ((q.progress[key] ?? 0) !== have) {
        q.progress[key] = have;
        dirty = true;
      }
    } else if (o.type === 'flag' && g.flags[o.flag] === o.value) {
      q.progress[o.id] = 1;
      dirty = true;
    } else if (o.type === 'kill') {
      const n = Math.min(slainFor(q, o), objectiveNeed(o));
      if (n > (q.progress[o.id] ?? 0)) {
        q.progress[o.id] = n;
        dirty = true;
      }
    } else if (o.type === 'goto' && g.currentLocation === o.location) {
      q.progress[o.id] = 1;
      dirty = true;
    }
  }
  return dirty;
}

function enterStage(q: QuestState, def: QuestDef, stageId: string): void {
  const stage = def.stages.find((s) => s.id === stageId);
  if (!stage) throw new Error(`Квест ${def.id}: нет стадии «${stageId}»`);
  q.stage = stageId;
  q.progress = {};
  applyEffects(stage.onEnter, q);
  syncStage(q, stage);
}

/** Если стадия выполнена — переход (возможно, цепочкой). */
function advance(q: QuestState, def: QuestDef): void {
  for (let guard = 0; guard < 32 && q.status === 'active'; guard++) {
    const stage = currentStage(q, def);
    if (!stage || !stageDone(q, stage)) return;
    const tr = (stage.next ?? []).find((n) => !n.when || checkCondition(n.when, q));
    if (!tr || tr.complete !== undefined) {
      finish(q, def, 'completed', tr?.complete || undefined);
      return;
    }
    if (tr.fail) {
      finish(q, def, 'failed');
      return;
    }
    if (tr.stage) {
      enterStage(q, def, tr.stage);
      log(tx('quest.log.updated', { title: def.title }));
      changed(q, 'updated');
    } else return;
  }
}

function finish(q: QuestState, def: QuestDef, status: 'completed' | 'failed', outcome?: string): void {
  if (q.status !== 'active') return;
  q.status = status;
  if (outcome) q.outcome = outcome;
  if (getTrackedQuest() === q.id) setFlag(TRACKED_FLAG, undefined);
  if (status === 'completed') {
    log(tx('quest.log.completed', { title: def.title }));
    if (outcome) setFlag(`${def.id}_outcome`, outcome);
    applyEffects(def.onComplete, q);
    if (outcome) applyEffects(def.outcomes?.[outcome]?.effects, q);
    changed(q, 'completed');
  } else {
    log(tx('quest.log.failed', { title: def.title }));
    setFlag(`${def.id}_outcome`, 'failed');
    applyEffects(def.onFail, q);
    changed(q, 'failed');
  }
}

// ── Публичный API ───────────────────────────────────────────────────

export function questStatus(id: string): QuestStatusName {
  return findState(id)?.status ?? 'none';
}

export function getQuestState(id: string): QuestState | undefined {
  return findState(id);
}

export function allQuests(): QuestState[] {
  return hasGame() ? [...store()] : [];
}

export function activeQuests(): QuestState[] {
  return allQuests().filter((q) => q.status === 'active');
}

/** Начать квест. false — нет такого определения или квест уже был. */
export function startQuest(id: string): boolean {
  if (!hasGame() || findState(id)) return false;
  const def = getQuestDef(id);
  if (!def || def.stages.length === 0) return false;
  return batch(() => {
    persistQuestDef(def);
    // квестовые локации: создать недостающие на глобальной карте и открыть
    if (def.locations) ensureQuestLocations(getGame().world, getGame().worldSeed, def.locations);
    attachQuestPois(def);
    const q: QuestState = { id, status: 'active', stage: '', progress: {}, notes: [], startedDay: today() };
    store().push(q);
    log(tx('quest.log.started', { title: def.title }));
    applyEffects(def.onStart, q);
    enterStage(q, def, (def.stages[0] as QuestStage).id);
    changed(q, 'started');
    advance(q, def);
    return true;
  });
}

/** Перевести активный квест в стадию (не начатый — начать). */
export function setQuestStage(id: string, stage: string): boolean {
  const def = getQuestDef(id);
  if (!def || !def.stages.some((s) => s.id === stage)) return false;
  if (questStatus(id) === 'none' && !startQuest(id)) return false;
  const q = findState(id);
  if (!q || q.status !== 'active') return false;
  return batch(() => {
    if (q.stage !== stage) {
      enterStage(q, def, stage);
      log(tx('quest.log.updated', { title: def.title }));
      changed(q, 'updated');
    }
    advance(q, def);
    return true;
  });
}

/** Отметить цель текущей стадии выполненной. */
export function completeObjective(questId: string, objectiveId: string): boolean {
  const q = findState(questId);
  const def = getQuestDef(questId);
  if (!q || !def || q.status !== 'active') return false;
  const o = currentStage(q, def)?.objectives.find((x) => x.id === objectiveId);
  if (!o) return false;
  if (isObjectiveDone(q, o)) return true;
  return batch(() => {
    q.progress[o.id] = objectiveNeed(o);
    log(tx('quest.log.updated', { title: def.title }));
    changed(q, 'updated');
    advance(q, def);
    return true;
  });
}

/** Завершить квест с исходом. Не начатый — засчитывается сразу (для сюжетных развилок). */
export function completeQuest(id: string, outcome?: string): boolean {
  const def = getQuestDef(id);
  if (!def || !hasGame()) return false;
  return batch(() => {
    if (questStatus(id) === 'none' && !startQuest(id)) return false;
    const q = findState(id);
    if (!q || q.status !== 'active') return false;
    finish(q, def, 'completed', outcome);
    return true;
  });
}

export function failQuest(id: string): boolean {
  const def = getQuestDef(id);
  const q = findState(id);
  if (!def || !q || q.status !== 'active') return false;
  return batch(() => {
    finish(q, def, 'failed');
    return true;
  });
}

/** Добавить заметку-улику в журнал квеста. */
export function addQuestNote(id: string, text: string): boolean {
  const q = findState(id);
  if (!q || q.notes.includes(text)) return false;
  q.notes.push(text);
  changed(q, 'updated');
  return true;
}

/** Проверка навыка у объекта в локации цели «дойти» уже пройдена — значит, игрок там был. */
function reachedBySkill(q: QuestState, stage: QuestStage, def: QuestDef, location: string): boolean {
  return stage.objectives.some((o) => o.type === 'skill' && isObjectiveDone(q, o) && objectiveLocation(o, def)?.locationId === location);
}

/**
 * Игрок вошёл в локацию или загрузил игру: засчитать цели «дойти до места». Сохранения, сделанные до
 * того, как карта стала сообщать о входе, лечатся здесь же: место засчитывается по пройденной в нём проверке,
 * цели-флаги, появившиеся в задании позже, — по уже стоящему флагу, а цели «перебить» — по убитым раньше.
 */
function onLocation(id: string | undefined): void {
  if (!hasGame()) return;
  if (id) notify({ type: 'enterLocation', locationId: id });
  for (const q of activeQuests()) {
    const def = getQuestDef(q.id);
    const stage = currentStage(q, def);
    if (!def || !stage) continue;
    for (const o of stage.objectives) {
      if (q.stage !== stage.id) break;
      if (isObjectiveDone(q, o)) continue;
      const reached = o.type === 'goto' && reachedBySkill(q, stage, def, o.location);
      // Флаг уже стоит, а цель о нём не знает: её добавили в задание после того, как игра была сохранена.
      const flagged = o.type === 'flag' && getGame().flags[o.flag] === o.value;
      if (reached || flagged || (o.type === 'kill' && slainFor(q, o) >= objectiveNeed(o))) completeObjective(q.id, o.id);
    }
  }
}
gameEvents.on('locationChanged', onLocation);

/** Проверить таймеры (вызывается сам при изменении игры; можно звать вручную). */
export function checkTimers(): void {
  if (!hasGame() || depth > 0) return;
  const day = today();
  for (const q of activeQuests()) {
    const def = getQuestDef(q.id);
    if (def?.timeLimitDays !== undefined && day >= q.startedDay + def.timeLimitDays) failQuest(q.id);
  }
}

/** Сколько дней осталось (undefined — без таймера). */
export function daysLeft(q: QuestState, def = getQuestDef(q.id)): number | undefined {
  if (def?.timeLimitDays === undefined) return undefined;
  return Math.max(0, q.startedDay + def.timeLimitDays - today());
}

/** Событие от карты, диалогов, инвентаря и т. п. */
export function notify(ev: QuestEvent): void {
  if (!hasGame()) return;
  if (depth > 0) {
    queue.push(ev);
    return;
  }
  batch(() => {
    if (ev.type === 'kill') recordKill(ev.enemyDefId);
    for (const q of activeQuests()) {
      const def = getQuestDef(q.id);
      if (!def || q.status !== 'active') continue;
      if (failsOn(def, q, ev)) {
        finish(q, def, 'failed');
        continue;
      }
      const stage = currentStage(q, def);
      if (!stage) continue;
      if (applyEvent(q, stage, ev)) {
        log(tx('quest.log.updated', { title: def.title }));
        changed(q, 'updated');
        advance(q, def);
      }
    }
  });
}

function failsOn(def: QuestDef, q: QuestState, ev: QuestEvent): boolean {
  const f = def.failOn;
  if (!f) return false;
  if (ev.type === 'kill' && ev.npcId && f.npcDead?.includes(ev.npcId)) {
    const isTarget = currentStage(q, def)?.objectives.some((o) => o.type === 'kill' && o.npc === ev.npcId);
    return !isTarget;
  }
  if (ev.type === 'flag' && f.flags) {
    return f.flags.some((x) => x.flag === ev.name && (x.value === undefined ? flagTruthy(ev.value) : x.value === ev.value));
  }
  return false;
}

/** Применить событие к целям стадии; true — что-то изменилось. */
function applyEvent(q: QuestState, stage: QuestStage, ev: QuestEvent): boolean {
  let dirty = false;
  const loc = hasGame() ? getGame().currentLocation : undefined;
  const mark = (o: Objective) => {
    q.progress[o.id] = objectiveNeed(o);
    dirty = true;
  };
  for (const o of stage.objectives) {
    if (isObjectiveDone(q, o)) continue;
    switch (o.type) {
      case 'kill':
        if (ev.type !== 'kill') break;
        if (o.npc) {
          if (ev.npcId === o.npc) mark(o);
        } else if ((!o.enemyType || o.enemyType === ev.enemyDefId) && (!o.location || o.location === loc)) {
          q.progress[o.id] = (q.progress[o.id] ?? 0) + 1;
          dirty = true;
        }
        break;
      case 'goto':
        if (ev.type === 'enterLocation' && ev.locationId === o.location) mark(o);
        break;
      case 'talk':
        if (ev.type === 'talk' && ev.npcId === o.npc && (!o.knot || o.knot === ev.knot) && !(o.report && ev.deliver === false)) mark(o);
        break;
      case 'flag':
        if (ev.type === 'flag' && ev.name === o.flag && ev.value === o.value) mark(o);
        break;
      case 'skill':
        if (ev.type === 'skillCheck' && ev.ok && ev.target === o.target && (ev.skill === o.skill || o.alt?.some((a) => a.skill === ev.skill))) mark(o);
        break;
      case 'fetch': {
        const inv = inventory();
        if (!inv) break;
        if (ev.type === 'pickup' && ev.itemId === o.item) dirty = syncStage(q, { ...stage, objectives: [o] }) || dirty;
        if (ev.type === 'talk' && ev.deliver !== false && o.deliverTo && ev.npcId === o.deliverTo && countItem(inv, o.item) >= o.count) {
          if (o.consume !== false) {
            removeItemsByDef(inv, o.item, o.count);
            log(tx('quest.log.itemLost', { item: findItemDef(o.item)?.name ?? o.item, n: o.count }));
            notifyPlayerChanged();
          }
          mark(o);
        }
        break;
      }
    }
  }
  return dirty;
}

// ── Отслеживание и цель на карте ────────────────────────────────────

export function getTrackedQuest(): string | undefined {
  if (!hasGame()) return undefined;
  const v = getGame().flags[TRACKED_FLAG];
  return typeof v === 'string' ? v : undefined;
}

/** Отметить квест на карте (undefined — снять отметку). */
export function trackQuest(id: string | undefined): void {
  setFlag(TRACKED_FLAG, id);
}

export function locationName(id: string, def?: QuestDef): string {
  const w = hasGame() ? getGame().world.locations[id] : undefined;
  const name = w?.name ?? def?.locations?.[id]?.name;
  return name ? locName({ id, name }) : id;
}

export interface QuestTarget {
  locationId: string;
  /** id POI / NPC / объекта внутри локации, если известен. */
  poi?: string;
  /** Игрок знает, где это (локация открыта на глобальной карте или он уже там). */
  known: boolean;
}

/** Локация первой невыполненной цели текущей стадии; если цели места не знают — место стадии (`where`). */
/** Что игрок может прямо сейчас отдать этому NPC по активным квестам (цели fetch с deliverTo). */
export function pendingDeliveries(npcId: string): { questId: string; item: string; count: number }[] {
  const inv = hasGame() ? inventory() : undefined;
  if (!inv) return [];
  const out: { questId: string; item: string; count: number }[] = [];
  for (const q of activeQuests()) {
    const stage = currentStage(q);
    for (const o of stage?.objectives ?? []) {
      if (o.type === 'fetch' && o.deliverTo === npcId && !isObjectiveDone(q, o) && countItem(inv, o.item) >= o.count) {
        out.push({ questId: q.id, item: o.item, count: o.count });
      }
    }
  }
  return out;
}

/** О чём игрок может прямо сейчас отчитаться этому NPC (цели talk с report). */
export function pendingReports(npcId: string): { questId: string; text: string }[] {
  return activeQuests().flatMap((q) =>
    (currentStage(q)?.objectives ?? []).flatMap((o) => (o.type === 'talk' && o.report && o.npc === npcId && !isObjectiveDone(q, o) ? [{ questId: q.id, text: o.text }] : [])),
  );
}

export function questTarget(id: string): QuestTarget | undefined {
  const q = findState(id);
  const def = getQuestDef(id);
  if (!q || !def || q.status !== 'active') return undefined;
  const stage = currentStage(q, def);
  if (!stage) return undefined;
  for (const o of stage.objectives) {
    if (isObjectiveDone(q, o) || o.hidden) continue;
    const t = objectiveLocation(o, def);
    if (t) return { ...t, known: isLocationKnown(t.locationId) };
  }
  return stage.where ? { locationId: stage.where, known: isLocationKnown(stage.where) } : undefined;
}

function npcLocation(npcId: string, def: QuestDef): string | undefined {
  if (hasGame()) {
    const placed = getGame().npcs.filter((n) => n.npcId === npcId);
    const p = placed.find((n) => def.locations?.[n.locationId]) ?? placed[0];
    if (p) return p.locationId;
  }
  for (const [loc, l] of Object.entries(def.locations ?? {})) if (l.pois?.some((p) => p.npcId === npcId)) return loc;
  return undefined;
}

export function objectiveLocation(o: Objective, def: QuestDef): { locationId: string; poi?: string } | undefined {
  switch (o.type) {
    case 'goto':
      return { locationId: o.location, poi: o.poi };
    case 'kill': {
      if (o.location) return { locationId: o.location };
      const loc = o.npc ? npcLocation(o.npc, def) : undefined;
      return loc ? { locationId: loc, poi: o.npc } : undefined;
    }
    case 'talk': {
      const loc = npcLocation(o.npc, def);
      return loc ? { locationId: loc, poi: o.npc } : undefined;
    }
    case 'fetch': {
      if (o.deliverTo && countItem(inventory() ?? emptyInventory(), o.item) >= o.count) {
        const loc = npcLocation(o.deliverTo, def);
        if (loc) return { locationId: loc, poi: o.deliverTo };
      }
      for (const [loc, l] of Object.entries(def.locations ?? {}))
        if (l.pois?.some((p) => p.itemId === o.item)) return { locationId: loc, poi: l.pois.find((p) => p.itemId === o.item)?.id };
      return undefined;
    }
    case 'skill':
      for (const [loc, l] of Object.entries(def.locations ?? {}))
        if (l.pois?.some((p) => p.id === o.target)) return { locationId: loc, poi: o.target };
      return undefined;
    default:
      return undefined;
  }
}

function isLocationKnown(id: string): boolean {
  if (!hasGame()) return false;
  const g = getGame();
  return g.currentLocation === id || g.world.locations[id]?.discovered === true;
}

// ── Подписки на игру ────────────────────────────────────────────────

gameEvents.on('flagChanged', ({ name, value }) => {
  if (name === TRACKED_FLAG || name.startsWith('qdef_')) return;
  notify({ type: 'flag', name, value });
  if (flagTruthy(value)) autoStart((f) => f === name);
});
gameEvents.on('changed', (g) => {
  checkTimers();
  autoStart((f) => flagTruthy(g.flags[f]));
});

/** Начать сюжетные квесты, чей флаг `autoStart` выставлен (новый флаг или загрузка сохранения). */
function autoStart(due: (flag: string) => boolean): void {
  if (!hasGame()) return;
  for (const d of manualQuestDefs()) if (d.autoStart && due(d.autoStart)) startQuest(d.id);
}
