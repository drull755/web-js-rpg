import Phaser from 'phaser';
import { makeText } from './widgets';
import { FONT_SIZE, METAL, MIN_TOUCH } from './theme';

/** Глубина хода кнопки, CSS px. */
const TRAVEL = 3;
/** Цвет значка — как у вспышки нового уровня (fx/hud.ts). */
const BADGE_COLOR = 0xffd060;

/**
 * «Физическая» кнопка на металлической панели: стоит в утопленном гнезде и при нажатии
 * проваливается на несколько пикселей. Срабатывает по отпусканию пальца над ней.
 * Координаты — центр кнопки (так устроен ввод у Container).
 */
export class MetalButton extends Phaser.GameObjects.Container {
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private pressed = false;
  private enabled = true;
  private badge?: Phaser.GameObjects.Graphics;
  private pulse?: Phaser.Tweens.Tween;
  private bw: number;
  private bh: number;

  constructor(
    scene: Phaser.Scene,
    text: string,
    private readonly onClick: () => void,
    width = 64,
    height = MIN_TOUCH,
    fontPx: number = FONT_SIZE.body,
  ) {
    super(scene, 0, 0);
    this.bw = Math.max(MIN_TOUCH, width);
    this.bh = Math.max(MIN_TOUCH, height);
    this.gfx = scene.add.graphics();
    this.label = makeText(scene, 0, 0, text, {
      fontSize: `${fontPx}px`,
      fontStyle: 'bold',
      color: METAL.paint.css,
    }).setOrigin(0.5);
    this.add([this.gfx, this.label]);
    this.setSize(this.bw, this.bh);
    this.setInteractive({ useHandCursor: true });
    this.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.enabled && this.setPressed(true));
    this.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, () => this.setPressed(false));
    this.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
      if (!this.pressed) return;
      this.setPressed(false);
      this.onClick();
    });
    this.redraw();
    scene.add.existing(this);
  }

  /** Меняет размер кнопки (при повороте экрана). Меньше 48×48 не бывает. */
  resize(width: number, height: number): this {
    this.bw = Math.max(MIN_TOUCH, width);
    this.bh = Math.max(MIN_TOUCH, height);
    this.setSize(this.bw, this.bh);
    this.input?.hitArea.setTo(0, 0, this.bw, this.bh);
    this.redraw();
    return this;
  }

  setEnabled(enabled: boolean): this {
    this.enabled = enabled;
    this.label.setAlpha(enabled ? 1 : 0.4);
    if (!enabled) this.setPressed(false);
    return this;
  }

  /** Значок в правом верхнем углу, мягко мигает: `new` — жёлтая стрелка вверх, `alert` — красный с «!». */
  setBadge(on: boolean, kind: 'new' | 'alert' = 'new'): this {
    if (on === !!this.badge) return this;
    if (!on) {
      this.pulse?.remove();
      this.badge?.destroy();
      this.badge = this.pulse = undefined;
      return this;
    }
    const g = this.scene.add.graphics();
    g.fillStyle(METAL.darkest.num, 1).fillCircle(0, 0, 11);
    if (kind === 'alert') {
      g.fillStyle(METAL.warning.num, 1).fillCircle(0, 0, 9);
      g.fillStyle(0xffffff, 1).fillRect(-1.5, -6, 3, 7).fillRect(-1.5, 3, 3, 3);
    } else {
      g.fillStyle(BADGE_COLOR, 1).fillCircle(0, 0, 9);
      g.fillStyle(METAL.darkest.num, 1).fillTriangle(-5, 0, 5, 0, 0, -6).fillRect(-2, 0, 4, 5);
    }
    this.badge = g;
    this.add(g);
    this.pulse = this.scene.tweens.add({ targets: g, alpha: 0.55, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.redraw();
    return this;
  }

  /** Нажать программно (горячие клавиши): кнопка коротко вдавливается. */
  click(): void {
    if (!this.enabled) return;
    this.setPressed(true);
    this.scene.time.delayedCall(90, () => this.setPressed(false));
    this.onClick();
  }

  private setPressed(pressed: boolean): void {
    if (this.pressed === pressed) return;
    this.pressed = pressed;
    this.redraw();
  }

  private redraw(): void {
    const g = this.gfx.clear();
    const w = this.bw;
    const h = this.bh;
    const x = -w / 2;
    const y = -h / 2;
    const dy = this.pressed ? TRAVEL : 0;

    // гнездо в панели
    g.fillStyle(METAL.darkest.num, 1).fillRoundedRect(x, y, w, h, 4);
    // боковина кнопки (видна, пока кнопка не нажата)
    const fx = x + 3;
    const fw = w - 6;
    const fy = y + 2 + dy;
    const fh = h - 4 - TRAVEL;
    g.fillStyle(METAL.dark.num, 1).fillRoundedRect(fx, fy + 2, fw, fh + (TRAVEL - dy), 3);
    // лицевая поверхность
    g.fillStyle(this.pressed ? METAL.base.num : METAL.light.num, 1).fillRoundedRect(fx, fy, fw, fh, 3);
    // фаска: светлый верх и левый край, тёмный низ
    g.fillStyle(0xffffff, this.pressed ? 0.06 : 0.16).fillRect(fx + 2, fy + 1, fw - 4, 2);
    g.fillStyle(0xffffff, this.pressed ? 0.03 : 0.08).fillRect(fx + 1, fy + 2, 2, fh - 4);
    g.fillStyle(0x000000, 0.35).fillRect(fx + 2, fy + fh - 3, fw - 4, 2);
    // винтики по углам лицевой панели, если хватает места
    if (w >= 60) {
      g.fillStyle(METAL.rivet.num, 0.8);
      g.fillCircle(fx + 5, fy + 5, 1.5).fillCircle(fx + fw - 5, fy + 5, 1.5);
    }
    this.badge?.setPosition(w / 2 - 11, y + 11 + dy);
    this.label.setPosition(0, -TRAVEL / 2 + dy + 1);
    this.label.setColor(this.pressed ? METAL.highlight.css : METAL.paint.css);
  }
}
