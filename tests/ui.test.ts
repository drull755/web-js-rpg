import { describe, expect, it } from 'vitest';
import { segmentStates } from '../src/ui/segments';
import { charsFit, wrapText } from '../src/ui/textwrap';
import { DEFAULT_SETTINGS, HUD_HEIGHT_RATIO, ThemeStore, hudHeight, parseSettings, type KeyValueStorage } from '../src/ui/theme';

class MemoryStorage implements KeyValueStorage {
  data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

describe('theme', () => {
  it('HUD занимает 22 % высоты', () => {
    expect(HUD_HEIGHT_RATIO).toBe(0.22);
    expect(hudHeight(375)).toBe(83);
    expect(hudHeight(412)).toBe(91);
  });

  it('разбирает настройки и игнорирует мусор', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{oops')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{"phosphor":"pink","crtEffects":"yes"}')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{"phosphor":"amber","crtEffects":false}')).toEqual({ phosphor: 'amber', crtEffects: false });
  });

  it('сохраняет переключения в хранилище и оповещает подписчиков', () => {
    const storage = new MemoryStorage();
    const store = new ThemeStore(storage);
    const seen: string[] = [];
    store.events.on('changed', (s) => seen.push(`${s.phosphor}/${s.crtEffects}`));
    store.togglePhosphor();
    store.toggleCrt();
    expect(seen).toEqual(['amber/true', 'amber/false']);
    expect(store.phosphor.main.css).toBe('#ffb43c');
    expect(new ThemeStore(storage).settings).toEqual({ phosphor: 'amber', crtEffects: false });
  });

  it('работает без хранилища', () => {
    const store = new ThemeStore(undefined);
    store.togglePhosphor();
    expect(store.settings.phosphor).toBe('amber');
  });
});

describe('segmentStates', () => {
  it('полная и пустая шкала', () => {
    expect(segmentStates(30, 30, 5)).toEqual(['on', 'on', 'on', 'on', 'on']);
    expect(segmentStates(0, 30, 3)).toEqual(['off', 'off', 'off']);
  });

  it('частичное деление тлеет', () => {
    expect(segmentStates(15, 30, 4)).toEqual(['on', 'on', 'off', 'off']);
    expect(segmentStates(1, 100, 10)).toEqual(['half', 'off', 'off', 'off', 'off', 'off', 'off', 'off', 'off', 'off']);
  });

  it('не ломается на краевых значениях', () => {
    expect(segmentStates(50, 30, 2)).toEqual(['on', 'on']);
    expect(segmentStates(-5, 30, 2)).toEqual(['off', 'off']);
    expect(segmentStates(5, 0, 2)).toEqual(['off', 'off']);
  });
});

describe('wrapText', () => {
  it('переносит по словам', () => {
    expect(wrapText('Вы приходите в себя посреди пустоши.', 14)).toEqual(['Вы приходите в', 'себя посреди', 'пустоши.']);
  });

  it('режет слишком длинные слова и сохраняет переводы строк', () => {
    expect(wrapText('ААААААААААБ x', 5)).toEqual(['ААААА', 'ААААА', 'Б x']);
    expect(wrapText('а\nб', 10)).toEqual(['а', 'б']);
  });

  it('считает символы моноширинного шрифта', () => {
    expect(charsFit(140, 14)).toBe(20);
  });
});
