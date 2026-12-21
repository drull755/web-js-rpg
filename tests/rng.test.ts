import { describe, expect, it } from 'vitest';
import { Rng, hashSeed } from '../src/core/rng';

const take = (rng: Rng, n: number) => Array.from({ length: n }, () => rng.next());

describe('Rng', () => {
  it('одинаковый сид даёт одинаковую последовательность', () => {
    expect(take(new Rng(42), 1000)).toEqual(take(new Rng(42), 1000));
  });

  it('разные сиды дают разные последовательности', () => {
    expect(take(new Rng(1), 10)).not.toEqual(take(new Rng(2), 10));
  });

  it('продолжает последовательность после восстановления состояния', () => {
    const a = new Rng(7);
    take(a, 50);
    const b = new Rng(a.seedState);
    expect(take(b, 20)).toEqual(take(a, 20));
  });

  it('next() в [0, 1), int() в границах включительно', () => {
    const rng = new Rng(123);
    const seen = new Set<number>();
    for (let i = 0; i < 10_000; i++) {
      const x = rng.next();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
      const n = rng.int(1, 6);
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(6);
      seen.add(n);
    }
    expect(seen.size).toBe(6);
  });

  it('pick() на пустом массиве бросает ошибку', () => {
    expect(() => new Rng(1).pick([])).toThrow();
  });
});

describe('hashSeed', () => {
  it('детерминирован и различает входы', () => {
    expect(hashSeed(1, 'bunker-3')).toBe(hashSeed(1, 'bunker-3'));
    expect(hashSeed(1, 'bunker-3')).not.toBe(hashSeed(1, 'bunker-4'));
    expect(hashSeed(1, 23)).not.toBe(hashSeed(12, 3));
  });
});
