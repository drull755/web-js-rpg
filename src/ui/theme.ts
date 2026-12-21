/**
 * Визуальная тема интерфейса (spec 10.3): люминофорный монохром терминалов и КПК + грубый «металл» HUD.
 * Модуль без зависимости от Phaser: цвета, шрифт, размеры и пользовательские настройки темы.
 */
import { EventBus } from '../core/events';

/** Доля высоты экрана под нижнюю HUD-панель. Сцена карты отступает от низа на ту же величину. */
export const HUD_HEIGHT_RATIO = 0.22;

/** Высота HUD-панели в CSS-пикселях для экрана высотой `screenHeight` (одно округление для всех сцен). */
export function hudHeight(screenHeight: number): number {
  return Math.round(screenHeight * HUD_HEIGHT_RATIO);
}

/** Пиксельный моноширинный шрифт с кириллицей (GNU Unifont, OFL 1.1), запасной — системный моноширинный. */
export const FONT_FAMILY = '"Dust Unifont", "Courier New", monospace';

/**
 * Размеры шрифта в CSS-пикселях. Unifont нарисован в сетке 8×16: чётким он остаётся на 16 и 32 px
 * (и на 24 px при DPR 2). Других размеров не берём. Минимум на экране — 14 px (spec 10.4).
 */
export const FONT_SIZE = {
  small: 16,
  body: 16,
  large: 24,
  heading: 24,
  title: 32,
} as const;

/** Минимальный размер тач-цели, CSS-пиксели (≈ 48 dp, spec 10.4). */
export const MIN_TOUCH = 48;

/** Цвет как число (для Graphics) и как CSS-строка (для Text и canvas). */
export interface Tone {
  num: number;
  css: string;
}

function tone(hex: string): Tone {
  return { num: parseInt(hex.slice(1), 16), css: hex };
}

/** Режим люминофора: основной зелёный или альтернативный янтарный. */
export type PhosphorMode = 'green' | 'amber';

export interface Phosphor {
  /** Яркий основной цвет текста и рамок. */
  bright: Tone;
  /** Обычный текст. */
  main: Tone;
  /** Приглушённый: неактивные пункты, подписи. */
  dim: Tone;
  /** Совсем тёмный оттенок: сетки, фон выделения. */
  dark: Tone;
  /** Фон экрана — почти чёрный с оттенком люминофора. */
  screen: Tone;
}

export const PHOSPHORS: Record<PhosphorMode, Phosphor> = {
  green: {
    bright: tone('#b6ffc8'),
    main: tone('#3cff6e'),
    dim: tone('#1f8a3c'),
    dark: tone('#0d3318'),
    screen: tone('#050b07'),
  },
  amber: {
    bright: tone('#ffe2a8'),
    main: tone('#ffb43c'),
    dim: tone('#9a6420'),
    dark: tone('#3a240a'),
    screen: tone('#0b0804'),
  },
};

/** Палитра «железа»: HUD, корпус КПК, рамка терминала. */
export const METAL = {
  darkest: tone('#0e0d0c'),
  dark: tone('#1d1b19'),
  base: tone('#34312d'),
  light: tone('#4d4842'),
  highlight: tone('#7a7268'),
  rivet: tone('#8a8176'),
  rust: tone('#7a3b1a'),
  rustLight: tone('#a85a2a'),
  /** Утопленное «окно» под индикаторы и лог. */
  well: tone('#070807'),
  /** Краска маркировки на кнопках. */
  paint: tone('#d8cdb8'),
  warning: tone('#e0402a'),
} as const;

/** Пользовательские настройки внешнего вида. */
export interface ThemeSettings {
  phosphor: PhosphorMode;
  /** Сканлайны, виньетка и свечение на экранах меню и КПК. */
  crtEffects: boolean;
}

export const DEFAULT_SETTINGS: ThemeSettings = { phosphor: 'green', crtEffects: true };

const STORAGE_KEY = 'dustBelt.ui.theme';

/** Минимальный интерфейс хранилища — подменяется в тестах. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStorage(): KeyValueStorage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined; // приватный режим или запрет хранилища в WebView
  }
}

/** Разбирает сохранённые настройки, игнорируя мусор и неизвестные значения. */
export function parseSettings(raw: string | null): ThemeSettings {
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    const data = JSON.parse(raw) as Partial<Record<keyof ThemeSettings, unknown>>;
    return {
      phosphor: data.phosphor === 'amber' || data.phosphor === 'green' ? data.phosphor : DEFAULT_SETTINGS.phosphor,
      crtEffects: typeof data.crtEffects === 'boolean' ? data.crtEffects : DEFAULT_SETTINGS.crtEffects,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export type ThemeEvents = { changed: ThemeSettings };

/** Текущая тема: читается из localStorage при старте, изменения сразу сохраняются и рассылаются. */
export class ThemeStore {
  readonly events = new EventBus<ThemeEvents>();
  private current: ThemeSettings;

  constructor(private readonly storage: KeyValueStorage | undefined = defaultStorage()) {
    let raw: string | null = null;
    try {
      raw = storage?.getItem(STORAGE_KEY) ?? null;
    } catch {
      raw = null;
    }
    this.current = parseSettings(raw);
  }

  get settings(): Readonly<ThemeSettings> {
    return this.current;
  }

  get phosphor(): Phosphor {
    return PHOSPHORS[this.current.phosphor];
  }

  update(patch: Partial<ThemeSettings>): void {
    this.current = { ...this.current, ...patch };
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.current));
    } catch {
      // хранилище недоступно — настройка проживёт до перезапуска
    }
    this.events.emit('changed', this.current);
  }

  togglePhosphor(): void {
    this.update({ phosphor: this.current.phosphor === 'green' ? 'amber' : 'green' });
  }

  toggleCrt(): void {
    this.update({ crtEffects: !this.current.crtEffects });
  }
}

export const theme = new ThemeStore();
