import { describe, expect, it } from 'vitest';
import { clip, dotted, fmt, formatWeight, matchesFilter } from '../src/ui/format';

describe('ui/format', () => {
  it('подставляет значения и оставляет неизвестные ключи', () => {
    expect(fmt('ВЕС {w}/{max} КГ', { w: 3, max: 70 })).toBe('ВЕС 3/70 КГ');
    expect(fmt('{a} {b}', { a: 1 })).toBe('1 {b}');
  });

  it('строка с точками держит ширину и режет подпись, если не влезает', () => {
    expect(dotted('СИЛА', 5, 12)).toBe('СИЛА ..... 5');
    expect(dotted('СИЛА', 5, 12)).toHaveLength(12);
    const tight = dotted('*САМОДЕЛ. ОРУЖИЕ', '100%', 19);
    expect(tight).toHaveLength(19);
    expect(tight.endsWith(' 100%')).toBe(true);
  });

  it('вес до десятых без хвостовых нулей', () => {
    expect(formatWeight(6.1)).toBe('6.1');
    expect(formatWeight(70)).toBe('70');
    expect(formatWeight(0.25)).toBe('0.3');
  });

  it('фильтры инвентаря: «ПРОЧ» собирает хлам, квестовое и записки', () => {
    expect(matchesFilter('weapon', 'all')).toBe(true);
    expect(matchesFilter('weapon', 'armor')).toBe(false);
    expect(matchesFilter('note', 'other')).toBe(true);
    expect(matchesFilter('ammo', 'other')).toBe(false);
  });

  it('обрезает с многоточием', () => {
    expect(clip('Пистолет «Сторож»', 9)).toBe('Пистолет…');
    expect(clip('Нож', 9)).toBe('Нож');
  });
});
