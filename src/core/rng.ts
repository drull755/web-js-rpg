/**
 * Сидируемый ГПСЧ (mulberry32). Вся игровая логика берёт случайность только отсюда,
 * чтобы генерация и бои воспроизводились по сиду. `Math.random()` в логике запрещён.
 */
export class Rng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** Текущее внутреннее состояние — для сохранения и восстановления. */
  get seedState(): number {
    return this.state;
  }

  /** Равномерное число в [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Целое в [min, max] включительно. */
  int(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  /** true с вероятностью p. */
  chance(p: number): boolean {
    return this.next() < p;
  }

  /** Случайный элемент непустого массива. */
  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error('Rng.pick: empty array');
    return items[this.int(0, items.length - 1)] as T;
  }
}

/** Детерминированно смешивает сиды (например, worldSeed + id локации) в один. */
export function hashSeed(...parts: (number | string)[]): number {
  let h = 0x811c9dc5;
  for (const part of parts) {
    const s = String(part);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    h ^= 0xff;
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
