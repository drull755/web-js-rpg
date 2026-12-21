/**
 * Пул объектов фиксированного размера: тексты, вспышки, трассеры. За долгий бой память не растёт —
 * объекты создаются не больше `capacity` раз, а когда все заняты, переиспользуется самый старый.
 * Без зависимости от Phaser (тестируется в node).
 */
export interface PoolHooks<T> {
  create(): T;
  /** Объект выдан снова: показать, сбросить состояние. */
  activate?(obj: T): void;
  /** Объект возвращён в пул: спрятать, остановить твины. */
  deactivate?(obj: T): void;
  /** Уничтожить при destroy() пула. */
  destroy?(obj: T): void;
}

export class Pool<T> {
  private readonly free: T[] = [];
  /** Выданные объекты в порядке выдачи (старые — в начале). */
  private readonly used: T[] = [];
  private created = 0;

  constructor(
    private readonly hooks: PoolHooks<T>,
    readonly capacity: number,
  ) {
    if (capacity < 1) throw new Error('Пул: capacity ≥ 1');
  }

  /** Сколько объектов создано за всё время (не больше capacity). */
  get size(): number {
    return this.created;
  }

  get active(): number {
    return this.used.length;
  }

  /** Взять объект: свободный, новый (если не исчерпан лимит) или самый старый из выданных. */
  acquire(): T {
    let obj: T;
    if (this.free.length) obj = this.free.pop()!;
    else if (this.created < this.capacity) {
      obj = this.hooks.create();
      this.created++;
    } else {
      obj = this.used.shift()!;
      this.hooks.deactivate?.(obj);
    }
    this.used.push(obj);
    this.hooks.activate?.(obj);
    return obj;
  }

  /** Вернуть объект. Повторный возврат и чужие объекты игнорируются. */
  release(obj: T): void {
    const i = this.used.indexOf(obj);
    if (i < 0) return;
    this.used.splice(i, 1);
    this.hooks.deactivate?.(obj);
    this.free.push(obj);
  }

  isActive(obj: T): boolean {
    return this.used.includes(obj);
  }

  releaseAll(): void {
    while (this.used.length) this.release(this.used[this.used.length - 1]!);
  }

  destroy(): void {
    for (const o of [...this.used, ...this.free]) this.hooks.destroy?.(o);
    this.used.length = 0;
    this.free.length = 0;
  }
}
