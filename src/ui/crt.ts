/**
 * Дешёвые эффекты ЭЛТ (spec 10.3): сканлайны (повторяющаяся текстура 4×4), виньетка (растянутый
 * радиальный градиент), медленная светлая полоса развёртки. Три картинки поверх экрана терминала —
 * без шейдеров и постобработки. Только для меню и КПК, на карте не используется.
 */
import Phaser from 'phaser';
import type { Rect } from './metal';
import { theme } from './theme';

const SCAN_KEY = 'ui-crt-scan';
const VIGNETTE_KEY = 'ui-crt-vignette';
const ROLL_KEY = 'ui-crt-roll';

/** Генерирует текстуры эффектов один раз на игру (вызывается из BootScene). */
export function ensureCrtTextures(scene: Phaser.Scene): void {
  const tx = scene.textures;
  if (!tx.exists(SCAN_KEY)) {
    const t = tx.createCanvas(SCAN_KEY, 4, 4);
    if (t) {
      const ctx = t.getContext();
      // период 2 CSS px: тёмная строка через одну
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.fillRect(0, 0, 4, 1);
      ctx.fillRect(0, 2, 4, 1);
      t.refresh();
    }
  }
  if (!tx.exists(VIGNETTE_KEY)) {
    const size = 256;
    const t = tx.createCanvas(VIGNETTE_KEY, size, size);
    if (t) {
      const ctx = t.getContext();
      const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.28, size / 2, size / 2, size * 0.72);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.35)');
      g.addColorStop(1, 'rgba(0,0,0,0.85)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      t.refresh();
      t.setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
  }
  if (!tx.exists(ROLL_KEY)) {
    const t = tx.createCanvas(ROLL_KEY, 4, 64);
    if (t) {
      const ctx = t.getContext();
      const g = ctx.createLinearGradient(0, 0, 0, 64);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, 'rgba(255,255,255,1)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 4, 64);
      t.refresh();
      t.setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
  }
}

/** Стиль свечения текста люминофора (тень того же цвета без смещения). Пусто, если эффекты выключены. */
export function glowShadow(text: Phaser.GameObjects.Text, color: string): Phaser.GameObjects.Text {
  if (theme.settings.crtEffects) text.setShadow(0, 0, color, 6, false, true);
  else text.setShadow(0, 0, 'transparent', 0, false, false);
  return text;
}

/** Оверлей ЭЛТ поверх прямоугольника экрана. Не перехватывает ввод. */
export class CrtOverlay {
  private readonly scan: Phaser.GameObjects.TileSprite;
  private readonly vignette: Phaser.GameObjects.Image;
  private readonly roll: Phaser.GameObjects.Image;
  private readonly tint: Phaser.GameObjects.Rectangle;
  private rollTween?: Phaser.Tweens.Tween;
  private rect: Rect = { x: 0, y: 0, w: 1, h: 1 };

  constructor(private readonly scene: Phaser.Scene, depth = 1000) {
    ensureCrtTextures(scene);
    this.tint = scene.add.rectangle(0, 0, 1, 1, 0xffffff, 0.025).setOrigin(0).setDepth(depth);
    this.scan = scene.add.tileSprite(0, 0, 1, 1, SCAN_KEY).setOrigin(0).setDepth(depth);
    this.roll = scene.add.image(0, 0, ROLL_KEY).setOrigin(0).setDepth(depth).setAlpha(0.05);
    this.vignette = scene.add.image(0, 0, VIGNETTE_KEY).setOrigin(0).setDepth(depth);
    this.applySettings();
  }

  /** Растягивает эффекты на прямоугольник экрана (CSS px). */
  layout(rect: Rect): void {
    this.rect = rect;
    this.tint.setPosition(rect.x, rect.y).setSize(rect.w, rect.h);
    this.scan.setPosition(rect.x, rect.y).setSize(rect.w, rect.h);
    this.vignette.setPosition(rect.x, rect.y).setDisplaySize(rect.w, rect.h);
    this.roll.setDisplaySize(rect.w, Math.max(40, rect.h * 0.18));
    this.restartRoll();
  }

  /** Перечитывает настройку «Эффекты ЭЛТ» и цвет люминофора. */
  applySettings(): void {
    const on = theme.settings.crtEffects;
    this.tint.setFillStyle(theme.phosphor.main.num, 0.03);
    this.roll.setTint(theme.phosphor.bright.num);
    for (const o of [this.tint, this.scan, this.vignette, this.roll]) o.setVisible(on);
    this.restartRoll();
  }

  private restartRoll(): void {
    this.rollTween?.remove();
    this.rollTween = undefined;
    if (!theme.settings.crtEffects) return;
    const { x, y, h } = this.rect;
    const bandH = this.roll.displayHeight;
    this.roll.setPosition(x, y - bandH);
    this.rollTween = this.scene.tweens.add({
      targets: this.roll,
      y: y + h,
      duration: 6000,
      repeat: -1,
      repeatDelay: 2500,
      onUpdate: () => this.cropRoll(),
    });
  }

  /** Полоса развёртки не должна вылезать за край экрана: обрезаем её по прямоугольнику. */
  private cropRoll(): void {
    const { y, h } = this.rect;
    const scaleY = this.roll.scaleY || 1;
    const frameH = this.roll.frame.height;
    const top = Math.max(0, (y - this.roll.y) / scaleY);
    const bottom = Math.min(frameH, (y + h - this.roll.y) / scaleY);
    this.roll.setCrop(0, top, this.roll.frame.width, Math.max(0, bottom - top));
  }

  setVisible(visible: boolean): void {
    const on = visible && theme.settings.crtEffects;
    for (const o of [this.tint, this.scan, this.vignette, this.roll]) o.setVisible(on);
  }

  destroy(): void {
    this.rollTween?.remove();
    for (const o of [this.tint, this.scan, this.vignette, this.roll]) o.destroy();
  }
}
