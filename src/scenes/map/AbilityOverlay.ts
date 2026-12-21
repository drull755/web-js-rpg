/**
 * Клетки боевых возможностей на карте (§5.10): отмеченный удар (`telegraph`, выход из-под земли) —
 * пульсирующая красная/оранжевая заливка с жирной рамкой и «!», хорошо видна на телефоне; ядовитое
 * облако и пыльная завеса — полупрозрачная заливка; мины — только видимые игроку (Восприятие/детектор).
 */
import Phaser from 'phaser';
import { mineVisibleTo } from '../../rules/combat/abilities';
import type { Combatant, CombatState } from '../../rules/combat/types';
import { TILE_SIZE, type Point } from '../../worldgen/types';

const DEPTH = 1.85;

export class AbilityOverlay {
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly pulse: Phaser.GameObjects.Graphics;
  private readonly marks: Phaser.GameObjects.Text[] = [];
  private tween?: Phaser.Tweens.Tween;

  constructor(private readonly scene: Phaser.Scene) {
    this.gfx = scene.add.graphics().setDepth(DEPTH);
    this.pulse = scene.add.graphics().setDepth(DEPTH + 0.01);
  }

  /** Перерисовать из состояния боя. `viewer` — игрок (видимость мин), `seen` — клетка исследована/видна. */
  draw(state: CombatState | undefined, viewer: Combatant | undefined, seen: (p: Point) => boolean): void {
    this.clear();
    if (!state) return;
    const g = this.gfx;
    const T = TILE_SIZE;
    for (const z of state.zones ?? []) {
      const color = z.damage ? 0x60c040 : 0xc8a060;
      for (const c of z.cells) {
        if (!seen(c)) continue;
        g.fillStyle(color, 0.28);
        g.fillRect(c.x * T, c.y * T, T, T);
      }
    }
    const p = this.pulse;
    let any = false;
    for (const t of state.telegraphs ?? []) {
      const color = t.kind === 'burrow' ? 0xff9020 : 0xff3020;
      for (const c of t.cells) {
        any = true;
        p.fillStyle(color, 0.5);
        p.fillRect(c.x * T, c.y * T, T, T);
        p.lineStyle(2, color, 1);
        p.strokeRect(c.x * T + 1, c.y * T + 1, T - 2, T - 2);
      }
      const mid = t.cells[Math.floor(t.cells.length / 2)];
      if (mid) {
        const txt = this.scene.add
          .text((mid.x + 0.5) * T, (mid.y + 0.5) * T, '!', {
            fontFamily: 'system-ui, sans-serif', fontSize: '12px', fontStyle: 'bold', color: '#ffffff', stroke: '#600000', strokeThickness: 3,
          })
          .setOrigin(0.5)
          .setResolution(8)
          .setDepth(DEPTH + 0.02);
        this.marks.push(txt);
      }
    }
    if (any) {
      p.setAlpha(1);
      this.tween = this.scene.tweens.add({ targets: p, alpha: 0.45, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    if (viewer)
      for (const m of state.mines ?? []) {
        if (!mineVisibleTo(m, viewer) || !seen(m.pos)) continue;
        const cx = (m.pos.x + 0.5) * T;
        const cy = (m.pos.y + 0.5) * T;
        g.fillStyle(0x201810, 0.9);
        g.fillCircle(cx, cy, 3.5);
        g.fillStyle(0xff4020, 1);
        g.fillCircle(cx, cy, 1.5);
      }
  }

  clear(): void {
    this.tween?.remove();
    this.tween = undefined;
    this.gfx.clear();
    this.pulse.clear();
    this.pulse.setAlpha(1);
    for (const m of this.marks) m.destroy();
    this.marks.length = 0;
  }

  destroy(): void {
    this.clear();
    this.gfx.destroy();
    this.pulse.destroy();
  }
}
