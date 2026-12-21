/**
 * Игровые настройки (M7): разбор localStorage, сохранение, переключатели, множители скорости,
 * страницы меню настроек (на телефоне — не больше четырёх строк на экран).
 */
import { describe, expect, it } from 'vitest';
import {
  COMBAT_SPEEDS,
  DEFAULT_GAME_SETTINGS,
  GameSettingsStore,
  SETTINGS_STORAGE_KEY,
  TEXT_SPEEDS,
  combatSpeedFactor,
  cycle,
  parseGameSettings,
  textCps,
} from '../src/ui/settings';
import { SETTINGS_PAGES, settingsMenuItems, settingsPage, settingsTitle } from '../src/ui/settingsMenu';
import type { KeyValueStorage } from '../src/ui/theme';

function memStorage(init: Record<string, string> = {}): KeyValueStorage & { data: Record<string, string> } {
  const data = { ...init };
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v;
    },
  };
}

describe('parseGameSettings', () => {
  it('пусто или мусор — значения по умолчанию', () => {
    expect(parseGameSettings(null)).toEqual(DEFAULT_GAME_SETTINGS);
    expect(parseGameSettings('{oops')).toEqual(DEFAULT_GAME_SETTINGS);
    expect(parseGameSettings('null')).toEqual(DEFAULT_GAME_SETTINGS);
    expect(parseGameSettings('42')).toEqual(DEFAULT_GAME_SETTINGS);
  });

  it('берёт известные значения, неизвестные заменяет умолчанием', () => {
    const s = parseGameSettings(JSON.stringify({ combatSpeed: 'instant', textSpeed: 'warp', effects: false, shake: 'yes', vibration: false }));
    expect(s).toEqual({ ...DEFAULT_GAME_SETTINGS, combatSpeed: 'instant', effects: false, vibration: false });
  });
});

describe('GameSettingsStore', () => {
  it('читает из хранилища, пишет при изменении и рассылает событие', () => {
    const st = memStorage({ [SETTINGS_STORAGE_KEY]: JSON.stringify({ combatSpeed: 'fast' }) });
    const store = new GameSettingsStore(st);
    expect(store.settings.combatSpeed).toBe('fast');
    const seen: string[] = [];
    store.events.on('changed', (s) => seen.push(s.combatSpeed));
    store.cycleCombatSpeed();
    expect(store.settings.combatSpeed).toBe('instant');
    expect(JSON.parse(st.data[SETTINGS_STORAGE_KEY]!).combatSpeed).toBe('instant');
    store.cycleCombatSpeed();
    expect(seen).toEqual(['instant', 'normal']);
  });

  it('переключатели эффектов, тряски и вибрации независимы', () => {
    const store = new GameSettingsStore(memStorage());
    store.toggle('effects');
    expect(store.fx).toBe(false);
    expect(store.settings.shake).toBe(true);
    store.toggle('shake');
    store.toggle('vibration');
    expect(store.settings).toMatchObject({ effects: false, shake: false, vibration: false });
    const again = new GameSettingsStore(memStorage());
    expect(again.fx).toBe(true);
  });

  it('хранилище недоступно — работает в памяти', () => {
    const broken: KeyValueStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    const store = new GameSettingsStore(broken);
    expect(store.settings).toEqual(DEFAULT_GAME_SETTINGS);
    store.cycleTextSpeed();
    expect(store.settings.textSpeed).toBe('fast');
    expect(new GameSettingsStore(undefined).settings).toEqual(DEFAULT_GAME_SETTINGS);
  });
});

describe('скорости', () => {
  it('анимации боя: обычно ×1, быстро ×2, сразу — 0', () => {
    expect(COMBAT_SPEEDS.map(combatSpeedFactor)).toEqual([1, 2, 0]);
  });

  it('печать: медленнее, обычно, быстрее, сразу', () => {
    const cps = TEXT_SPEEDS.map((s) => textCps(100, s));
    expect(cps[0]).toBeLessThan(100);
    expect(cps[1]).toBe(100);
    expect(cps[2]).toBeGreaterThan(100);
    expect(Number.isFinite(cps[3]!)).toBe(false);
  });

  it('cycle идёт по кругу', () => {
    expect(cycle(TEXT_SPEEDS, 'instant')).toBe('slow');
    expect(cycle(COMBAT_SPEEDS, 'normal')).toBe('fast');
  });
});

describe('меню настроек', () => {
  it('страницы по ≤4 строки, «ДАЛЕЕ» листает, «НАЗАД» на последней', () => {
    let refreshed = 0;
    let back = 0;
    const host = { refresh: () => refreshed++, back: () => back++, switchLanguage: () => undefined };
    settingsPage.index = 0;
    const seen = new Set<string>();
    for (let p = 0; p < SETTINGS_PAGES; p++) {
      expect(settingsTitle()).toContain(`${p + 1}/${SETTINGS_PAGES}`);
      const items = settingsMenuItems(host);
      expect(items.length).toBeLessThanOrEqual(4);
      for (const it of items) seen.add(it.label);
      const last = items[items.length - 1]!;
      last.action!();
    }
    expect(back).toBe(1);
    expect(settingsPage.index).toBe(0);
    expect(refreshed).toBe(SETTINGS_PAGES - 1);
    expect(seen.size).toBeGreaterThanOrEqual(10);
  });

  it('язык в бою — неактивный пункт', () => {
    settingsPage.index = 0;
    const items = settingsMenuItems({ refresh: () => undefined, back: () => undefined });
    expect(items.some((i) => i.disabled)).toBe(true);
  });
});
