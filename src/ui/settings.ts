/**
 * Игровые настройки (M7), кроме внешнего вида терминала (тот — в theme.ts): скорость анимаций боя,
 * скорость печати текста, визуальные эффекты, тряска камеры, вибрация. Модуль без Phaser.
 * Хранятся в localStorage (`dustBelt.settings`), на сохранения не влияют.
 */
import { EventBus } from '../core/events';
import type { KeyValueStorage } from './theme';

/** Скорость анимаций боя: обычная, быстрая (×2), мгновенная (без анимаций). */
export type CombatSpeedSetting = 'normal' | 'fast' | 'instant';
/** Скорость печати текста в терминалах и диалогах. */
export type TextSpeedSetting = 'slow' | 'normal' | 'fast' | 'instant';

export interface GameSettings {
  combatSpeed: CombatSpeedSetting;
  textSpeed: TextSpeedSetting;
  /** Визуальные эффекты: частицы, вспышки, переходы, подсветка. */
  effects: boolean;
  /** Тряска камеры (отдельно от остальных эффектов). */
  shake: boolean;
  /** Тактильный отклик (navigator.vibrate), если устройство умеет. */
  vibration: boolean;
}

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  combatSpeed: 'normal',
  textSpeed: 'normal',
  effects: true,
  shake: true,
  vibration: true,
};

export const COMBAT_SPEEDS: readonly CombatSpeedSetting[] = ['normal', 'fast', 'instant'];
export const TEXT_SPEEDS: readonly TextSpeedSetting[] = ['slow', 'normal', 'fast', 'instant'];

export const SETTINGS_STORAGE_KEY = 'dustBelt.settings';

function pick<T extends string>(v: unknown, allowed: readonly T[], def: T): T {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : def;
}

const bool = (v: unknown, def: boolean): boolean => (typeof v === 'boolean' ? v : def);

/** Разбирает сохранённые настройки, игнорируя мусор и неизвестные значения. */
export function parseGameSettings(raw: string | null): GameSettings {
  const d = DEFAULT_GAME_SETTINGS;
  if (!raw) return { ...d };
  try {
    const data = JSON.parse(raw) as Partial<Record<keyof GameSettings, unknown>> | null;
    if (!data || typeof data !== 'object') return { ...d };
    return {
      combatSpeed: pick(data.combatSpeed, COMBAT_SPEEDS, d.combatSpeed),
      textSpeed: pick(data.textSpeed, TEXT_SPEEDS, d.textSpeed),
      effects: bool(data.effects, d.effects),
      shake: bool(data.shake, d.shake),
      vibration: bool(data.vibration, d.vibration),
    };
  } catch {
    return { ...d };
  }
}

/** Множитель скорости анимаций боя для CombatFx: 1 — обычно, 2 — быстро, 0 — мгновенно. */
export function combatSpeedFactor(s: CombatSpeedSetting): 1 | 2 | 0 {
  return s === 'fast' ? 2 : s === 'instant' ? 0 : 1;
}

const TEXT_MULT: Record<TextSpeedSetting, number> = { slow: 0.5, normal: 1, fast: 2.5, instant: Infinity };

/** Символов в секунду с учётом настройки; Infinity — печатать сразу. */
export function textCps(base: number, s: TextSpeedSetting): number {
  return base * TEXT_MULT[s];
}

/** Следующее значение по кругу (для пунктов меню). */
export function cycle<T>(list: readonly T[], cur: T): T {
  const i = list.indexOf(cur);
  return list[(i + 1) % list.length]!;
}

export type GameSettingsEvents = { changed: GameSettings };

function defaultStorage(): KeyValueStorage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

export class GameSettingsStore {
  readonly events = new EventBus<GameSettingsEvents>();
  private current: GameSettings;

  constructor(private readonly storage: KeyValueStorage | undefined = defaultStorage()) {
    let raw: string | null = null;
    try {
      raw = storage?.getItem(SETTINGS_STORAGE_KEY) ?? null;
    } catch {
      raw = null;
    }
    this.current = parseGameSettings(raw);
  }

  get settings(): Readonly<GameSettings> {
    return this.current;
  }

  /** Эффекты включены (частицы, вспышки, переходы). */
  get fx(): boolean {
    return this.current.effects;
  }

  update(patch: Partial<GameSettings>): void {
    this.current = { ...this.current, ...patch };
    try {
      this.storage?.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.current));
    } catch {
      // хранилище недоступно — настройка проживёт до перезапуска
    }
    this.events.emit('changed', this.current);
  }

  cycleCombatSpeed(): void {
    this.update({ combatSpeed: cycle(COMBAT_SPEEDS, this.current.combatSpeed) });
  }

  cycleTextSpeed(): void {
    this.update({ textSpeed: cycle(TEXT_SPEEDS, this.current.textSpeed) });
  }

  toggle(key: 'effects' | 'shake' | 'vibration'): void {
    this.update({ [key]: !this.current[key] });
  }
}

export const gameSettings = new GameSettingsStore();
