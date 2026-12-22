/** Плашка о квесте сверху экрана. Тапы не ловит, чтобы не мешать карте. */
import type Phaser from 'phaser';
import { cssSize, getSafeArea } from '../platform/display';
import { nextNotice, type QuestNotice } from './questNotice';
import { charsFit, wrapText } from './textwrap';
import { FONT_SIZE, METAL, theme } from './theme';
import { makeTermText } from './widgets';

const DEPTH = 40;
const PAD_X = 16;
const PAD_Y = 10;
/** Сколько держится: итог читают, строку о новой цели — просматривают. */
const HOLD_MS = { started: 2500, updated: 2500, completed: 4500, failed: 4500 } as const;

export class QuestBanner {
  private box?: Phaser.GameObjects.Container;

  constructor(private readonly scene: Phaser.Scene) {}

  get visible(): boolean {
    return !!this.box;
  }

  /** Каждый кадр: `free` — экран не занят окном, разговором или боем. */
  update(free: boolean): void {
    if (this.box || !free) return;
    const n = nextNotice();
    if (n) this.show(n);
  }

  private show(n: QuestNotice): void {
    const p = theme.phosphor;
    const safe = getSafeArea();
    const W = cssSize(this.scene).width;
    const chars = charsFit(Math.min(W - safe.left - safe.right - 32, 560) - PAD_X * 2, FONT_SIZE.body);
    const accent = n.kind === 'failed' ? METAL.warning : p.main;
    const rows: { text: string; color: string; bold?: boolean }[] = [];
    for (const text of wrapText(n.head, chars)) rows.push({ text, color: n.kind === 'failed' ? METAL.paint.css : p.bright.css, bold: true });
    if (n.outcome) for (const text of wrapText(n.outcome, chars)) rows.push({ text, color: p.main.css });
    if (n.rewards.length) for (const text of wrapText(n.rewards.join(' · '), chars)) rows.push({ text, color: p.main.css });

    const line = FONT_SIZE.body + 4;
    const texts = rows.map((r, i) =>
      makeTermText(this.scene, 0, PAD_Y + i * line, r.text, { fontSize: `${FONT_SIZE.body}px`, ...(r.bold ? { fontStyle: 'bold' } : {}) })
        .setColor(r.color)
        .setOrigin(0.5, 0),
    );
    const w = Math.max(...texts.map((x) => x.width)) + PAD_X * 2;
    const h = rows.length * line + PAD_Y * 2;
    const g = this.scene.add.graphics();
    g.fillStyle(METAL.dark.num, 0.95).fillRoundedRect(-w / 2 - 4, -4, w + 8, h + 8, 6);
    g.fillStyle(p.screen.num, 1).fillRect(-w / 2, 0, w, h);
    g.lineStyle(n.kind === 'failed' ? 2 : 1, accent.num, 1).strokeRect(-w / 2 + 3.5, 3.5, w - 7, h - 7);

    const y = safe.top + 12;
    const box = this.scene.add
      .container(safe.left + (W - safe.left - safe.right) / 2, y - 12, [g, ...texts])
      .setDepth(DEPTH)
      .setAlpha(0);
    this.box = box;
    this.scene.tweens.chain({
      targets: box,
      tweens: [
        { alpha: 1, y, duration: 180 },
        { alpha: 1, duration: HOLD_MS[n.kind] },
        { alpha: 0, duration: 350 },
      ],
      onComplete: () => {
        box.destroy();
        if (this.box === box) this.box = undefined;
      },
    });
  }
}
