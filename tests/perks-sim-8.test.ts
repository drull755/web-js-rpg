/** Баланс боевых перков, часть 8 из 8 (общий код — perks-sim.ts). */
import { describe, it } from 'vitest';
import { checkPerks } from './perks-sim';

describe('боевые перки (8/8)', () => {
  it('каждый заметно помогает, ни один не ломает баланс', () => checkPerks(7), 300_000);
});
