/**
 * Нумерованные варианты ответа (spec 10.3): строка ≥ 48 px, номер, подпись проверки навыка
 * своим цветом (`[Красноречие 60]` зелёным — хватает, красным с пометкой — нет), текст в две строки.
 * Прокрутка пальцем и колесом, если вариантов больше, чем влезает. Клавиши 1–9 выбирают вариант.
 */
import Phaser from 'phaser';
import { glowShadow } from '../crt';
import { charsFit, CHAR_WIDTH_EM } from '../textwrap';
import { FONT_SIZE, MIN_TOUCH, theme } from '../theme';
import { makeTermText } from '../widgets';
import { layoutChoice } from './layout';

export interface ChoiceRow {
  text: string;
  /** Подпись проверки, уже с пометкой о провале, если надо. */
  label?: string;
  labelOk?: boolean;
  disabled?: boolean;
}

/** Пройденная проверка — зелёная плашка (и в янтарном режиме люминофора), проваленная — красный текст. */
export const CHECK_OK = { num: 0x3cff6e, css: '#3cff6e' } as const;
export const CHECK_FAIL = { num: 0xff5a3c, css: '#ff5a3c' } as const;

interface RowObjects {
  bg: Phaser.GameObjects.Rectangle;
  num: Phaser.GameObjects.Text;
  label: Phaser.GameObjects.Text;
  /** Плашка под подписью пройденной проверки. */
  badge: Phaser.GameObjects.Rectangle;
  body: Phaser.GameObjects.Text;
}

export class ChoiceList {
  private rows: ChoiceRow[] = [];
  private readonly objs: RowObjects[] = [];
  private readonly bar: Phaser.GameObjects.Rectangle;
  private readonly zone: Phaser.GameObjects.Zone;
  private readonly visible: number;
  private offset = 0;
  private pressed = -1;
  private dragStartY = 0;
  private dragStartOffset = 0;
  private dragging = false;
  private readonly offs: (() => void)[] = [];
  private readonly numW: number;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly x: number,
    private readonly y: number,
    private readonly w: number,
    private readonly h: number,
    private readonly onPick: (row: number) => void,
    private readonly rowH = MIN_TOUCH,
    private readonly fontPx: number = FONT_SIZE.body,
  ) {
    this.visible = Math.max(1, Math.floor(h / rowH));
    this.numW = fontPx * CHAR_WIDTH_EM * 3;
    for (let i = 0; i < this.visible; i++) {
      const top = y + i * rowH;
      const cy = top + rowH / 2;
      this.objs.push({
        bg: scene.add.rectangle(x, cy, w - 8, rowH - 4, 0, 0).setOrigin(0, 0.5),
        num: makeTermText(scene, x + 6, cy, '', { fontSize: `${fontPx}px` }).setOrigin(0, 0.5),
        body: makeTermText(scene, x + 6 + this.numW, cy, '', { fontSize: `${fontPx}px`, lineSpacing: 1 }).setOrigin(0, 0.5),
        badge: scene.add.rectangle(x + 6 + this.numW, cy, 1, 1, CHECK_OK.num).setOrigin(0, 0).setVisible(false),
        label: makeTermText(scene, x + 6 + this.numW, cy, '', { fontSize: `${fontPx}px` }).setOrigin(0, 0),
      });
    }
    this.bar = scene.add.rectangle(x + w - 3, y, 3, 10, theme.phosphor.dim.num).setOrigin(0.5, 0).setVisible(false);
    this.zone = scene.add.zone(x, y, w, Math.min(h, this.visible * rowH)).setOrigin(0).setInteractive({ useHandCursor: true });

    this.zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (ptr: Phaser.Input.Pointer) => {
      this.dragStartY = ptr.y;
      this.dragStartOffset = this.offset;
      this.dragging = false;
      const i = this.rowAt(ptr);
      this.pressed = this.rows[i] && !this.rows[i]?.disabled ? i : -1;
      this.render();
    });
    const move = (ptr: Phaser.Input.Pointer): void => {
      if (!ptr.isDown || !this.zone.active) return;
      if (!this.zone.getBounds().contains(ptr.downX / this.zoom(), ptr.downY / this.zoom())) return;
      const dy = (ptr.y - this.dragStartY) / this.zoom();
      if (Math.abs(dy) > 10) {
        this.dragging = true;
        this.pressed = -1;
      }
      if (this.dragging) this.setOffset(this.dragStartOffset - Math.round(dy / this.rowH));
    };
    scene.input.on(Phaser.Input.Events.POINTER_MOVE, move);
    this.offs.push(() => scene.input.off(Phaser.Input.Events.POINTER_MOVE, move));
    this.zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, () => {
      this.pressed = -1;
      this.render();
    });
    this.zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, (ptr: Phaser.Input.Pointer) => {
      const was = this.pressed;
      this.pressed = -1;
      this.render();
      if (this.dragging) {
        this.dragging = false;
        return;
      }
      const i = this.rowAt(ptr);
      if (i === was && i >= 0) this.onPick(i);
    });
    this.zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_WHEEL, (_p: unknown, _dx: number, dy: number) => {
      this.setOffset(this.offset + Math.sign(dy));
    });
  }

  private zoom(): number {
    return this.scene.cameras.main.zoom || 1;
  }

  private rowAt(ptr: Phaser.Input.Pointer): number {
    return this.offset + Math.floor((ptr.worldY - this.y) / this.rowH);
  }

  setRows(rows: ChoiceRow[]): void {
    this.rows = rows;
    this.offset = 0;
    this.pressed = -1;
    this.render();
  }

  private setOffset(v: number): void {
    this.offset = Phaser.Math.Clamp(v, 0, Math.max(0, this.rows.length - this.visible));
    this.render();
  }

  private render(): void {
    const p = theme.phosphor;
    const chars = charsFit(this.w - this.numW - 22, this.fontPx);
    for (let i = 0; i < this.visible; i++) {
      const o = this.objs[i];
      if (!o) continue;
      const ri = this.offset + i;
      const row = this.rows[ri];
      if (!row) {
        o.num.setText('');
        o.body.setText('');
        o.label.setText('');
        o.badge.setVisible(false);
        o.bg.setFillStyle(0, 0).setStrokeStyle(0);
        continue;
      }
      const sel = ri === this.pressed;
      const { lines } = layoutChoice(row.text, row.label, chars);
      const base = row.disabled ? p.dim : p.main;
      const textColor = sel ? p.screen.css : base.css;
      o.bg.setFillStyle(p.main.num, sel ? 1 : 0).setStrokeStyle(1, row.disabled ? p.dark.num : p.dim.num, sel ? 0 : 0.6);
      o.num.setText(`${ri + 1}.`).setColor(textColor);
      o.body.setText(lines.join('\n')).setColor(textColor);
      for (const t of [o.num, o.body]) {
        if (sel) t.setShadow(0, 0, 'transparent', 0);
        else glowShadow(t, row.disabled ? p.dark.css : p.main.css);
      }
      // подпись проверки — поверх пробелов в начале первой строки
      if (row.label) {
        const top = o.body.y - o.body.displayHeight / 2;
        o.label.setText(row.label).setY(top);
        if (row.labelOk) {
          o.label.setColor(p.screen.css).setShadow(0, 0, 'transparent', 0);
          o.badge.setPosition(o.label.x - 2, top).setSize(o.label.displayWidth + 4, o.label.displayHeight).setVisible(true);
          o.badge.setFillStyle(sel ? p.screen.num : CHECK_OK.num, 1);
          if (sel) o.label.setColor(CHECK_OK.css);
        } else {
          o.badge.setVisible(false);
          o.label.setColor(sel ? p.screen.css : CHECK_FAIL.css);
          if (sel) o.label.setShadow(0, 0, 'transparent', 0);
          else glowShadow(o.label, CHECK_FAIL.css);
        }
      } else {
        o.label.setText('');
        o.badge.setVisible(false);
      }
    }
    const scrollable = this.rows.length > this.visible;
    this.bar.setVisible(scrollable);
    if (scrollable) {
      const bh = Math.max(12, (this.h * this.visible) / this.rows.length);
      const by = this.y + ((this.h - bh) * this.offset) / (this.rows.length - this.visible);
      this.bar.setPosition(this.x + this.w - 3, by).setSize(3, bh).setFillStyle(p.dim.num);
    }
  }

  destroy(): void {
    this.offs.forEach((off) => off());
    for (const o of this.objs) {
      o.bg.destroy();
      o.num.destroy();
      o.body.destroy();
      o.label.destroy();
      o.badge.destroy();
    }
    this.bar.destroy();
    this.zone.destroy();
  }
}
