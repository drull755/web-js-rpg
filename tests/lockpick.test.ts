import { describe, expect, it } from 'vitest';
import { attemptLockpick, lockpickChance, type LockState } from '../src/rules/lockpick';

const seed = { location: 42, container: 'c:3:4' };
const noKey = () => false;

describe('взлом', () => {
  it('шанс: 50 + навык − сложность, 5..95, авто при перевесе 30+', () => {
    expect(lockpickChance(40, 40)).toBe(50);
    expect(lockpickChance(10, 90)).toBe(5);
    expect(lockpickChance(60, 20)).toBe(100);
    expect(lockpickChance(49, 20)).toBe(79);
  });

  it('навык намного выше сложности — всегда открывает', () => {
    expect(attemptLockpick({ difficulty: 20 }, 60, noKey, seed).kind).toBe('opened');
  });

  it('ключ открывает при любом навыке', () => {
    expect(attemptLockpick({ difficulty: 100, keyId: 'key_x' }, 0, (id) => id === 'key_x', seed).kind).toBe('key');
  });

  it('после неудачи — повтор только с выросшим навыком; бросок детерминирован', () => {
    // ищем сочетание, где попытка проваливается
    let lock: LockState | undefined;
    let skill = 0;
    for (let s = 5; s < 60 && !lock; s++) {
      const l: LockState = { difficulty: 70 };
      if (attemptLockpick(l, s, noKey, seed).kind === 'failed') {
        lock = l;
        skill = s;
      }
    }
    expect(lock?.failedAt).toBe(skill);
    expect(attemptLockpick(lock!, skill, noKey, seed).kind).toBe('retryLater');
    expect(['opened', 'failed']).toContain(attemptLockpick(lock!, skill + 1, noKey, seed).kind);
    // тот же навык и тот же ящик — тот же результат
    const a = attemptLockpick({ difficulty: 50 }, 45, noKey, seed).kind;
    expect(attemptLockpick({ difficulty: 50 }, 45, noKey, seed).kind).toBe(a);
  });
});
