/**
 * Виджеты экрана-терминала для КПК, создания персонажа и окна контейнера:
 * кнопка в рамке (инвертируется, когда выбрана) и список с прокруткой пальцем.
 * Все тач-цели не ниже MIN_TOUCH.
 */
import Phaser from 'phaser';
import { ITEM_ICON_SIZE } from '../art/itemIcons';
import { glowShadow } from './crt';
import { ITEM_ICON_TEXTURE, itemIconScale } from './itemIcon';
import { FONT_SIZE, METAL, MIN_TOUCH, theme } from './theme';
import { makeTermText } from './widgets';

/** Кнопка терминала: рамка люминофора и подпись. Выбранная — залита, неактивная — приглушена. */
export class TermButton extends Phaser.GameObjects.Container {
  private readonly bg: Phaser.GameObjects.Rectangle;
  private readonly label: Phaser.GameObjects.Text;
  private bw: number;
  private bh: number;
  private selected = false;
  private enabled = true;
  private pressed = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    private onClick: () => void,
    fontPx: number = FONT_SIZE.body,
  ) {
    super(scene, x, y);
    this.bw = w;
    this.bh = Math.max(h, 1);
    this.bg = scene.add.rectangle(0, 0, w, this.bh, 0, 0).setOrigin(0);
    this.label = makeTermText(scene, w / 2, this.bh / 2, text, { fontSize: `${fontPx}px`, align: 'center' }).setOrigin(0.5);
    // зона нажатия не меньше 48×48, даже если рамка нарисована меньше; отдельная Zone внутри
    // контейнера — у самого Container hit-area отсчитывается от центра, это легко перепутать
    const hw = Math.max(w, MIN_TOUCH);
    const hh = Math.max(this.bh, MIN_TOUCH);
    const zone = scene.add.zone((w - hw) / 2, (this.bh - hh) / 2, hw, hh).setOrigin(0).setInteractive({ useHandCursor: true });
    this.add([this.bg, this.label, zone]);
    zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      if (!this.enabled) return;
      this.pressed = true;
      this.redraw();
    });
    zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, () => {
      this.pressed = false;
      this.redraw();
    });
    zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
      if (!this.pressed) return;
      this.pressed = false;
      this.redraw();
      if (this.enabled) this.onClick();
    });
    scene.add.existing(this);
    this.redraw();
  }

  setLabel(text: string): this {
    this.label.setText(text);
    return this;
  }

  /** Подпись прижата к левому краю (строки-переключатели в сетке). */
  alignLeft(pad = 8): this {
    this.label.setOrigin(0, 0.5).setPosition(pad, this.bh / 2);
    return this;
  }

  setSelected(selected: boolean): this {
    this.selected = selected;
    this.redraw();
    return this;
  }

  setEnabled(enabled: boolean): this {
    this.enabled = enabled;
    if (!enabled) this.pressed = false;
    this.redraw();
    return this;
  }

  setAction(fn: () => void): this {
    this.onClick = fn;
    return this;
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  private redraw(): void {
    const p = theme.phosphor;
    const fill = this.enabled && (this.selected || this.pressed);
    this.bg.setFillStyle(fill ? (this.pressed ? p.dim.num : p.main.num) : p.screen.num, 1);
    this.bg.setStrokeStyle(1, this.enabled ? p.main.num : p.dark.num);
    this.bg.setSize(this.bw, this.bh);
    const color = !this.enabled ? p.dim.css : fill ? p.screen.css : p.main.css;
    this.label.setColor(color);
    if (fill) this.label.setShadow(0, 0, 'transparent', 0);
    else glowShadow(this.label, this.enabled ? p.main.css : p.dark.css);
  }
}

export interface ListRow {
  /** Текст строки (одна строка, обрезается по ширине). */
  text: string;
  /** Текст справа (количество, значение). */
  right?: string;
  /** Яркая строка (надето, выбрано). */
  bright?: boolean;
  /** Приглушённая строка. */
  dim?: boolean;
  /** Кадр иконки предмета из атласа ITEM_ICON_TEXTURE (рисуется слева, текст сдвигается). */
  icon?: number;
  /** Красная строка: требует внимания. */
  warn?: boolean;
}

/**
 * Список с виртуальной прокруткой: рисуются только видимые строки, палец тянет список,
 * колесо мыши тоже. Тап по строке — `onTap(index)`. Без масок — устойчиво к зуму камеры.
 */
export class TermList {
  private rows: ListRow[] = [];
  private readonly bgs: Phaser.GameObjects.Rectangle[] = [];
  private readonly texts: Phaser.GameObjects.Text[] = [];
  private readonly rights: Phaser.GameObjects.Text[] = [];
  private readonly icons: Phaser.GameObjects.Image[] = [];
  private readonly iconPx: number;
  private readonly zone: Phaser.GameObjects.Zone;
  private readonly bar: Phaser.GameObjects.Rectangle;
  private readonly visible: number;
  private offset = 0;
  private selected = -1;
  private dragStartY = 0;
  private dragStartOffset = 0;
  private dragging = false;
  /** Палец опустился на список (а не пришёл на него с чужой кнопки). */
  private armed = false;
  private readonly offs: (() => void)[] = [];
  private onScroll?: (offset: number) => void;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly x: number,
    private readonly y: number,
    private readonly w: number,
    private readonly h: number,
    private readonly rowH: number,
    private readonly onTap: (index: number) => void,
    private readonly fontPx: number = FONT_SIZE.body,
  ) {
    this.visible = Math.max(1, Math.floor(h / rowH));
    const iconScale = itemIconScale(rowH - 6);
    this.iconPx = ITEM_ICON_SIZE * iconScale;
    const hasIcons = scene.textures.exists(ITEM_ICON_TEXTURE);
    for (let i = 0; i < this.visible; i++) {
      const cy = y + i * rowH + rowH / 2;
      this.bgs.push(scene.add.rectangle(x, cy, w - 8, rowH - 4, 0, 0).setOrigin(0, 0.5));
      if (hasIcons)
        this.icons.push(
          scene.add.image(x + 6 + this.iconPx / 2, Math.round(cy), ITEM_ICON_TEXTURE, 0).setScale(iconScale).setVisible(false),
        );
      this.texts.push(makeTermText(scene, x + 6, cy, '', { fontSize: `${fontPx}px` }).setOrigin(0, 0.5));
      this.rights.push(makeTermText(scene, x + w - 14, cy, '', { fontSize: `${fontPx}px` }).setOrigin(1, 0.5));
    }
    this.bar = scene.add.rectangle(x + w - 3, y, 3, 10, theme.phosphor.dim.num).setOrigin(0.5, 0);
    this.zone = scene.add.zone(x, y, w, h).setOrigin(0).setInteractive({ useHandCursor: true });

    this.zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (ptr: Phaser.Input.Pointer) => {
      this.dragStartY = ptr.y;
      this.dragStartOffset = this.offset;
      this.dragging = false;
      this.armed = true;
    });
    this.zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, () => (this.armed = false));
    const move = (ptr: Phaser.Input.Pointer) => {
      if (!ptr.isDown || !this.zone.active) return;
      if (!this.zone.getBounds().contains(ptr.downX / this.zoom(), ptr.downY / this.zoom())) return;
      const dy = (ptr.y - this.dragStartY) / this.zoom();
      if (Math.abs(dy) > 8) this.dragging = true;
      if (this.dragging) this.setOffset(this.dragStartOffset - Math.round(dy / this.rowH));
    };
    scene.input.on(Phaser.Input.Events.POINTER_MOVE, move);
    this.offs.push(() => scene.input.off(Phaser.Input.Events.POINTER_MOVE, move));
    this.zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, (ptr: Phaser.Input.Pointer) => {
      const armed = this.armed;
      this.armed = false;
      if (this.dragging || !armed) {
        this.dragging = false;
        return;
      }
      const localY = ptr.worldY - this.y;
      const i = this.offset + Math.floor(localY / this.rowH);
      if (i >= 0 && i < this.rows.length) this.onTap(i);
    });
    this.zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_WHEEL, (_p: unknown, _dx: number, dy: number) => {
      this.setOffset(this.offset + Math.sign(dy));
    });
  }

  /** Коэффициент экранных пикселей pointer.x/y к CSS-пикселям сцены. */
  private zoom(): number {
    return this.scene.cameras.main.zoom || 1;
  }

  setRows(rows: ListRow[]): void {
    this.rows = rows;
    this.setOffset(this.offset);
  }

  /**
   * Прокрутка, которая переживает пересоздание списка: восстановить `offset` и сообщать о каждом
   * следующем изменении. undefined — оставить как есть. Можно звать и до setRows: длина списка
   * ещё неизвестна, поэтому к ней позиция прижмётся, когда придут строки.
   */
  keepScroll(offset: number | undefined, onScroll: (offset: number) => void): void {
    if (offset !== undefined) {
      if (this.rows.length > 0) this.setOffset(offset);
      else this.offset = offset;
    }
    this.onScroll = onScroll;
  }

  /** Выделенная строка (инвертируется); -1 — без выделения. `reveal` — прокрутить к ней. */
  setSelected(index: number, reveal = true): void {
    this.selected = index;
    if (reveal && index >= 0) {
      if (index < this.offset) this.offset = index;
      else if (index >= this.offset + this.visible) this.offset = index - this.visible + 1;
      this.onScroll?.(this.offset);
    }
    this.render();
  }

  private setOffset(v: number): void {
    this.offset = Phaser.Math.Clamp(v, 0, Math.max(0, this.rows.length - this.visible));
    this.onScroll?.(this.offset);
    this.render();
  }

  private render(): void {
    const p = theme.phosphor;
    const chars = Math.floor((this.w - 24) / (this.fontPx / 2));
    for (let i = 0; i < this.visible; i++) {
      const row = this.rows[this.offset + i];
      const txt = this.texts[i];
      const right = this.rights[i];
      const bg = this.bgs[i];
      if (!txt || !right || !bg) continue;
      const icon = this.icons[i];
      const withIcon = !!row && row.icon !== undefined && !!icon;
      icon?.setVisible(withIcon);
      if (withIcon) icon.setFrame(row.icon!);
      txt.setX(this.x + 6 + (withIcon ? this.iconPx + 6 : 0));
      if (!row) {
        txt.setText('');
        right.setText('');
        bg.setFillStyle(0, 0);
        continue;
      }
      const sel = this.offset + i === this.selected;
      const rightText = row.right ?? '';
      const iconChars = withIcon ? Math.ceil((this.iconPx + 6) / (this.fontPx / 2)) : 0;
      const room = Math.max(4, chars - iconChars - (rightText ? rightText.length + 1 : 0));
      txt.setText(row.text.length > room ? `${row.text.slice(0, room - 1)}…` : row.text);
      right.setText(rightText);
      bg.setFillStyle(p.main.num, sel ? 1 : 0);
      const color = sel ? p.screen.css : row.warn ? METAL.warning.css : row.bright ? p.bright.css : row.dim ? p.dim.css : p.main.css;
      for (const t of [txt, right]) {
        t.setColor(color);
        if (sel) t.setShadow(0, 0, 'transparent', 0);
        else glowShadow(t, row.warn ? METAL.warning.css : p.main.css);
      }
    }
    const total = this.rows.length;
    const show = total > this.visible;
    this.bar.setVisible(show);
    if (show) {
      const bh = Math.max(12, (this.h * this.visible) / total);
      const by = this.y + ((this.h - bh) * this.offset) / (total - this.visible);
      this.bar.setPosition(this.x + this.w - 3, by).setSize(3, bh).setFillStyle(p.dim.num);
    }
  }

  /** Все объекты списка (для учёта и удаления сценой). */
  get objects(): Phaser.GameObjects.GameObject[] {
    return [...this.bgs, ...this.icons, ...this.texts, ...this.rights, this.bar, this.zone];
  }

  destroy(): void {
    this.offs.forEach((off) => off());
    for (const o of this.objects) o.destroy();
  }
}
