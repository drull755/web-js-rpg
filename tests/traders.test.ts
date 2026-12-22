/** Товар доступен по обычному тапу: у торговца с диалогом есть `start_trade`, без диалога тап открывает торговлю сам. */
import { describe, expect, it } from 'vitest';
import ru from '../content/story/main.ink';
import en from '../content/story/main.ink?locale=en';
import { allNpcDefs } from '../src/npcs/content';

describe('торговцы', () => {
  const traders = allNpcDefs().filter((n) => n.trader && n.dialogue);
  it.each([['ru', ru], ['en', en]] as const)('в разговоре есть «покажи товар»: %s', (_l, story) => {
    const json = JSON.stringify(story);
    const sells = new Set([...json.matchAll(/"\^([a-z0-9_]+)","\/str",\{"x\(\)":"start_trade"/g)].map((m) => m[1]));
    expect(traders.length).toBeGreaterThan(10);
    expect(traders.filter((n) => !sells.has(n.id)).map((n) => n.id)).toEqual([]);
  });
});
