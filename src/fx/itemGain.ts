/** Детектор новых предметов для вспышки HUD (без Phaser и контента — тестируется отдельно). */
import type { Inventory } from '../model/types';

/** Всего штук предметов в инвентаре. */
export function itemCount(inv: Inventory): number {
  let n = 0;
  for (const s of inv.items) n += s.count;
  return n;
}

/**
 * Замечает прибавку предметов: true, если в том же инвентаре стало больше штук, чем при прошлом
 * наблюдении. Новый объект инвентаря (новая игра, загрузка) — только запоминается.
 */
export class ItemGainDetector {
  private inv?: Inventory;
  private last = 0;

  observe(inv: Inventory): boolean {
    const n = itemCount(inv);
    const same = this.inv === inv;
    const gained = same && n > this.last;
    this.inv = inv;
    this.last = n;
    return gained;
  }
}
