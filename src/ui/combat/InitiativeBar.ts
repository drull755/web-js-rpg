import Phaser from 'phaser';
import { t } from '../../core/i18n';
import type { CombatOrderEntry } from '../combatEvents';
import { fmt, clip } from '../format';
import type { Rect } from '../metal';
import { charsFit } from '../textwrap';
import { FONT_SIZE, METAL, theme } from '../theme';
import { makeTermText } from '../widgets';
import { QUEUE_GAP, QUEUE_H, QUEUE_MORE_W, queueWindow } from './layout';

export { QUEUE_H };
const DEPTH = 12;

/**
 * Очередь инициативы сверху экрана (spec 6.7): одна строка компактных плашек — имя и мини-полоса HP.
 * Текущий участник залит люминофором, игрок — ярким текстом, полоса HP врагов красная.
 * Ввод не перехватывает: тапы проходят карте.
 */
export class InitiativeBar {
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly names: Phaser.GameObjects.Text[] = [];
  private readonly more: Phaser.GameObjects.Text;
  private area: Rect = { x: 0, y: 0, w: 1, h: QUEUE_H };
  private order: CombatOrderEntry[] = [];
  private shown = true;

  constructor(private readonly scene: Phaser.Scene) {
    this.gfx = scene.add.graphics().setDepth(DEPTH);
    this.more = makeTermText(scene, 0, 0, '', { fontSize: `${FONT_SIZE.small}px` }).setOrigin(0.5).setDepth(DEPTH);
  }

  layout(area: Rect): void {
    this.area = area;
    this.render();
  }

  setOrder(order: CombatOrderEntry[]): void {
    this.order = order;
    this.render();
  }

  setVisible(v: boolean): void {
    this.shown = v;
    this.gfx.setVisible(v);
    this.render();
  }

  private render(): void {
    const g = this.gfx.clear();
    const p = theme.phosphor;
    const current = this.order.findIndex((e) => e.current);
    const win = queueWindow(this.order.length, current, this.area.w);
    const rowW = win.indices.length * win.plateW + (win.indices.length - 1) * QUEUE_GAP + (win.hidden ? QUEUE_GAP + QUEUE_MORE_W : 0);
    let x = Math.round(this.area.x + (this.area.w - rowW) / 2);
    const y = this.area.y;
    const h = this.area.h;

    while (this.names.length < win.indices.length) {
      this.names.push(makeTermText(this.scene, 0, 0, '', { fontSize: `${FONT_SIZE.small}px` }).setOrigin(0, 0).setDepth(DEPTH + 1));
    }
    this.names.forEach((n, i) => n.setVisible(this.shown && i < win.indices.length));

    const chars = charsFit(win.plateW - 8, FONT_SIZE.small);
    win.indices.forEach((idx, i) => {
      const e = this.order[idx];
      const txt = this.names[i];
      if (!e || !txt) return;
      // плашка: подложка экрана + рамка; текущий — заливка люминофором
      g.fillStyle(METAL.darkest.num, 0.82).fillRect(x - 1, y - 1, win.plateW + 2, h + 2);
      g.fillStyle(e.current ? p.main.num : p.screen.num, e.current ? 1 : 0.92).fillRect(x, y, win.plateW, h);
      g.lineStyle(1, e.current ? p.bright.num : e.isPlayer ? p.main.num : p.dim.num, 1).strokeRect(x + 0.5, y + 0.5, win.plateW - 1, h - 1);
      // мини-полоса HP
      const bw = win.plateW - 8;
      const ratio = e.maxHp > 0 ? Phaser.Math.Clamp(e.hp / e.maxHp, 0, 1) : 0;
      const barColor = e.current ? p.screen.num : e.isPlayer ? p.main.num : METAL.warning.num;
      g.fillStyle(e.current ? p.dim.num : p.dark.num, 1).fillRect(x + 4, y + h - 7, bw, 4);
      g.fillStyle(barColor, 1).fillRect(x + 4, y + h - 7, Math.round(bw * ratio), 4);

      const color = e.current ? p.screen.css : e.isPlayer ? p.bright.css : p.main.css;
      txt.setText(clip(e.name, chars)).setColor(color).setPosition(x + 4, y + 2);
      x += win.plateW + QUEUE_GAP;
    });

    this.more.setVisible(this.shown && win.hidden > 0);
    if (win.hidden > 0) {
      g.fillStyle(p.screen.num, 0.85).fillRect(x, y, QUEUE_MORE_W, h);
      this.more.setText(fmt(t('combat.queue.more'), { n: win.hidden })).setColor(p.dim.css).setPosition(x + QUEUE_MORE_W / 2, y + h / 2);
    }
  }

  destroy(): void {
    this.gfx.destroy();
    this.more.destroy();
    this.names.forEach((n) => n.destroy());
  }
}
