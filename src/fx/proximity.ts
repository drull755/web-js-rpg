/**
 * Подсветка интерактивных объектов при приближении: контейнеры, NPC, квестовые объекты, выходы
 * в радиусе пары клеток от игрока получают яркую рамку и мигающую стрелку сверху.
 * Выбор объектов — чистая функция (тестируется), рисует ProximityHighlight одним Graphics.
 */
import Phaser from 'phaser';
import { gameSettings } from '../ui/settings';
import { TILE_SIZE, type Point } from '../worldgen/types';

export type InteractiveKind = 'container' | 'npc' | 'poi' | 'exit';

export interface Interactive {
  x: number;
  y: number;
  /** Ширина в клетках (машины-контейнеры шире клетки). */
  w?: number;
  kind: InteractiveKind;
}

/** Радиус подсветки, клеток (Чебышёв). */
export const PROXIMITY_RADIUS = 2;

/** Расстояние Чебышёва от клетки до объекта шириной `w`. */
export function distanceTo(o: Interactive, p: Point): number {
  const w = Math.max(1, o.w ?? 1);
  const dx = p.x < o.x ? o.x - p.x : p.x > o.x + w - 1 ? p.x - (o.x + w - 1) : 0;
  return Math.max(dx, Math.abs(p.y - o.y));
}

/** Объекты рядом с игроком, видимые в поле зрения (не на клетке игрока — с ней и так всё ясно). */
export function nearInteractives(
  list: readonly Interactive[],
  player: Point,
  visible: (x: number, y: number) => boolean,
  radius = PROXIMITY_RADIUS,
): Interactive[] {
  return list.filter((o) => {
    const d = distanceTo(o, player);
    return d > 0 && d <= radius && visible(o.x, o.y);
  });
}

const COLORS: Record<InteractiveKind, number> = {
  container: 0xffe08a,
  npc: 0xa8e8ff,
  poi: 0x7fd8ff,
  exit: 0x9cffb0,
};

export class ProximityHighlight {
  private readonly gfx: Phaser.GameObjects.Graphics;
  private key = '';

  constructor(scene: Phaser.Scene, depth: number) {
    this.gfx = scene.add.graphics().setDepth(depth);
    scene.tweens.add({ targets: this.gfx, alpha: 0.4, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  /** Перерисовать рамки (только если набор объектов изменился). */
  show(items: readonly Interactive[]): void {
    const key = items.map((o) => `${o.kind}${o.x},${o.y}`).join(';');
    if (key === this.key) return;
    this.key = key;
    const g = this.gfx.clear();
    const fx = gameSettings.fx;
    for (const o of items) {
      const w = Math.max(1, o.w ?? 1) * TILE_SIZE;
      const x0 = o.x * TILE_SIZE;
      const y0 = o.y * TILE_SIZE;
      const c = COLORS[o.kind];
      g.lineStyle(1, c, 1).strokeRect(x0 - 0.5, y0 - 0.5, w + 1, TILE_SIZE + 1);
      if (!fx) continue;
      // Стрелка-указатель над объектом (пиксельный треугольник 5→1).
      const cx = Math.round(x0 + w / 2);
      const ty = y0 - 5;
      g.fillStyle(0x000000, 0.7).fillRect(cx - 3, ty - 1, 7, 5);
      g.fillStyle(c, 1).fillRect(cx - 2, ty, 5, 1).fillRect(cx - 1, ty + 1, 3, 1).fillRect(cx, ty + 2, 1, 1);
    }
  }

  clear(): void {
    this.show([]);
  }

  destroy(): void {
    this.gfx.destroy();
  }
}
