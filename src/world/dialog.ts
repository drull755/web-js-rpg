/**
 * Модальное окно-терминал: заголовок, текст и кнопки в ряд. Рисуется в сцене с камерой в CSS px
 * (fitCamera). Затемнение под окном ловит тапы. «Назад» Android — вариант `cancel`, если он задан.
 */
import Phaser from 'phaser';
import { pushBackHandler } from '../platform/back';
import { cssSize } from '../platform/display';
import { glowShadow } from '../ui/crt';
import { TermButton } from '../ui/termkit';
import { charsFit, wrapText } from '../ui/textwrap';
import { FONT_SIZE, MIN_TOUCH, theme } from '../ui/theme';
import { makeTermText } from '../ui/widgets';

export interface DialogOption {
  label: string;
  action: () => void;
}

export interface DialogSpec {
  title: string;
  text: string;
  options: DialogOption[];
  /** Что делать по «Назад» (обычно — вариант «Нет»); без него «Назад» игнорируется. */
  cancel?: () => void;
}

export class TermDialog {
  private readonly objs: Phaser.GameObjects.GameObject[] = [];
  private readonly removeBack: () => void;
  private closed = false;

  constructor(
    scene: Phaser.Scene,
    spec: DialogSpec,
    depth = 2000,
  ) {
    const { width: W, height: H } = cssSize(scene);
    const p = theme.phosphor;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      (o as unknown as Phaser.GameObjects.Components.Depth).setDepth?.(depth);
      this.objs.push(o);
      return o;
    };
    add(scene.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setInteractive());

    const w = Math.min(W - 32, 480);
    const pad = 16;
    const lines = wrapText(spec.text, charsFit(w - pad * 2, FONT_SIZE.body));
    const h = pad + FONT_SIZE.large + 10 + lines.length * 20 + 14 + MIN_TOUCH + pad;
    const x = (W - w) / 2;
    const y = Math.max(8, (H - h) / 2);
    add(scene.add.rectangle(x, y, w, h, p.screen.num, 1).setOrigin(0).setStrokeStyle(2, p.main.num));
    add(glowShadow(makeTermText(scene, x + pad, y + pad, spec.title, { fontSize: `${FONT_SIZE.large}px`, color: p.bright.css }), p.main.css).setOrigin(0));
    add(
      glowShadow(makeTermText(scene, x + pad, y + pad + FONT_SIZE.large + 10, lines.join('\n'), { lineSpacing: 4 }), p.main.css).setOrigin(0),
    );

    const n = spec.options.length;
    const gap = 12;
    const bw = Math.min(180, (w - pad * 2 - gap * (n - 1)) / n);
    const bx0 = x + w - pad - (bw * n + gap * (n - 1));
    spec.options.forEach((o, i) => {
      const b = new TermButton(scene, bx0 + i * (bw + gap), y + h - pad - MIN_TOUCH, bw, MIN_TOUCH, o.label, () => this.choose(o.action));
      b.setDepth(depth);
      if (i === n - 1) b.setSelected(true);
      this.objs.push(b);
    });

    this.removeBack = pushBackHandler(() => {
      if (spec.cancel) this.choose(spec.cancel);
    });
    const kb = scene.input.keyboard;
    const last = spec.options[n - 1];
    const onEnter = () => last && this.choose(last.action);
    const onEsc = () => spec.cancel && this.choose(spec.cancel);
    kb?.on('keydown-ENTER', onEnter);
    kb?.on('keydown-ESC', onEsc);
    this.offKeys = () => {
      kb?.off('keydown-ENTER', onEnter);
      kb?.off('keydown-ESC', onEsc);
    };
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
  }

  private offKeys: () => void;

  get isOpen(): boolean {
    return !this.closed;
  }

  /** Объекты уничтожаем после рассылки ввода: кнопка, по которой тапнули, ещё в обработчике. */
  private choose(action: () => void): void {
    if (this.closed) return;
    this.close();
    action();
    queueMicrotask(() => this.destroyObjects());
  }

  private close(): void {
    this.closed = true;
    this.removeBack();
    this.offKeys();
  }

  private destroyObjects(): void {
    for (const o of this.objs) o.destroy();
    this.objs.length = 0;
  }

  destroy(): void {
    if (!this.closed) this.close();
    this.destroyObjects();
  }
}
