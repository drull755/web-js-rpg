/**
 * Элементы ЭЛТ-терминала: печать текста при появлении, мигающий курсор и меню
 * в стиле командной строки. Используются главным меню и КПК.
 */
import Phaser from 'phaser';
import { glowShadow } from './crt';
import { CHAR_WIDTH_EM } from './textwrap';
import { FONT_SIZE, MIN_TOUCH, theme } from './theme';
import { gameSettings, textCps } from './settings';
import { makeTermText } from './widgets';

/** Печатает тексты по очереди, символ за символом. Тап или клавиша могут допечатать сразу (`skip`). */
export class Typewriter {
  private readonly queue: { text: Phaser.GameObjects.Text; full: string }[] = [];
  private index = 0;
  private shown = 0;
  private timer?: Phaser.Time.TimerEvent;
  private finished = false;

  constructor(
    private readonly scene: Phaser.Scene,
    /** Символов в секунду. */
    private readonly cps = 120,
    private readonly onDone?: () => void,
  ) {}

  add(text: Phaser.GameObjects.Text, full = text.text): this {
    this.queue.push({ text, full });
    text.setText('');
    return this;
  }

  /** Текст, который печатается сейчас (для курсора). */
  get current(): Phaser.GameObjects.Text | undefined {
    return this.queue[Math.min(this.index, this.queue.length - 1)]?.text;
  }

  get done(): boolean {
    return this.finished;
  }

  start(): this {
    // без эффектов ЭЛТ печатаем быстрее, но не мгновенно — сохраняем ощущение терминала
    const base = !theme.settings.crtEffects && this.cps < 400 ? this.cps * 3 : this.cps;
    const cps = textCps(base, gameSettings.settings.textSpeed);
    if (!Number.isFinite(cps)) {
      this.skip();
      return this;
    }
    return this.run(cps);
  }

  private run(cps: number): this {
    let carry = 0;
    this.timer = this.scene.time.addEvent({
      delay: 16,
      loop: true,
      callback: () => {
        carry += (cps * 16) / 1000;
        const step = Math.floor(carry);
        carry -= step;
        for (let i = 0; i < step; i++) if (!this.advance()) return;
      },
    });
    return this;
  }

  /** Допечатать всё сразу. */
  skip(): void {
    if (this.finished) return;
    for (const item of this.queue) item.text.setText(item.full);
    this.finish();
  }

  /** Один символ; false, когда печатать нечего. */
  private advance(): boolean {
    const item = this.queue[this.index];
    if (!item) {
      this.finish();
      return false;
    }
    this.shown++;
    item.text.setText(item.full.slice(0, this.shown));
    if (this.shown >= item.full.length) {
      this.index++;
      this.shown = 0;
    }
    return true;
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    this.index = this.queue.length;
    this.timer?.remove();
    this.onDone?.();
  }

  destroy(): void {
    this.timer?.remove();
  }
}

/** Мигающий блочный курсор. Ставится сразу за текстом с origin (0, 0.5). */
export class BlinkCursor {
  readonly rect: Phaser.GameObjects.Rectangle;
  private readonly timer: Phaser.Time.TimerEvent;
  private shown = true;

  constructor(scene: Phaser.Scene, private readonly fontPx: number = FONT_SIZE.large) {
    this.rect = scene.add
      .rectangle(0, 0, fontPx * CHAR_WIDTH_EM, fontPx * 0.9, theme.phosphor.main.num)
      .setOrigin(0, 0.5)
      .setDepth(10);
    this.timer = scene.time.addEvent({ delay: 530, loop: true, callback: () => this.shown && this.rect.setVisible(!this.rect.visible) });
  }

  /** Показать (мигает) или спрятать курсор. */
  show(on: boolean): void {
    this.shown = on;
    this.rect.setVisible(on);
  }

  placeAfter(text: Phaser.GameObjects.Text, color = theme.phosphor.main.num): void {
    const left = text.x - text.displayWidth * text.originX;
    const midY = text.y - text.displayHeight * text.originY + text.displayHeight / 2;
    this.rect.setPosition(left + text.displayWidth + 2, midY).setFillStyle(color);
    this.rect.setSize(this.fontPx * CHAR_WIDTH_EM, this.fontPx * 0.9);
  }

  destroy(): void {
    this.timer.remove();
    this.rect.destroy();
  }
}

export interface TermMenuItem {
  label: string;
  /** Неактивный пункт: виден приглушённо, выбрать нельзя. */
  disabled?: boolean;
  /** Пометка справа от неактивного пункта, например «[НЕТ ДАННЫХ]». */
  note?: string;
  action?: () => void;
}

/**
 * Меню в стиле командной строки: `> ПУНКТ`. Выбранная строка инвертируется,
 * за ней мигает курсор. Каждая строка — тач-цель не ниже 48 px.
 */
export class TermMenu {
  private readonly rows: {
    bg: Phaser.GameObjects.Rectangle;
    text: Phaser.GameObjects.Text;
    zone: Phaser.GameObjects.Zone;
    item: TermMenuItem;
  }[] = [];
  private selected = 0;
  private readonly cursor: BlinkCursor;
  private readonly offKeys: (() => void)[] = [];
  private enabledInput = true;

  constructor(
    scene: Phaser.Scene,
    items: TermMenuItem[],
    private readonly fontPx: number = FONT_SIZE.large,
    keyboard = true,
  ) {
    this.cursor = new BlinkCursor(scene, fontPx);
    items.forEach((item, i) => {
      const bg = scene.add.rectangle(0, 0, 1, 1, theme.phosphor.main.num).setOrigin(0, 0.5).setVisible(false);
      const text = makeTermText(scene, 0, 0, this.labelOf(item), { fontSize: `${fontPx}px` }).setOrigin(0, 0.5);
      const zone = scene.add.zone(0, 0, 1, 1).setOrigin(0, 0.5);
      if (!item.disabled) {
        zone.setInteractive({ useHandCursor: true });
        zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OVER, () => this.select(i));
        zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.select(i));
        zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => this.activate(i));
      }
      this.rows.push({ bg, text, zone, item });
    });
    this.selected = Math.max(0, items.findIndex((it) => !it.disabled));
    if (keyboard && scene.input.keyboard) {
      const kb = scene.input.keyboard;
      const on = (ev: string, fn: () => void) => {
        kb.on(ev, fn);
        this.offKeys.push(() => kb.off(ev, fn));
      };
      on('keydown-UP', () => this.move(-1));
      on('keydown-DOWN', () => this.move(1));
      on('keydown-ENTER', () => this.activate(this.selected));
      on('keydown-SPACE', () => this.activate(this.selected));
    }
    this.refresh();
  }

  /** Тексты строк — для печати машинкой. */
  get texts(): Phaser.GameObjects.Text[] {
    return this.rows.map((r) => r.text);
  }

  /** Полный текст строки (с префиксом и пометкой). */
  labelOf(item: TermMenuItem): string {
    return `> ${item.label}${item.note ? `  ${item.note}` : ''}`;
  }

  /** Раскладывает строки начиная с (x, y) — y центра первой строки. */
  layout(x: number, y: number, width: number, rowH = MIN_TOUCH, minH: number = MIN_TOUCH): void {
    const h = Math.max(minH, rowH);
    this.rows.forEach((r, i) => {
      const cy = y + i * h;
      r.bg.setPosition(x, cy).setSize(width, Math.min(h - 8, this.fontPx + 10));
      r.text.setPosition(x + 6, cy);
      r.zone.setPosition(x, cy).setSize(width, h);
      r.zone.input?.hitArea.setTo(0, 0, width, h);
    });
    this.refresh();
  }

  /** Блокирует ввод (пока идёт печать) и прячет курсор. */
  setInputEnabled(enabled: boolean): void {
    this.enabledInput = enabled;
    this.refresh();
  }

  private move(dir: number): void {
    if (!this.enabledInput || this.rows.length === 0) return;
    let i = this.selected;
    for (let n = 0; n < this.rows.length; n++) {
      i = (i + dir + this.rows.length) % this.rows.length;
      if (!this.rows[i]?.item.disabled) break;
    }
    this.select(i);
  }

  private select(i: number): void {
    if (!this.enabledInput || this.rows[i]?.item.disabled) return;
    this.selected = i;
    this.refresh();
  }

  private activate(i: number): void {
    const row = this.rows[i];
    if (!this.enabledInput || !row || row.item.disabled) return;
    this.select(i);
    row.item.action?.();
  }

  refresh(): void {
    const p = theme.phosphor;
    this.rows.forEach((r, i) => {
      const sel = this.enabledInput && i === this.selected && !r.item.disabled;
      r.bg.setVisible(sel).setFillStyle(p.main.num);
      r.text.setColor(r.item.disabled ? p.dim.css : sel ? p.screen.css : p.main.css);
      if (sel) r.text.setShadow(0, 0, 'transparent', 0);
      else glowShadow(r.text, r.item.disabled ? p.dark.css : p.main.css);
    });
    const sel = this.rows[this.selected];
    this.cursor.show(this.enabledInput && !!sel);
    if (sel && this.enabledInput) this.cursor.placeAfter(sel.text, p.screen.num);
  }

  destroy(): void {
    this.offKeys.forEach((off) => off());
    this.cursor.destroy();
    for (const r of this.rows) {
      r.bg.destroy();
      r.text.destroy();
      r.zone.destroy();
    }
  }
}
