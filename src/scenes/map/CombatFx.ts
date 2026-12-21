/**
 * Анимации боя на карте (spec 6.7): движение по пути, трассер выстрела, рывок ближнего удара,
 * всплывающие «ПРОМАХ» и цифры урона, тряска при крите, падение убитого, подписи статусов.
 * Всё асинхронно: каждая функция возвращает Promise, который разрешается по окончании анимации.
 * Скорость — множитель `combatSpeed` (1×, 2× или мгновенно); при «мгновенно» анимации пропускаются.
 */
import Phaser from 'phaser';
import { t as tr } from '../../core/i18n';
import { getDpr } from '../../platform/display';
import { TILE_SIZE, type Point } from '../../worldgen/types';

/** Скорость анимаций боя. Настройку в UI сделают позже; 0 — мгновенно. */
export type CombatSpeed = 1 | 2 | 0;
export const COMBAT_SPEED_DEFAULT: CombatSpeed = 1;

let combatSpeed: CombatSpeed = COMBAT_SPEED_DEFAULT;
export function setCombatSpeed(s: CombatSpeed): void {
  combatSpeed = s;
}
export function getCombatSpeed(): CombatSpeed {
  return combatSpeed;
}

/** Длительность с учётом скорости (0 — мгновенно). */
export function dur(ms: number): number {
  return combatSpeed === 0 ? 0 : ms / combatSpeed;
}

/** Мс на клетку при движении в бою (чуть медленнее, чем вне боя, — читается). */
const STEP_MS = 170;

const FX_DEPTH = 5;

export const cellCenter = (p: Point): { x: number; y: number } => ({
  x: (p.x + 0.5) * TILE_SIZE,
  y: (p.y + 0.5) * TILE_SIZE,
});

export class CombatFx {
  constructor(private readonly scene: Phaser.Scene) {}

  wait(ms: number): Promise<void> {
    const d = dur(ms);
    if (d <= 0) return Promise.resolve();
    return new Promise((resolve) => this.scene.time.delayedCall(d, resolve));
  }

  private tween(config: Phaser.Types.Tweens.TweenBuilderConfig): Promise<void> {
    if (combatSpeed === 0) {
      // Мгновенно: применяем конечные значения без анимации.
      const targets = Array.isArray(config.targets) ? config.targets : [config.targets];
      const skip = new Set(['targets', 'duration', 'ease', 'yoyo', 'delay', 'repeat', 'onUpdate', 'onComplete', 'hold']);
      if (!config.yoyo) {
        for (const t of targets as Record<string, unknown>[]) {
          for (const [k, v] of Object.entries(config)) if (!skip.has(k) && typeof v === 'number') t[k] = v;
        }
      }
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.scene.tweens.add({
        ...config,
        duration: dur(config.duration ?? 200),
        onComplete: () => resolve(),
      });
    });
  }

  /** Перемещение спрайта по клеткам пути; onStep — после каждой клетки (FOV, камера). */
  async walk(sprite: Phaser.GameObjects.Image, path: readonly Point[], onStep?: (p: Point) => void): Promise<void> {
    for (const p of path) {
      const c = cellCenter(p);
      if (c.x !== sprite.x) sprite.setFlipX(c.x < sprite.x);
      onStep?.(p);
      await this.tween({ targets: sprite, x: c.x, y: c.y, duration: STEP_MS, ease: 'Linear' });
    }
  }

  /** Трассер выстрела от стрелка к цели (или мимо, при промахе — с разбросом) и вспышка у ствола. */
  async shot(from: Point, to: Point, shots: number, miss: boolean): Promise<void> {
    const a = cellCenter(from);
    const b = cellCenter(to);
    const n = Math.max(1, Math.min(shots, 5));
    for (let i = 0; i < n; i++) {
      const spread = miss ? (i % 2 === 0 ? 5 : -5) : (i - (n - 1) / 2) * 1.5;
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const tx = b.x + Math.cos(ang + Math.PI / 2) * spread + (miss ? Math.cos(ang) * 8 : 0);
      const ty = b.y + Math.sin(ang + Math.PI / 2) * spread + (miss ? Math.sin(ang) * 8 : 0);
      const flash = this.scene.add.circle(a.x + Math.cos(ang) * 6, a.y + Math.sin(ang) * 6, 3, 0xffe8a0).setDepth(FX_DEPTH);
      const g = this.scene.add.graphics().setDepth(FX_DEPTH);
      g.lineStyle(1, 0xfff0b0, 1);
      g.lineBetween(a.x, a.y, tx, ty);
      await this.tween({ targets: [g, flash], alpha: 0, duration: 140 });
      g.destroy();
      flash.destroy();
      if (n > 1) await this.wait(40);
    }
  }

  /** Рывок к цели и обратно (ближний бой). */
  async lunge(sprite: Phaser.GameObjects.Image, to: Point): Promise<void> {
    const b = cellCenter(to);
    const ox = sprite.x;
    const oy = sprite.y;
    if (b.x !== ox) sprite.setFlipX(b.x < ox);
    const dx = (b.x - ox) * 0.45;
    const dy = (b.y - oy) * 0.45;
    await this.tween({ targets: sprite, x: ox + dx, y: oy + dy, duration: 90, ease: 'Quad.easeOut' });
    await this.tween({ targets: sprite, x: ox, y: oy, duration: 120, ease: 'Quad.easeIn' });
  }

  /** Всплывающий текст над клеткой. */
  floatText(at: Point, text: string, color: string, size = 7, hold = 650): Promise<void> {
    const c = cellCenter(at);
    const t = this.scene.add
      .text(c.x, c.y - 6, text, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: `${size}px`,
        fontStyle: 'bold',
        color,
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5, 1)
      .setDepth(FX_DEPTH + 1)
      .setResolution(getDpr() * 4);
    if (combatSpeed === 0) {
      this.scene.time.delayedCall(400, () => t.destroy());
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.scene.tweens.add({
        targets: t,
        y: c.y - 16,
        alpha: { from: 1, to: 0 },
        duration: dur(hold),
        ease: 'Quad.easeIn',
        onComplete: () => {
          t.destroy();
          resolve();
        },
      });
    });
  }

  /** Красная цифра урона; крит — крупнее, с тряской камеры. */
  damage(at: Point, amount: number, crit: boolean, sprite?: Phaser.GameObjects.Image): Promise<void> {
    if (crit && combatSpeed !== 0) this.scene.cameras.main.shake(dur(220), 0.006);
    if (sprite && combatSpeed !== 0) {
      sprite.setTintFill(0xff4030);
      this.scene.time.delayedCall(dur(110), () => sprite.active && sprite.clearTint());
    }
    return this.floatText(at, crit ? `${amount}!` : String(amount), crit ? '#ff3020' : '#e04030', crit ? 11 : 8);
  }

  miss(at: Point): Promise<void> {
    return this.floatText(at, tr('combat.fx.miss'), '#d8d0b8', 6);
  }

  /** Короткая подпись статуса. */
  status(at: Point, text: string, bad: boolean): Promise<void> {
    return this.floatText(at, text, bad ? '#e0a040' : '#90c070', 6, 800);
  }

  /** Смерть: спрайт заваливается набок и темнеет. */
  async death(sprite: Phaser.GameObjects.Image): Promise<void> {
    sprite.setTint(0x5a4a40);
    await this.tween({ targets: sprite, angle: sprite.flipX ? -90 : 90, alpha: 0.85, duration: 260, ease: 'Quad.easeIn' });
    sprite.setTint(0x40362e);
  }
}
