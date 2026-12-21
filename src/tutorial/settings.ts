/**
 * Глобальная настройка «Подсказки вкл / выкл» (главное меню и КПК → СИСТ → НАСТРОЙКИ). Хранится в
 * localStorage (`dustBelt.tutorial`) и действует на все сохранения; у сохранения есть ещё свой флаг
 * `tut:hints` (см. state.ts). Модуль без Phaser.
 */
import { EventBus } from '../core/events';
import type { KeyValueStorage } from '../ui/theme';

export const TUTORIAL_STORAGE_KEY = 'dustBelt.tutorial';

export interface TutorialSettings {
  hints: boolean;
}

export function parseTutorialSettings(raw: string | null): TutorialSettings {
  try {
    const data = raw ? (JSON.parse(raw) as Partial<Record<keyof TutorialSettings, unknown>> | null) : null;
    return { hints: typeof data?.hints === 'boolean' ? data.hints : true };
  } catch {
    return { hints: true };
  }
}

function defaultStorage(): KeyValueStorage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

export class TutorialSettingsStore {
  readonly events = new EventBus<{ changed: TutorialSettings }>();
  private current: TutorialSettings;

  constructor(private readonly storage: KeyValueStorage | undefined = defaultStorage()) {
    let raw: string | null = null;
    try {
      raw = storage?.getItem(TUTORIAL_STORAGE_KEY) ?? null;
    } catch {
      raw = null;
    }
    this.current = parseTutorialSettings(raw);
  }

  get hints(): boolean {
    return this.current.hints;
  }

  setHints(on: boolean): void {
    if (this.current.hints === on) return;
    this.current = { ...this.current, hints: on };
    try {
      this.storage?.setItem(TUTORIAL_STORAGE_KEY, JSON.stringify(this.current));
    } catch {
      // хранилище недоступно — настройка проживёт до перезапуска
    }
    this.events.emit('changed', this.current);
  }
}

export const tutorialSettings = new TutorialSettingsStore();
