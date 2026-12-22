import Phaser from 'phaser';
import { t } from '../../core/i18n';
import { cssSize } from '../../platform/display';
import type { Inventory } from '../../model/types';
import { beltLabel } from './state';
import type { Rect } from '../metal';
import { COMBAT_ROW_GAP, COMBAT_ROW_H } from './layout';
import { MetalButton } from '../MetalButton';
import { charsFit } from '../textwrap';
import { FONT_SIZE, METAL, MIN_TOUCH, theme } from '../theme';
import { makeText } from '../widgets';

const DEPTH = 15;
const ROW_GAP = COMBAT_ROW_GAP;

export interface CombatHudLayout {
  /** Верх нижней панели HUD. */
  panelY: number;
  /** Окно лога: над ним встаёт пояс. */
  logRect: Rect;
  /** Индикаторы: над ними мигает «ХОД ПРОТИВНИКА». */
  barsRect: Rect;
  /** Слот оружия: над ним «ПЕРЕЗАРЯДКА». */
  weaponRect: Rect;
  /** Правый край кнопок экранов: к нему прижаты «ПРИГНУТЬСЯ», «БЕЖАТЬ», «КОНЕЦ ХОДА». */
  right: number;
}

export interface CombatHudHandlers {
  endTurn(): void;
  reload(): void;
  crouch(): void;
  flee(): void;
  useBelt(slot: number): void;
}

/**
 * Боевая часть HUD: ряд «физических» кнопок над нижней панелью — пояс из трёх быстрых слотов над логом,
 * «ПЕРЕЗАР.» над слотом оружия, справа «ПРИГНУТЬСЯ», «БЕЖАТЬ» и крупная «КОНЕЦ ХОДА».
 * Между группами карта остаётся видна. В чужой ход кнопки гаснут, над индикаторами мигает «ХОД ПРОТИВНИКА».
 */
export class CombatHud {
  private readonly endTurnBtn: MetalButton;
  private readonly reloadBtn: MetalButton;
  private readonly crouchBtn: MetalButton;
  private readonly fleeBtn: MetalButton;
  private belt: MetalButton[] = [];
  private beltKey = '';
  private beltEmpty: boolean[] = [true, true, true];
  private readonly enemyBanner: Phaser.GameObjects.Container;
  private enemyTween?: Phaser.Tweens.Tween;
  private result?: Phaser.GameObjects.Container;
  private lay?: CombatHudLayout;
  private shown = false;
  private enabled = false;
  private inv?: Inventory;
  private dead = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly on: CombatHudHandlers,
  ) {
    this.endTurnBtn = new MetalButton(scene, t('combat.endTurn'), () => this.on.endTurn(), 116, 56).setDepth(DEPTH);
    this.reloadBtn = new MetalButton(scene, t('combat.reload'), () => this.on.reload(), 80, MIN_TOUCH).setDepth(DEPTH);
    this.crouchBtn = new MetalButton(scene, t('combat.crouch'), () => this.on.crouch(), 96, MIN_TOUCH).setDepth(DEPTH);
    this.fleeBtn = new MetalButton(scene, t('combat.flee'), () => this.on.flee(), 68, MIN_TOUCH).setDepth(DEPTH);

    const txt = makeText(scene, 0, 0, t('combat.enemyTurn'), {
      fontSize: `${FONT_SIZE.body}px`,
      fontStyle: 'bold',
      color: METAL.paint.css,
    }).setOrigin(0.5);
    const bg = scene.add.rectangle(0, 0, txt.width + 24, txt.height + 10, METAL.warning.num, 0.92).setStrokeStyle(2, METAL.darkest.num);
    this.enemyBanner = scene.add.container(0, 0, [bg, txt]).setDepth(DEPTH + 10).setVisible(false);
    this.setVisible(false);
  }

  layout(l: CombatHudLayout): void {
    this.lay = l;
    const baseY = l.panelY - ROW_GAP;
    const rowY = baseY - MIN_TOUCH / 2;

    // справа налево: КОНЕЦ ХОДА, БЕЖАТЬ, ПРИГНУТЬСЯ
    let x = l.right;
    const place = (b: MetalButton, w: number, h: number) => {
      b.resize(w, h);
      b.setPosition(x - w / 2, baseY - h / 2);
      x -= w + ROW_GAP;
    };
    place(this.endTurnBtn, 116, COMBAT_ROW_H);
    place(this.fleeBtn, 68, MIN_TOUCH);
    place(this.crouchBtn, 96, MIN_TOUCH);

    const wr = l.weaponRect;
    this.reloadBtn.resize(Math.max(MIN_TOUCH, wr.w), MIN_TOUCH).setPosition(wr.x + wr.w / 2, rowY);
    this.enemyBanner.setPosition(l.barsRect.x + l.barsRect.w / 2, rowY);
    this.beltKey = '';
    this.renderBelt();
    this.result?.setPosition(this.resultX(), this.resultY());
  }

  /** Инвентарь игрока изменился (пояс, патроны). */
  setInventory(inv: Inventory | undefined): void {
    this.inv = inv;
    // изменение могло прийти посреди рассылки ввода (тап по слоту пояса) — пересоздаём кнопки после неё
    queueMicrotask(() => {
      if (!this.dead) this.renderBelt();
    });
  }

  setVisible(v: boolean): void {
    this.shown = v;
    for (const b of [this.endTurnBtn, this.reloadBtn, this.crouchBtn, this.fleeBtn, ...this.belt]) b.setVisible(v);
    if (!v) this.setEnemyTurn(false);
  }

  /** Ход игрока — кнопки активны; иначе гаснут и мигает «ХОД ПРОТИВНИКА». */
  setPlayerTurn(playerTurn: boolean, canFlee = true): void {
    this.enabled = playerTurn;
    for (const b of [this.endTurnBtn, this.reloadBtn, this.crouchBtn]) b.setEnabled(playerTurn);
    this.fleeBtn.setEnabled(playerTurn && canFlee);
    this.belt.forEach((b, i) => b.setEnabled(playerTurn && !this.beltEmpty[i]));
    this.setEnemyTurn(this.shown && !playerTurn);
  }

  private setEnemyTurn(on: boolean): void {
    if (on === this.enemyBanner.visible) return;
    this.enemyBanner.setVisible(on).setAlpha(1);
    this.enemyTween?.remove();
    this.enemyTween = undefined;
    if (on) this.enemyTween = this.scene.tweens.add({ targets: this.enemyBanner, alpha: 0.3, duration: 520, yoyo: true, repeat: -1 });
  }

  /** Пояс пересоздаётся только при смене содержимого: у MetalButton подпись постоянная. */
  private renderBelt(): void {
    const l = this.lay;
    if (!l) return;
    const lr = l.logRect;
    const w = Phaser.Math.Clamp(Math.floor((lr.w - ROW_GAP * 2) / 3), MIN_TOUCH, 88);
    const chars = charsFit(w - 10, FONT_SIZE.small);
    const labels = [0, 1, 2].map((i) => beltLabel(this.inv, i, chars));
    const key = `${w}|${labels.map((b) => b.text).join('|')}`;
    if (key === this.beltKey) return;
    this.beltKey = key;
    this.belt.forEach((b) => b.destroy());
    this.beltEmpty = labels.map((b) => b.empty);
    const y = l.panelY - ROW_GAP - MIN_TOUCH / 2;
    this.belt = labels.map((b, i) => {
      const btn = new MetalButton(this.scene, b.text, () => this.on.useBelt(i), w, MIN_TOUCH, FONT_SIZE.small).setDepth(DEPTH);
      btn.setPosition(lr.x + w / 2 + i * (w + ROW_GAP), y);
      btn.setEnabled(this.enabled && !b.empty).setVisible(this.shown);
      return btn;
    });
  }

  /** Короткая плашка итога боя вверху экрана, гаснет сама. */
  showResult(text: string, topY: number): void {
    this.result?.destroy();
    const p = theme.phosphor;
    const txt = makeText(this.scene, 0, 0, text, { fontSize: `${FONT_SIZE.large}px`, fontStyle: 'bold', color: p.bright.css }).setOrigin(0.5);
    txt.setShadow(0, 0, p.main.css, 8, false, true);
    const g = this.scene.add.graphics();
    const w = txt.width + 40;
    const h = txt.height + 18;
    g.fillStyle(METAL.dark.num, 0.95).fillRoundedRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8, 6);
    g.lineStyle(1, METAL.highlight.num, 0.7).strokeRoundedRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8, 6);
    g.fillStyle(p.screen.num, 1).fillRect(-w / 2, -h / 2, w, h);
    g.lineStyle(1, p.main.num, 1).strokeRect(-w / 2 + 3.5, -h / 2 + 3.5, w - 7, h - 7);
    this.resultTop = topY;
    const c = this.scene.add.container(this.resultX(), this.resultY(), [g, txt]).setDepth(DEPTH + 12).setAlpha(0);
    this.result = c;
    this.scene.tweens.chain({
      targets: c,
      tweens: [
        { alpha: 1, duration: 160 },
        { alpha: 1, duration: 2400 },
        { alpha: 0, duration: 500 },
      ],
      onComplete: () => {
        c.destroy();
        if (this.result === c) this.result = undefined;
      },
    });
  }

  private resultTop = 0;

  private resultX(): number {
    return cssSize(this.scene).width / 2;
  }

  private resultY(): number {
    return this.resultTop + 26;
  }

  destroy(): void {
    this.dead = true;
    this.enemyTween?.remove();
    this.result?.destroy();
    for (const b of [this.endTurnBtn, this.reloadBtn, this.crouchBtn, this.fleeBtn, ...this.belt]) b.destroy();
    this.enemyBanner.destroy();
  }
}
