/**
 * Шина событий интерфейса. Игровые системы ничего не знают о сценах HUD и КПК: они пишут в лог
 * и сообщают о HP/ОД через эти события, а UIScene и PdaScene подписываются на них.
 */
import { EventBus } from '../core/events';

/** Вкладки КПК. `sys` — системное меню (кнопка «МЕНЮ»). */
export type PdaTab = 'stat' | 'inv' | 'journal' | 'map' | 'sys';

export interface Meter {
  current: number;
  max: number;
}

export interface WeaponInfo {
  /** Короткое имя для слота HUD. */
  name: string;
  /** Патроны «в магазине/всего» или пусто для оружия без патронов. */
  ammo?: string;
}

export type UiEvents = {
  /** Новая строка лога событий. */
  log: string;
  hp: Meter;
  /** ОД в бою; `null` — вне боя, индикатор скрыт. */
  ap: Meter | null;
  weapon: WeaponInfo | null;
  /** Попросить открыть КПК на вкладке. */
  openPda: PdaTab;
  /** КПК открыт (true) или закрыт (false) — например, чтобы карта не реагировала на ввод. */
  pdaVisible: boolean;
};

export const uiEvents = new EventBus<UiEvents>();

/** Сколько строк лога помнить (для развёрнутого лога и пересоздания HUD). */
export const LOG_HISTORY = 50;

const history: string[] = [];

/** Записать строку в лог событий HUD. */
export function log(text: string): void {
  history.push(text);
  if (history.length > LOG_HISTORY) history.splice(0, history.length - LOG_HISTORY);
  uiEvents.emit('log', text);
}

/** Последние `count` строк лога, от старых к новым. */
export function recentLog(count = LOG_HISTORY): readonly string[] {
  return history.slice(-count);
}

/** Последнее известное состояние HUD — чтобы пересозданный HUD сразу показал актуальные значения. */
export const hudState: { hp: Meter; ap: Meter | null; weapon: WeaponInfo | null } = {
  hp: { current: 30, max: 30 },
  ap: null,
  weapon: null,
};
uiEvents.on('hp', (v) => (hudState.hp = v));
uiEvents.on('ap', (v) => (hudState.ap = v));
uiEvents.on('weapon', (v) => (hudState.weapon = v));
