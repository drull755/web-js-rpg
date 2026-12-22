import Phaser from 'phaser';
import { t } from '../../core/i18n';
import { pushBackHandler } from '../../platform/back';
import { cssSize, getSafeArea } from '../../platform/display';
import type { BodyPart } from '../../rules/combat/types';
import type { CombatTargetInfo } from '../combatEvents';
import { CrtOverlay, glowShadow } from '../crt';
import { clip, fmt } from '../format';
import { makeMetalTexture, type Rect } from '../metal';
import { MetalButton } from '../MetalButton';
import { TermButton } from '../termkit';
import { charsFit } from '../textwrap';
import { FONT_SIZE, MIN_TOUCH, theme } from '../theme';
import { makeTermText } from '../widgets';
import { fitSilhouette, stackColumn } from './layout';
import { silhouette, type Creature } from './silhouettes';
import { partLabel } from './state';

const DEPTH = 60;
const TEXTURE = 'ui-combat-aim-case';
const BTN_W = 140;
const BTN_GAP = 6;

/**
 * Прицельный выстрел (spec 6.7): модальный терминал с силуэтом цели из линий люминофора.
 * Части тела — кнопки с шансом, выноски тянутся к месту на силуэте. Тап → `onPart(part)`.
 * Закрывается «×» и системной «Назад» (Esc перехватывает UIScene).
 */
export class AimOverlay {
  private objects: Phaser.GameObjects.GameObject[] = [];
  private crt?: CrtOverlay;
  private removeBack?: () => void;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly onPart: (part: BodyPart) => void,
    private readonly onClose: () => void,
  ) {}

  get visible(): boolean {
    return this.objects.length > 0;
  }

  show(info: CombatTargetInfo, creature: Creature, enabled: boolean): void {
    this.destroyObjects();
    const s = this.scene;
    const p = theme.phosphor;
    const { width: W, height: H } = cssSize(s);
    const safe = getSafeArea();
    const add = <T extends Phaser.GameObjects.GameObject>(o: T, depth = DEPTH + 2): T => {
      (o as unknown as Phaser.GameObjects.Components.Depth).setDepth?.(depth);
      this.objects.push(o);
      return o;
    };

    add(s.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setInteractive(), DEPTH);

    // корпус как у КПК: металл, экран, «×» на правой боковине
    const margin = 8;
    const side = 70;
    const bezel = 10;
    const box: Rect = {
      x: safe.left + margin,
      y: safe.top + margin,
      w: Math.min(W - safe.left - safe.right - margin * 2, 900),
      h: Math.min(H - safe.top - safe.bottom - margin * 2, 520),
    };
    box.x = safe.left + (W - safe.left - safe.right - box.w) / 2;
    box.y = safe.top + (H - safe.top - safe.bottom - box.h) / 2;
    const local: Rect = { x: bezel, y: bezel, w: box.w - bezel - side, h: box.h - bezel * 2 };
    makeMetalTexture(s, TEXTURE, Math.round(box.w), Math.round(box.h), {
      seed: 1313,
      radius: 12,
      rivets: true,
      rust: 0.5,
      seams: [box.w - side + 6],
      wells: [local],
    });
    add(s.add.image(box.x, box.y, TEXTURE).setOrigin(0).setDisplaySize(box.w, box.h), DEPTH + 1);
    const screen: Rect = { x: box.x + local.x, y: box.y + local.y, w: local.w, h: local.h };
    add(s.add.rectangle(screen.x, screen.y, screen.w, screen.h, p.screen.num).setOrigin(0), DEPTH + 1);
    const close = new MetalButton(s, '×', () => this.onClose(), 52, 52, FONT_SIZE.title);
    add(close.setPosition(box.x + box.w - side / 2 + 3, box.y + bezel + 26));

    // заголовок
    const chars = charsFit(screen.w - 24, FONT_SIZE.body);
    const title = makeTermText(s, screen.x + 12, screen.y + 8, clip(fmt(t('combat.aim.title'), { name: info.name.toUpperCase() }), chars), {
      fontStyle: 'bold',
      color: p.bright.css,
    });
    add(glowShadow(title, p.main.css));
    add(glowShadow(makeTermText(s, screen.x + 12, screen.y + 26, t('combat.aim.hint'), { fontSize: `${FONT_SIZE.small}px`, color: p.dim.css }), p.dim.css));

    // силуэт по центру между колонками кнопок
    const sil = silhouette(creature);
    const top = screen.y + 48;
    const bottom = screen.y + screen.h - 8;
    const colPad = 26;
    const area: Rect = {
      x: screen.x + 10 + BTN_W + colPad,
      y: top + 4,
      w: screen.w - 20 - (BTN_W + colPad) * 2,
      h: bottom - top - 8,
    };
    const fit = fitSilhouette(sil, area);
    const tx = (x: number) => fit.x + x * fit.scale;
    const ty = (y: number) => fit.y + y * fit.scale;

    const g = add(s.add.graphics());
    // тусклая сетка прицела под силуэтом
    g.lineStyle(1, p.dark.num, 1);
    const cx = fit.x + (sil.w * fit.scale) / 2;
    const cyMid = fit.y + (sil.h * fit.scale) / 2;
    g.lineBetween(cx, area.y, cx, area.y + area.h).lineBetween(area.x, cyMid, area.x + area.w, cyMid);
    g.strokeCircle(cx, cyMid, Math.min(area.w, area.h) * 0.42);
    // сам силуэт: двойной штрих — широкий тусклый и тонкий яркий (свечение люминофора)
    for (const [width, color, alpha] of [
      [5, p.dim.num, 0.45],
      [2, p.main.num, 1],
    ] as const) {
      g.lineStyle(width, color, alpha);
      for (const line of sil.lines) g.strokePoints(line.map((pt) => ({ x: tx(pt.x), y: ty(pt.y) })));
      for (const c of sil.circles) g.strokeCircle(tx(c.x), ty(c.y), c.r * fit.scale);
      for (const e of sil.ellipses) g.strokeEllipse(tx(e.x), ty(e.y), e.rx * 2 * fit.scale, e.ry * 2 * fit.scale);
    }

    // колонки кнопок с выносками
    const pv = info.preview;
    const btnH = MIN_TOUCH;
    const leftX = area.x - colPad - BTN_W;
    const rightX = area.x + area.w + colPad;
    const columns: [BodyPart[], number, 'left' | 'right'][] = [
      [sil.columns.left, leftX, 'left'],
      [sil.columns.right, rightX, 'right'],
    ];
    for (const [parts, bx, sideName] of columns) {
      const ys = stackColumn(
        parts.map((part) => ty(sil.anchors[part].y)),
        btnH,
        BTN_GAP,
        top,
        bottom,
      );
      parts.forEach((part, i) => {
        const y = ys[i] ?? top;
        const a = sil.anchors[part];
        const ax = tx(a.x);
        const ay = ty(a.y);
        const ex = sideName === 'left' ? bx + BTN_W : bx;
        g.lineStyle(1, p.dim.num, 1).beginPath();
        g.moveTo(ex, y);
        g.lineTo(ex + (sideName === 'left' ? 10 : -10), y);
        g.lineTo(ax, ay);
        g.strokePath();
        g.fillStyle(p.bright.num, 1).fillRect(ax - 2, ay - 2, 5, 5);
        const b = new TermButton(s, bx, y - btnH / 2, BTN_W, btnH, partLabel(part, creature, pv.aimedChances[part] ?? 0), () => this.onPart(part), FONT_SIZE.body);
        b.setEnabled(enabled && pv.allowed);
        add(b);
      });
    }

    this.crt = new CrtOverlay(s, DEPTH + 5);
    this.crt.layout(screen);
    this.removeBack ??= pushBackHandler(() => this.onClose());
  }

  private destroyObjects(): void {
    this.objects.forEach((o) => o.destroy());
    this.objects = [];
    this.crt?.destroy();
    this.crt = undefined;
  }

  hide(): void {
    this.destroyObjects();
    this.removeBack?.();
    this.removeBack = undefined;
  }
}
