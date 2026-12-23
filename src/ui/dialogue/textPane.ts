/**
 * Окно реплик: печать посимвольно, прокрутка пальцем и колесом, тап допечатывает, потом листает.
 * Рисуются только видимые строки (без масок — устойчиво к зуму камеры, как TermList).
 */
import Phaser from 'phaser';
import { glowShadow } from '../crt';
import { charsFit } from '../textwrap';
import { FONT_SIZE, theme } from '../theme';
import { gameSettings, textCps } from '../settings';
import { makeTermText } from '../widgets';
import { layoutParagraphs, type PaneLine } from './layout';

/** Высота строки реплики. */
const LINE_H = 19;

/** Сколько строк и знаков в строке помещается в окно w×h; справа место под полосу прокрутки и пометку «▼ ещё». */
export function paneFit(w: number, h: number, moreLabel: string, fontPx: number = FONT_SIZE.body, lineH = LINE_H): { visible: number; chars: number } {
  return {
    visible: Math.max(1, Math.floor(h / lineH)),
    chars: charsFit(w - 14 - moreLabel.length * FONT_SIZE.small * 0.5, fontPx),
  };
}

export class TextPane {
  /** Тап по тексту, когда всё напечатано и долистано до конца (до того тап листает дальше). */
  onTap?: () => void;
  private lines: PaneLine[] = [];
  private starts: number[] = [];
  private total = 0;
  private typed = 0;
  private offset = 0;
  /** Игрок сам прокрутил — не тянем окно за печатью. */
  private userScrolled = false;
  /** Печать закончена, onTypedAll уже вызван. */
  private done = true;
  private readonly texts: Phaser.GameObjects.Text[] = [];
  private readonly bar: Phaser.GameObjects.Rectangle;
  private readonly more: Phaser.GameObjects.Text;
  private readonly zone: Phaser.GameObjects.Zone;
  private readonly visible: number;
  private readonly chars: number;
  private timer?: Phaser.Time.TimerEvent;
  private dragStartY = 0;
  private dragStartOffset = 0;
  private dragging = false;
  private readonly offs: (() => void)[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly x: number,
    private readonly y: number,
    private readonly w: number,
    private readonly h: number,
    private readonly onTypedAll: () => void,
    moreLabel: string,
    fontPx: number = FONT_SIZE.body,
    private readonly lineH = LINE_H,
  ) {
    ({ visible: this.visible, chars: this.chars } = paneFit(w, h, moreLabel, fontPx, lineH));
    for (let i = 0; i < this.visible; i++) {
      this.texts.push(makeTermText(scene, x, y + i * lineH, '', { fontSize: `${fontPx}px` }));
    }
    this.bar = scene.add.rectangle(x + w - 3, y, 3, 10, theme.phosphor.dim.num).setOrigin(0.5, 0).setVisible(false);
    this.more = makeTermText(scene, x + w - 8, y + h, moreLabel, { fontSize: `${FONT_SIZE.small}px`, color: theme.phosphor.dim.css })
      .setOrigin(1, 1)
      .setVisible(false);
    this.zone = scene.add.zone(x, y, w, h).setOrigin(0).setInteractive();

    let armed = false; // палец опустился на этот текст, а не пришёл с другого места
    this.zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (ptr: Phaser.Input.Pointer) => {
      this.dragStartY = ptr.y;
      this.dragStartOffset = this.offset;
      this.dragging = false;
      armed = true;
    });
    this.zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, () => (armed = false));
    const move = (ptr: Phaser.Input.Pointer): void => {
      if (!ptr.isDown || !this.zone.active) return;
      if (!this.zone.getBounds().contains(ptr.downX / this.zoom(), ptr.downY / this.zoom())) return;
      const dy = (ptr.y - this.dragStartY) / this.zoom();
      if (Math.abs(dy) > 8) this.dragging = true;
      if (this.dragging) this.scrollTo(this.dragStartOffset - Math.round(dy / this.lineH), true);
    };
    scene.input.on(Phaser.Input.Events.POINTER_MOVE, move);
    this.offs.push(() => scene.input.off(Phaser.Input.Events.POINTER_MOVE, move));
    this.zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
      const started = armed;
      armed = false;
      if (this.dragging || !started) {
        this.dragging = false;
        return;
      }
      if (this.typing) this.skip();
      else if (this.offset < this.maxOffset()) this.scrollTo(this.offset + Math.max(1, this.visible - 1), true);
      else this.onTap?.();
    });
    this.zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_WHEEL, (_p: unknown, _dx: number, dy: number) => {
      this.scrollTo(this.offset + Math.sign(dy) * 2, true);
    });
  }

  private zoom(): number {
    return this.scene.cameras.main.zoom || 1;
  }

  get typing(): boolean {
    return this.typed < this.total;
  }

  /** Новый текст. `instant` — без печати (перерисовка после поворота экрана). */
  setContent(paras: readonly PaneLine[], instant = false): void {
    this.timer?.remove();
    this.lines = layoutParagraphs(paras, this.chars);
    this.starts = [];
    let n = 0;
    for (const l of this.lines) {
      this.starts.push(n);
      n += Math.max(1, l.text.length);
    }
    this.total = n;
    this.typed = 0;
    this.offset = 0;
    this.userScrolled = false;
    this.done = false;
    const cps = textCps(theme.settings.crtEffects ? 90 : 270, gameSettings.settings.textSpeed);
    if (instant || this.total === 0 || !Number.isFinite(cps)) {
      this.skip();
      return;
    }
    let carry = 0;
    this.timer = this.scene.time.addEvent({
      delay: 16,
      loop: true,
      callback: () => {
        carry += (cps * 16) / 1000;
        const step = Math.floor(carry);
        carry -= step;
        this.typed = Math.min(this.total, this.typed + step);
        this.followTyping();
        this.render();
        if (!this.typing) this.finish();
      },
    });
    this.render();
  }

  /** Допечатать всё сразу. */
  skip(): void {
    this.typed = this.total;
    this.render();
    this.finish();
  }

  private finish(): void {
    if (this.done) return;
    this.done = true;
    this.timer?.remove();
    this.timer = undefined;
    this.render();
    this.onTypedAll();
  }

  /** Строка, в которой сейчас печать. */
  private typingLine(): number {
    let i = 0;
    while (i + 1 < this.starts.length && (this.starts[i + 1] ?? Infinity) <= this.typed) i++;
    return i;
  }

  private followTyping(): void {
    if (this.userScrolled) return;
    const line = this.typingLine();
    if (line >= this.offset + this.visible) this.offset = line - this.visible + 1;
  }

  private maxOffset(): number {
    return Math.max(0, this.lines.length - this.visible);
  }

  private scrollTo(v: number, byUser: boolean): void {
    this.offset = Phaser.Math.Clamp(v, 0, this.maxOffset());
    if (byUser) this.userScrolled = true;
    this.render();
  }

  /** Показать конец текста. */
  toEnd(): void {
    this.scrollTo(this.maxOffset(), false);
  }

  private render(): void {
    const p = theme.phosphor;
    for (let i = 0; i < this.visible; i++) {
      const t = this.texts[i];
      if (!t) continue;
      const li = this.offset + i;
      const line = this.lines[li];
      const start = this.starts[li] ?? 0;
      if (!line || start > this.typed) {
        t.setText('');
        continue;
      }
      const shown = Math.min(line.text.length, this.typed - start);
      const color = line.tone === 'dim' ? p.dim : line.tone === 'bright' ? p.bright : p.main;
      t.setText(line.text.slice(0, shown)).setColor(color.css);
      glowShadow(t, line.tone === 'dim' ? p.dark.css : p.main.css);
    }
    const scrollable = this.lines.length > this.visible;
    this.bar.setVisible(scrollable);
    if (scrollable) {
      const bh = Math.max(12, (this.h * this.visible) / this.lines.length);
      const by = this.y + ((this.h - bh) * this.offset) / this.maxOffset();
      this.bar.setPosition(this.x + this.w - 3, by).setSize(3, bh).setFillStyle(p.dim.num);
    }
    const hiddenBelow = this.offset < this.maxOffset() && this.typed >= (this.starts[this.offset + this.visible] ?? Infinity);
    this.more.setVisible(hiddenBelow && !this.typing).setColor(p.dim.css);
  }

  destroy(): void {
    this.timer?.remove();
    this.offs.forEach((off) => off());
    for (const t of this.texts) t.destroy();
    this.bar.destroy();
    this.more.destroy();
    this.zone.destroy();
  }
}
