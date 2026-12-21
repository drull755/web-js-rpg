import { describe, expect, it } from 'vitest';
import { layoutChoice, layoutParagraphs } from '../src/ui/dialogue/layout';

describe('раскладка диалога', () => {
  it('абзацы переносятся по словам, между ними пустая строка', () => {
    const lines = layoutParagraphs(
      [
        { text: '> Где я?', tone: 'dim' },
        { text: 'В Колодце. Последняя чистая вода на сорок вёрст.', tone: 'main' },
      ],
      20,
    );
    expect(lines.map((l) => l.text)).toEqual(['> Где я?', '', 'В Колодце. Последняя', 'чистая вода на сорок', 'вёрст.']);
    expect(lines[0]?.tone).toBe('dim');
    expect(lines.every((l) => l.text.length <= 20)).toBe(true);
  });

  it('подпись проверки занимает начало первой строки пробелами', () => {
    const { lines, labelChars } = layoutChoice('Ты что-то недоговариваешь.', '[Красноречие 60]', 60);
    expect(labelChars).toBe(17);
    expect(lines).toEqual([`${' '.repeat(16)} Ты что-то недоговариваешь.`]);
  });

  it('длинный вариант обрезается до двух строк с многоточием', () => {
    const text = 'очень '.repeat(30).trim();
    const { lines } = layoutChoice(text, undefined, 24);
    expect(lines).toHaveLength(2);
    expect(lines[1]?.endsWith('…')).toBe(true);
    expect(lines.every((l) => l.length <= 24)).toBe(true);
  });
});
