/**
 * Мост ink → игра: всё, что вызывают внешние функции ink (навыки, предметы, флаги, репутация,
 * квесты, опыт). Чистый TS, без Phaser.
 *
 * Квесты — через публичный API `src/quests` (startQuest, questStatus…).
 * Тесты могут подменить мост целиком или частично: `setStoryBridge({ skill: () => 80 })`.
 */
import { addXp, effectiveAttributes, skillValue } from '../model/character';
import { t, tk } from '../core/i18n';
import { findItemDef } from '../model/content';
import { TURN_MINUTES } from '../model/effects';
import { addRep, getFlag, getRep, hasGame, setFlag, type FlagValue } from '../model/game';
import { addItem, countItem, removeItem } from '../model/inventory';
import { getPlayer, notifyPlayerChanged } from '../model/session';
import { ATTRIBUTES, SKILLS, type AttributeId, type SkillId } from '../model/types';
import * as quests from '../quests';
import { log } from '../ui/events';
import { tf } from '../ui/format';

export type QuestStatusName = 'none' | 'active' | 'completed' | 'failed';

export interface StoryBridge {
  skill(id: string): number;
  attr(id: string): number;
  /** Пол героя: 'm' | 'f'. */
  gender(): 'm' | 'f';
  itemCount(id: string): number;
  giveItem(id: string, n: number): void;
  /** Забирает до n штук, возвращает сколько забрали. */
  takeItem(id: string, n: number): number;
  money(): number;
  giveMoney(n: number): void;
  /** false — жетонов не хватает, ничего не списано. */
  takeMoney(n: number): boolean;
  getFlag(name: string): FlagValue | undefined;
  setFlag(name: string, value: FlagValue | undefined): void;
  rep(faction: string): number;
  addRep(faction: string, delta: number): void;
  startQuest(id: string): void;
  questStatus(id: string): QuestStatusName;
  setQuestStage(id: string, stage: string): void;
  completeObjective(quest: string, objective: string): void;
  completeQuest(id: string, outcome?: string): void;
  failQuest(id: string): void;
  /** Урон вне боя: ОЗ не ниже 1. */
  hurt(n: number): void;
  /** Временная поправка атрибута на `hours` часов (src/model/effects.ts). */
  debuff(id: string, attr: string, add: number, hours: number): void;
  addXp(n: number): void;
}

// ── Игрок ───────────────────────────────────────────────────────────

const isSkill = (id: string): id is SkillId => (SKILLS as readonly string[]).includes(id);
const isAttr = (id: string): id is AttributeId => (ATTRIBUTES as readonly string[]).includes(id);

function itemName(id: string): string {
  return findItemDef(id)?.name ?? id;
}

function playerChanged(): void {
  notifyPlayerChanged();
}

export const gameBridge: StoryBridge = {
  skill(id) {
    if (!hasGame() || !isSkill(id)) return 0;
    return skillValue(getPlayer().character, id);
  },
  attr(id) {
    if (!hasGame() || !isAttr(id)) return 0;
    return effectiveAttributes(getPlayer().character)[id];
  },
  gender() {
    return hasGame() && getPlayer().character.gender === 'f' ? 'f' : 'm';
  },
  itemCount(id) {
    return hasGame() ? countItem(getPlayer().inventory, id) : 0;
  },
  giveItem(id, n) {
    if (!hasGame() || n <= 0) return;
    if (!findItemDef(id)) {
      console.warn(`[story] give_item: неизвестный предмет ${id}`);
      return;
    }
    addItem(getPlayer().inventory, id, n);
    log(tf('story.log.itemGot', { item: itemName(id), n }));
    playerChanged();
  },
  takeItem(id, n) {
    if (!hasGame() || n <= 0) return 0;
    const inv = getPlayer().inventory;
    let left = n;
    for (const st of [...inv.items]) {
      if (left <= 0) break;
      if (st.defId !== id) continue;
      const removed = removeItem(inv, st.uid, left);
      left -= removed?.count ?? 0;
    }
    const taken = n - left;
    if (taken > 0) {
      log(tf('story.log.itemLost', { item: itemName(id), n: taken }));
      playerChanged();
    }
    return taken;
  },
  money() {
    return hasGame() ? getPlayer().inventory.money : 0;
  },
  giveMoney(n) {
    if (!hasGame() || n <= 0) return;
    getPlayer().inventory.money += Math.floor(n);
    log(tf('story.log.moneyGot', { n: Math.floor(n) }));
    playerChanged();
  },
  takeMoney(n) {
    if (!hasGame()) return false;
    const inv = getPlayer().inventory;
    const amount = Math.floor(n);
    if (amount <= 0) return true;
    if (inv.money < amount) return false;
    inv.money -= amount;
    log(tf('story.log.moneyLost', { n: amount }));
    playerChanged();
    return true;
  },
  getFlag(name) {
    return hasGame() ? getFlag(name) : undefined;
  },
  setFlag(name, value) {
    if (hasGame()) setFlag(name, value);
  },
  rep(faction) {
    return hasGame() ? getRep(faction) : 0;
  },
  addRep(faction, delta) {
    if (hasGame()) addRep(faction, delta);
  },
  startQuest(id) {
    quests.startQuest(id);
  },
  questStatus(id) {
    return quests.questStatus(id);
  },
  setQuestStage(id, stage) {
    quests.setQuestStage(id, stage);
  },
  completeObjective(quest, objective) {
    quests.completeObjective(quest, objective);
  },
  completeQuest(id, outcome) {
    quests.completeQuest(id, outcome);
  },
  failQuest(id) {
    quests.failQuest(id);
  },
  hurt(n) {
    if (!hasGame() || n <= 0) return;
    const c = getPlayer().character;
    const lost = Math.min(Math.floor(n), c.hp - 1);
    if (lost <= 0) return;
    c.hp -= lost;
    log(t('story.log.hurt', { n: lost }));
    playerChanged();
  },
  debuff(id, a, add, hours) {
    if (!hasGame() || !isAttr(a) || hours <= 0) return;
    const c = getPlayer().character;
    c.effects = [
      ...(c.effects ?? []).filter((e) => e.id !== id),
      { id, turnsLeft: Math.round((hours * 60) / TURN_MINUTES), modifiers: [{ target: a, add }] },
    ];
    log(tk(`effect.${id}.start`, { n: add, h: hours }));
    playerChanged();
  },
  addXp(n) {
    if (!hasGame() || n <= 0) return;
    addXp(getPlayer().character, n);
    log(tf('story.log.xp', { n: Math.floor(n) }));
    playerChanged();
  },
};

let bridge: StoryBridge = gameBridge;

export function getStoryBridge(): StoryBridge {
  return bridge;
}

/** Подменить мост (тесты). Частичный объект дополняется настоящим; null — вернуть настоящий. */
export function setStoryBridge(override: Partial<StoryBridge> | null): void {
  bridge = override ? { ...gameBridge, ...override } : gameBridge;
}
