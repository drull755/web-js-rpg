/**
 * Слой частиц сцены: один Graphics и один ParticleField на сцену. Перерисовывается в UPDATE,
 * только пока есть живые частицы (простаивающий слой ничего не стоит).
 */
import Phaser from 'phaser';
import { gameSettings } from '../ui/settings';
import { ParticleField, type EmitOptions } from './particles';

/** Ёмкость частиц на сцену: хватает на взрыв и пару очередей, дешево на слабом телефоне. */
export const PARTICLE_CAPACITY = 320;

export class ParticleLayer {
  readonly field = new ParticleField(PARTICLE_CAPACITY);
  private readonly gfx: Phaser.GameObjects.Graphics;
  private dirty = false;

  constructor(
    private readonly scene: Phaser.Scene,
    depth: number,
  ) {
    this.gfx = scene.add.graphics().setDepth(depth);
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.tick, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
  }

  /** Выпустить частицы (если эффекты включены). */
  emit(...opts: EmitOptions[]): void {
    if (!gameSettings.fx) return;
    for (const o of opts) this.field.emit(o);
  }

  private tick(_time: number, delta: number): void {
    const f = this.field;
    if (f.count === 0) {
      if (this.dirty) {
        this.gfx.clear();
        this.dirty = false;
      }
      return;
    }
    f.step(delta);
    const g = this.gfx;
    g.clear();
    f.forEach((x, y, color, size, alpha) => {
      g.fillStyle(color, alpha);
      // По целым пикселям мира — без «мыла» между пикселями.
      g.fillRect(Math.round(x), Math.round(y), size, size);
    });
    this.dirty = true;
  }

  destroy(): void {
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.tick, this);
    this.field.clear();
    this.gfx.destroy();
  }
}
