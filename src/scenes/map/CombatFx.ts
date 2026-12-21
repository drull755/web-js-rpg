/**
 * Анимации боя на карте (spec 6.7, M7): движение по пути, вспышка выстрела и трассер (промах
 * уходит мимо цели), рывок ближнего удара, всплывающие цифры урона (крит крупнее) и «ПРОМАХ»,
 * вспышка спрайта цели, кровь или искры, взрыв, тряска камеры при попадании по игроку, вибрация,
 * мигание и падение убитого, значки статусов над головой.
 *
 * Всё асинхронно: каждая функция возвращает Promise, который разрешается по окончании анимации.
 * Скорость — множитель `combatSpeed` (настройка «АНИМАЦИИ БОЯ»: 1×, 2× или мгновенно).
 * Частицы, тексты и трассеры — из пулов (src/fx): за долгий бой объекты не плодятся.
 */
import Phaser from 'phaser';
import { t as tr } from '../../core/i18n';
import { FloatTextPool } from '../../fx/floatText';
import { haptic } from '../../fx/haptics';
import { ParticleLayer } from '../../fx/layer';
import { explosionPresets, hitPreset } from '../../fx/particles';
import { Pool } from '../../fx/pool';
import { StatusMarks } from '../../fx/statusMarks';
import { combatSpeedFactor, gameSettings } from '../../ui/settings';
import { TILE_SIZE, type Point } from '../../worldgen/types';

/** Скорость анимаций боя; 0 — мгновенно. */
export type CombatSpeed = 1 | 2 | 0;
export const COMBAT_SPEED_DEFAULT: CombatSpeed = 1;

let combatSpeed: CombatSpeed = combatSpeedFactor(gameSettings.settings.combatSpeed);
gameSettings.events.on('changed', (s) => (combatSpeed = combatSpeedFactor(s.combatSpeed)));

/** Ручная установка скорости (debug «быстрый бой»); следующая смена настройки её перекроет. */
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
/** Частицы — под текстами, над туманом (бой виден только в поле зрения). */
const PARTICLE_DEPTH = FX_DEPTH - 0.2;
const STATUS_DEPTH = FX_DEPTH - 0.1;

export const cellCenter = (p: Point): { x: number; y: number } => ({
  x: (p.x + 0.5) * TILE_SIZE,
  y: (p.y + 0.5) * TILE_SIZE,
});

export interface DamageFx {
  /** Откуда прилетело (для направления брызг). */
  from?: Point;
  crit: boolean;
  sprite?: Phaser.GameObjects.Image;
  /** Машина (робот, турель): искры вместо крови. */
  mechanical?: boolean;
  /** Попали по игроку: тряска камеры и вибрация. */
  isPlayer?: boolean;
}

export class CombatFx {
  readonly particles: ParticleLayer;
  readonly statuses: StatusMarks;
  private readonly texts: FloatTextPool;
  /** Трассеры и вспышки — пул Graphics. */
  private readonly gfx: Pool<Phaser.GameObjects.Graphics>;

  constructor(
    private readonly scene: Phaser.Scene,
    spriteOf: (id: string) => Phaser.GameObjects.Image | undefined = () => undefined,
  ) {
    this.particles = new ParticleLayer(scene, PARTICLE_DEPTH);
    this.statuses = new StatusMarks(scene, spriteOf, this.particles, STATUS_DEPTH);
    this.texts = new FloatTextPool(scene, FX_DEPTH + 1);
    this.gfx = new Pool<Phaser.GameObjects.Graphics>(
      {
        create: () => scene.add.graphics().setDepth(FX_DEPTH).setVisible(false),
        activate: (g) => g.clear().setAlpha(1).setVisible(true),
        deactivate: (g) => {
          scene.tweens.killTweensOf(g);
          g.clear().setVisible(false);
        },
        destroy: (g) => g.destroy(),
      },
      8,
    );
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.gfx.destroy());
  }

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
  async walk(sprite: Phaser.GameObjects.Image, path: readonly Point[], onStep?: (p: Point) => void, dust?: (from: Point) => void): Promise<void> {
    let prev: Point | undefined;
    for (const p of path) {
      const c = cellCenter(p);
      if (c.x !== sprite.x) sprite.setFlipX(c.x < sprite.x);
      onStep?.(p);
      if (dust) dust(prev ?? { x: Math.floor(sprite.x / TILE_SIZE), y: Math.floor(sprite.y / TILE_SIZE) });
      prev = p;
      await this.tween({ targets: sprite, x: c.x, y: c.y, duration: STEP_MS, ease: 'Linear' });
    }
  }

  /** Трассер выстрела от стрелка к цели (при промахе — мимо, с разбросом и перелётом) и вспышка у ствола. */
  async shot(from: Point, to: Point, shots: number, miss: boolean): Promise<void> {
    const a = cellCenter(from);
    const b = cellCenter(to);
    const n = Math.max(1, Math.min(shots, 5));
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const fx = gameSettings.fx;
    for (let i = 0; i < n; i++) {
      // Промах: пуля проходит в полклетки сбоку от цели и улетает на клетку дальше.
      const side = miss ? (i % 2 === 0 ? 1 : -1) * (6 + (i % 3)) : (i - (n - 1) / 2) * 1.5;
      const over = miss ? TILE_SIZE * 1.2 : 0;
      const tx = b.x + Math.cos(ang + Math.PI / 2) * side + Math.cos(ang) * over;
      const ty = b.y + Math.sin(ang + Math.PI / 2) * side + Math.sin(ang) * over;
      const g = this.gfx.acquire();
      const mx = Math.round(a.x + Math.cos(ang) * 6);
      const my = Math.round(a.y + Math.sin(ang) * 6);
      if (fx) {
        // Вспышка у ствола — пиксельный крестик.
        g.fillStyle(0xfff6c8, 1).fillRect(mx - 1, my - 1, 3, 3);
        g.fillStyle(0xffc040, 1).fillRect(mx - 2, my, 1, 1).fillRect(mx + 2, my, 1, 1).fillRect(mx, my - 2, 1, 1).fillRect(mx, my + 2, 1, 1);
      }
      g.lineStyle(1, 0xfff0b0, 1);
      g.lineBetween(a.x, a.y, tx, ty);
      if (!miss && fx) {
        // Яркая «голова» трассера у цели.
        g.fillStyle(0xffffff, 1).fillRect(Math.round(tx) - 1, Math.round(ty) - 1, 2, 2);
      }
      await this.tween({ targets: g, alpha: 0, duration: 140 });
      this.gfx.release(g);
      if (miss && fx) this.particles.emit({ x: tx, y: ty, count: 3, colors: [0x9c8e70, 0x6e624c], speed: [6, 18], angle: -Math.PI / 2, spread: 1, life: [200, 380], drag: 3 });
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

  /** Всплывающий текст над клеткой (из пула). */
  floatText(at: Point, text: string, color: string, size = 7, hold = 650, pop = false): Promise<void> {
    const c = cellCenter(at);
    return this.texts.show(c.x, c.y - 6, text, { color, size, hold: combatSpeed === 0 ? 0 : dur(hold), pop: pop && gameSettings.fx });
  }

  /** Попадание: вспышка спрайта, брызги, цифра урона (крит крупнее), тряска и вибрация по игроку. */
  damage(at: Point, amount: number, o: DamageFx): Promise<void> {
    const { crit, sprite } = o;
    const fx = gameSettings.fx;
    const shake = gameSettings.settings.shake && combatSpeed !== 0;
    if (o.isPlayer) {
      if (shake) this.scene.cameras.main.shake(dur(crit ? 260 : 160), crit ? 0.008 : 0.004);
      haptic(crit ? 'hurtCrit' : 'hurt');
    } else if (crit && shake) this.scene.cameras.main.shake(dur(200), 0.004);
    if (sprite) this.flashSprite(sprite);
    if (fx) {
      const c = cellCenter(at);
      const from = o.from ? cellCenter(o.from) : { x: c.x, y: c.y + 1 };
      const dir = Math.atan2(c.y - from.y, c.x - from.x);
      this.particles.emit(hitPreset(c.x, c.y, dir, !!o.mechanical, crit));
    }
    return this.floatText(at, crit ? `${amount}!` : String(amount), crit ? '#ff3020' : '#e04030', crit ? 12 : 8, crit ? 800 : 650, crit);
  }

  /** Вспышка спрайта: белый кадр, затем красный, затем исходный вид. */
  private flashSprite(sprite: Phaser.GameObjects.Image): void {
    if (combatSpeed === 0) return;
    sprite.setTintFill(gameSettings.fx ? 0xffffff : 0xff4030);
    this.scene.time.delayedCall(dur(50), () => sprite.active && sprite.setTintFill(0xff4030));
    this.scene.time.delayedCall(dur(120), () => sprite.active && sprite.clearTint());
  }

  miss(at: Point): Promise<void> {
    return this.floatText(at, tr('combat.fx.miss'), '#d8d0b8', 6);
  }

  /** Короткая подпись статуса. */
  status(at: Point, text: string, bad: boolean): Promise<void> {
    return this.floatText(at, text, bad ? '#e0a040' : '#90c070', 6, 800);
  }

  /** Бросок: пиксельный снаряд летит по дуге от бросающего к цели. */
  async lob(from: Point, to: Point): Promise<void> {
    const a = cellCenter(from);
    const b = cellCenter(to);
    const g = this.gfx.acquire();
    const k = { t: 0 };
    const arc = Math.min(18, 4 + Math.hypot(b.x - a.x, b.y - a.y) * 0.25);
    const draw = () => {
      const x = Math.round(a.x + (b.x - a.x) * k.t);
      const y = Math.round(a.y + (b.y - a.y) * k.t - Math.sin(k.t * Math.PI) * arc);
      g.clear().fillStyle(0x2a2a22, 1).fillRect(x - 1, y - 1, 3, 3).fillStyle(0x9a9a70, 1).fillRect(x - 1, y - 1, 1, 1);
    };
    draw();
    await this.tween({ targets: k, t: 1, duration: 260, ease: 'Linear', onUpdate: draw });
    this.gfx.release(g);
  }

  /** Взрыв (граната, взрывчатка): вспышка-кольцо, огонь, дым и искры, тряска, вибрация. */
  async explosion(at: Point): Promise<void> {
    const c = cellCenter(at);
    if (gameSettings.settings.shake && combatSpeed !== 0) this.scene.cameras.main.shake(dur(320), 0.01);
    haptic('explosion');
    if (!gameSettings.fx) return this.wait(120);
    this.particles.emit(...explosionPresets(c.x, c.y));
    const g = this.gfx.acquire();
    const ring = { r: 3 };
    const maxR = TILE_SIZE * 1.4;
    const cx = Math.round(c.x);
    const cy = Math.round(c.y);
    const draw = () => {
      const r = Math.round(ring.r);
      const k = 1 - ring.r / maxR; // гаснет по мере роста кольца
      const h = Math.round(r * 0.45);
      g.clear();
      // ядро вспышки — пиксельный «восьмиугольник» из двух прямоугольников
      g.fillStyle(0xfff4c0, 0.9 * k).fillRect(cx - h, cy - Math.round(h / 2), h * 2, h).fillRect(cx - Math.round(h / 2), cy - h, h, h * 2);
      g.fillStyle(0xffa030, 0.5 * k).fillRect(cx - Math.round(h * 0.75), cy - Math.round(h * 0.75), Math.round(h * 1.5), Math.round(h * 1.5));
      // ударная волна — пунктирное кольцо по пикселям
      g.fillStyle(0xffc060, Math.max(0.25, k));
      const n = 20;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        g.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1);
      }
    };
    draw();
    await this.tween({ targets: ring, r: maxR, duration: 300, ease: 'Quad.easeOut', onUpdate: draw });
    await this.tween({ targets: g, alpha: 0, duration: 120 });
    this.gfx.release(g);
  }

  /** Смерть: короткое мигание, затем спрайт заваливается набок и темнеет — это труп. */
  async death(sprite: Phaser.GameObjects.Image, enemy = true): Promise<void> {
    if (enemy) haptic('kill');
    if (gameSettings.fx && combatSpeed !== 0) {
      for (let i = 0; i < 3; i++) {
        sprite.setTintFill(0xffffff);
        await this.wait(45);
        sprite.clearTint();
        sprite.setAlpha(0.35);
        await this.wait(45);
        sprite.setAlpha(1);
      }
    }
    sprite.setTint(0x5a4a40);
    await this.tween({ targets: sprite, angle: sprite.flipX ? -90 : 90, alpha: 0.85, duration: 260, ease: 'Quad.easeIn' });
    sprite.setTint(0x40362e);
  }
}
