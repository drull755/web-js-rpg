/** Сквозной прогон ботом: новая игра → главы 1–10 → эпилог. Четыре стиля игры, герой и героиня (см. playthrough-bot.ts). */
import { afterEach, describe, expect, it } from 'vitest';
import { epilogueFor } from '../src/epilogue/cards';
import { getGame } from '../src/model/game';
import { Bot, BOT_BUILDS } from './playthrough-bot';

describe('сквозной прогон', () => {
  let bot: Bot | undefined;
  afterEach(() => bot?.dispose());

  it.each([['talker', 'f', 1], ['tech', 'm', 2], ['shadow', 'f', 3], ['brute', 'm', 4]] as const)('%s, %s: доходит до эпилога', (build, gender, seed) => {
    bot = new Bot(seed, BOT_BUILDS[build]!, gender);
    const r = bot.run();
    expect(r.stuck).toBeUndefined();
    expect(r.problems).toEqual([]);
    expect(r.marks.map((m) => m.chapter)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(epilogueFor(getGame().flags, gender).length).toBeGreaterThan(3);
    // Кривая уровней (docs/story/chapters.md §1.5) с запасом: бот убивает всех, кого встретит.
    const at = (n: number): number => r.marks[n - 1]!.level;
    expect(at(1)).toBeGreaterThanOrEqual(3);
    expect(at(5)).toBeLessThanOrEqual(14);
    expect(at(9)).toBeLessThanOrEqual(21);
  }, 120_000);
});
