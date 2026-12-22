/**
 * Буря на локальной карте (гл. 5): рыжая пелена и несущийся песок поверх тумана войны. Рисуется в мировых
 * координатах по видимой области камеры, поэтому не зависит от масштаба. Обзор режет сцена (FogOfWar.radius).
 * Настройка «эффекты» выключает песок, пелена остаётся: по ней видно, что буря действует.
 */
import Phaser from 'phaser';
import { gameSettings } from '../../ui/settings';

const HAZE = 0xb8743a;
const HAZE_ALPHA = 0.2;
const SAND = 0xe8b878;
const STREAKS = 70;

export class StormFx {
  private readonly gfx: Phaser.GameObjects.Graphics;
  private time = 0;
  /** Доли видимой области: x, y, скорость, длина. */
  private readonly streaks = Array.from({ length: STREAKS }, () => ({
    x: Math.random(),
    y: Math.random(),
    v: 0.5 + Math.random() * 0.9,
    len: 4 + Math.random() * 10,
  }));

  constructor(
    private readonly scene: Phaser.Scene,
    depth: number,
  ) {
    this.gfx = scene.add.graphics().setDepth(depth);
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.draw, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.UPDATE, this.draw, this));
  }

  private draw(_t: number, delta: number): void {
    this.time += delta / 1000;
    const v = this.scene.cameras.main.worldView;
    const gust = 0.5 + 0.5 * Math.sin(this.time * 0.9) * Math.sin(this.time * 0.37);
    this.gfx.clear();
    this.gfx.fillStyle(HAZE, HAZE_ALPHA + gust * 0.08).fillRect(v.x - 8, v.y - 8, v.width + 16, v.height + 16);
    if (!gameSettings.fx) return;
    this.gfx.lineStyle(1, SAND, 0.45);
    for (const s of this.streaks) {
      const x = v.x + (((s.x + this.time * s.v) % 1.1) - 0.05) * v.width;
      const y = v.y + ((s.y + this.time * s.v * 0.12) % 1) * v.height;
      this.gfx.lineBetween(x, y, x - s.len * (0.7 + gust), y - s.len * 0.12);
    }
  }
}
