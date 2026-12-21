/**
 * Значки статусов над головой в бою: кровотечение (капля и капли вниз), отравление (зелёные
 * пузырьки), оглушение (звёздочки по кругу). Все значки — один Graphics на сцену, пиксельные
 * прямоугольники; частицы — общий слой ParticleLayer.
 */
import Phaser from 'phaser';
import { gameSettings } from '../ui/settings';
import type { ParticleLayer } from './layer';
import { FX_COLORS } from './particles';

/** Статусы, у которых есть значок. */
export type MarkedStatus = 'bleeding' | 'poisoned' | 'stunned';
export const MARKED_STATUSES: readonly MarkedStatus[] = ['bleeding', 'poisoned', 'stunned'];

export const isMarked = (s: string): s is MarkedStatus => (MARKED_STATUSES as readonly string[]).includes(s);

/** Кто чем страдает — без Phaser, для тестов. */
export class StatusTracker {
  private readonly map = new Map<string, Set<MarkedStatus>>();

  set(id: string, status: string, on: boolean): void {
    if (!isMarked(status)) return;
    let s = this.map.get(id);
    if (on) {
      if (!s) this.map.set(id, (s = new Set()));
      s.add(status);
    } else if (s) {
      s.delete(status);
      if (s.size === 0) this.map.delete(id);
    }
  }

  clear(id?: string): void {
    if (id === undefined) this.map.clear();
    else this.map.delete(id);
  }

  of(id: string): readonly MarkedStatus[] {
    const s = this.map.get(id);
    return s ? MARKED_STATUSES.filter((m) => s.has(m)) : [];
  }

  get size(): number {
    return this.map.size;
  }

  entries(): IterableIterator<[string, Set<MarkedStatus>]> {
    return this.map.entries();
  }
}

const ICON_GAP = 5;
const DRIP_MS = 650;

export class StatusMarks {
  readonly tracker = new StatusTracker();
  private readonly gfx: Phaser.GameObjects.Graphics;
  private clock = 0;
  private nextDrip = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly spriteOf: (id: string) => Phaser.GameObjects.Image | undefined,
    private readonly particles: ParticleLayer,
    depth: number,
  ) {
    this.gfx = scene.add.graphics().setDepth(depth);
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.tick, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
  }

  set(id: string, status: string, on: boolean): void {
    this.tracker.set(id, status, on);
    if (this.tracker.size === 0) this.gfx.clear();
  }

  clear(id?: string): void {
    this.tracker.clear(id);
    if (this.tracker.size === 0) this.gfx.clear();
  }

  private tick(_t: number, delta: number): void {
    if (this.tracker.size === 0) return;
    this.clock += delta;
    const g = this.gfx;
    g.clear();
    const drip = this.clock >= this.nextDrip;
    if (drip) this.nextDrip = this.clock + DRIP_MS;
    for (const [id, set] of this.tracker.entries()) {
      const spr = this.spriteOf(id);
      if (!spr || !spr.visible || !spr.active) continue;
      const list = MARKED_STATUSES.filter((m) => set.has(m));
      const top = Math.round(spr.y - spr.displayHeight / 2 - 4);
      let x = Math.round(spr.x - ((list.length - 1) * ICON_GAP) / 2);
      for (const m of list) {
        this.icon(g, m, x, top);
        if (drip && gameSettings.fx) this.emitFor(m, spr);
        x += ICON_GAP;
      }
    }
  }

  private icon(g: Phaser.GameObjects.Graphics, m: MarkedStatus, x: number, y: number): void {
    const bob = Math.round(Math.sin(this.clock / 220) * 0.6);
    switch (m) {
      case 'bleeding':
        // капля: 1-2-3-3-2 пикселя
        g.fillStyle(0x000000, 0.8).fillRect(x - 2, y - 5 + bob, 5, 7);
        g.fillStyle(0xd02818, 1);
        g.fillRect(x, y - 4 + bob, 1, 1).fillRect(x - 1, y - 3 + bob, 3, 3).fillRect(x, y + bob, 1, 1);
        g.fillStyle(0xff8a70, 1).fillRect(x - 1, y - 2 + bob, 1, 1);
        break;
      case 'poisoned':
        g.fillStyle(0x000000, 0.8).fillRect(x - 2, y - 5 + bob, 5, 6);
        g.fillStyle(0x8cd050, 1).fillRect(x - 1, y - 2 + bob, 3, 2).fillRect(x, y - 3 + bob, 1, 1);
        g.fillStyle(0xb8f070, 1).fillRect(x + 1, y - 4 + bob, 1, 1);
        break;
      case 'stunned': {
        // две звёздочки по кругу над головой
        const a = this.clock / 180;
        g.fillStyle(0xffe060, 1);
        for (let k = 0; k < 2; k++) {
          const ang = a + k * Math.PI;
          const sx = Math.round(x + Math.cos(ang) * 3);
          const sy = Math.round(y - 2 + Math.sin(ang) * 1.2);
          g.fillRect(sx, sy, 1, 1);
          g.fillRect(sx - 1, sy, 1, 1).fillRect(sx + 1, sy, 1, 1);
        }
        break;
      }
    }
  }

  private emitFor(m: MarkedStatus, spr: Phaser.GameObjects.Image): void {
    if (m === 'bleeding')
      this.particles.emit({ x: spr.x, y: spr.y + 2, count: 1, colors: FX_COLORS.blood, speed: [2, 6], angle: Math.PI / 2, spread: 0.6, life: [300, 500], gravity: 60, jitter: 3 });
    else if (m === 'poisoned')
      this.particles.emit({ x: spr.x, y: spr.y - 3, count: 1, colors: FX_COLORS.poison, speed: [6, 12], angle: -Math.PI / 2, spread: 0.5, life: [400, 700], drag: 1, jitter: 3 });
  }

  destroy(): void {
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.tick, this);
    this.tracker.clear();
    this.gfx.destroy();
  }
}
