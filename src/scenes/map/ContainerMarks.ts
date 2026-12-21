/**
 * Подсветка контейнеров в поле зрения: уголки-скобки вокруг клеток объекта. Один Graphics
 * на всю карту, перерисовывается только при смене поля зрения или состояния контейнеров
 * (несколько десятков прямоугольников) — дёшево и на слабых телефонах. Полные «дышат» янтарным,
 * запертые — красноватым; пустые обысканные помечены тёмными уголками без анимации.
 */
import Phaser from 'phaser';
import type { ContainerState } from '../../model/types';
import { containerCells, isEmptied } from '../../worldgen/containers';
import { TILE_SIZE, type MapData } from '../../worldgen/types';
import type { FogOfWar } from './FogOfWar';

const COLOR_FULL = 0xffc850;
const COLOR_LOCKED = 0xe07050;
const COLOR_EMPTY = 0x1c1812;
/** Длина уголка в пикселях арта. */
const TICK = 4;

export class ContainerMarks {
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly emptyGfx: Phaser.GameObjects.Graphics;

  constructor(
    scene: Phaser.Scene,
    private readonly map: MapData,
    private readonly containers: readonly ContainerState[],
    depth: number,
  ) {
    this.gfx = scene.add.graphics().setDepth(depth);
    this.emptyGfx = scene.add.graphics().setDepth(depth).setAlpha(0.75);
    // Медленное «дыхание» — заметно, но не мельтешит.
    scene.tweens.add({ targets: this.gfx, alpha: 0.45, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  /** Перерисовать по текущему полю зрения. */
  redraw(fog: FogOfWar): void {
    this.gfx.clear();
    this.emptyGfx.clear();
    for (const c of this.containers) {
      const cells = containerCells(this.map, c);
      if (!cells.some((p) => fog.isVisible(p.x, p.y))) continue;
      const empty = isEmptied(c);
      const g = empty ? this.emptyGfx : this.gfx;
      g.lineStyle(1, empty ? COLOR_EMPTY : c.locked ? COLOR_LOCKED : COLOR_FULL, 1);
      const x0 = c.x * TILE_SIZE + 0.5;
      const y0 = c.y * TILE_SIZE + 0.5;
      const x1 = (c.x + cells.length) * TILE_SIZE - 0.5;
      const y1 = (c.y + 1) * TILE_SIZE - 0.5;
      const t = empty ? TICK - 1 : TICK;
      g.beginPath();
      corner(g, x0, y0, t, t);
      corner(g, x1, y0, -t, t);
      corner(g, x0, y1, t, -t);
      corner(g, x1, y1, -t, -t);
      g.strokePath();
    }
  }
}

function corner(g: Phaser.GameObjects.Graphics, x: number, y: number, dx: number, dy: number): void {
  g.moveTo(x + dx, y);
  g.lineTo(x, y);
  g.lineTo(x, y + dy);
}
