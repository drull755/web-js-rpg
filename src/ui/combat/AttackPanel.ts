import Phaser from 'phaser';
import { t } from '../../core/i18n';
import type { CombatTargetInfo } from '../combatEvents';
import { clip, fmt } from '../format';
import { glowShadow } from '../crt';
import type { Rect } from '../metal';
import { TermButton } from '../termkit';
import { charsFit } from '../textwrap';
import { hpLine, isLowHp, segmentStates } from '../segments';
import { FONT_SIZE, METAL, theme } from '../theme';
import { makeTermText } from '../widgets';
import { ATTACK_PANEL_W } from './layout';
import { chanceText, coverLine, damageLine } from './state';

export { ATTACK_PANEL_W };
const DEPTH = 20;
const PAD = 10;
const BTN_H = 44;
const HP_ROW_H = 18;
const HP_SEGMENTS = 10;

export interface AttackPanelOptions {
  /** Оружие ближнего боя или кулаки: «УДАР» вместо «ОГОНЬ». */
  melee: boolean;
  /** У активного оружия есть очередь. */
  burst: boolean;
  /** Ход игрока: кнопки активны. */
  enabled: boolean;
  /** Цель можно оглушить (nonLethal, ближний бой): кнопка «ОГЛУШИТЬ». */
  stun?: boolean;
}

export interface AttackPanelHandlers {
  fire(): void;
  aim(): void;
  burst(): void;
  /** «Оглушить» (nonLethal). */
  stun?(): void;
  close(): void;
}

/** Высота панели: с причиной «нельзя» на строку больше. */
export function attackPanelHeight(withReason: boolean): number {
  return 6 + 32 + HP_ROW_H + 52 + 18 + (withReason ? 18 : 0) + 4 + BTN_H + PAD;
}

/**
 * Панель атаки (spec 6.7) в терминальном стиле: имя цели, крупный шанс попадания, урон, стоимость в ОД,
 * дистанция, укрытие и причина, если атаковать нельзя. Кнопки «ОГОНЬ»/«УДАР», «ПРИЦЕЛ», «ОЧЕРЕДЬ», «×».
 * Перестраивается целиком при каждом показе — это редкое событие.
 */
export class AttackPanel {
  private objects: Phaser.GameObjects.GameObject[] = [];
  private buttons: TermButton[] = [];
  private rect: Rect = { x: 0, y: 0, w: ATTACK_PANEL_W, h: 1 };

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly on: AttackPanelHandlers,
  ) {}

  get visible(): boolean {
    return this.objects.length > 0;
  }

  get bounds(): Rect {
    return this.rect;
  }

  /** Показать для цели. `x`, `y` — левый верхний угол; высоту панель считает сама. */
  show(info: CombatTargetInfo, x: number, y: number, opts: AttackPanelOptions): void {
    this.hide();
    const s = this.scene;
    const p = theme.phosphor;
    const pv = info.preview;
    const reason = !pv.allowed && pv.reason ? pv.reason : '';
    const w = ATTACK_PANEL_W;
    const h = attackPanelHeight(!!reason);
    this.rect = { x, y, w, h };
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      (o as unknown as Phaser.GameObjects.Components.Depth).setDepth?.(DEPTH);
      this.objects.push(o);
      return o;
    };

    // корпус: тёмный металл и экран люминофора; зона ловит тапы, чтобы они не уходили карте
    const g = add(s.add.graphics());
    g.fillStyle(METAL.dark.num, 0.96).fillRoundedRect(x - 4, y - 4, w + 8, h + 8, 6);
    g.lineStyle(1, METAL.highlight.num, 0.7).strokeRoundedRect(x - 4, y - 4, w + 8, h + 8, 6);
    g.fillStyle(p.screen.num, 0.97).fillRoundedRect(x, y, w, h, 3);
    g.lineStyle(1, p.dim.num, 1).strokeRect(x + 3.5, y + 3.5, w - 7, h - 7);
    add(s.add.zone(x - 4, y - 4, w + 8, h + 8).setOrigin(0).setInteractive());

    // шапка: имя цели и «×»
    const closeW = 40;
    let cy = y + 6;
    const name = makeTermText(s, x + PAD, cy + 16, clip(info.name.toUpperCase(), charsFit(w - PAD * 2 - closeW - 6, FONT_SIZE.body)), {
      fontSize: `${FONT_SIZE.body}px`,
      fontStyle: 'bold',
      color: p.bright.css,
    }).setOrigin(0, 0.5);
    add(glowShadow(name, p.main.css));
    const close = new TermButton(s, x + w - closeW - 6, cy + 1, closeW, 30, '×', () => this.on.close(), FONT_SIZE.large);
    add(close);
    g.lineStyle(1, p.dark.num, 1).lineBetween(x + PAD, cy + 32, x + w - PAD, cy + 32);
    cy += 32 + 2;

    // ОЗ цели: подпись и значение слева, сегментная полоса справа; ≤ 30 % — предупреждающий цвет
    const low = isLowHp(info.hp, info.maxHp);
    const hpText = makeTermText(s, x + PAD, cy + 8, hpLine(t('hud.hp'), info.hp, info.maxHp), {
      fontSize: `${FONT_SIZE.small}px`,
      fontStyle: 'bold',
      color: low ? METAL.warning.css : p.main.css,
    }).setOrigin(0, 0.5);
    add(hpText);
    const hpBx = x + 112;
    const hpBw = x + w - PAD - hpBx;
    const segGap = 2;
    const sw = (hpBw - segGap * (HP_SEGMENTS - 1)) / HP_SEGMENTS;
    segmentStates(info.hp, info.maxHp, HP_SEGMENTS).forEach((st, k) => {
      const color = st === 'on' ? (low ? METAL.warning.num : p.main.num) : st === 'half' ? p.dim.num : p.dark.num;
      g.fillStyle(color, 1).fillRect(hpBx + k * (sw + segGap), cy + 2, sw, 12);
    });
    cy += HP_ROW_H;

    // крупный шанс слева, цифры справа
    add(makeTermText(s, x + PAD, cy, t('combat.chance'), { fontSize: `${FONT_SIZE.small}px`, color: p.dim.css }));
    const chance = makeTermText(s, x + PAD, cy + 16, chanceText(pv.hitChance), {
      fontSize: `${FONT_SIZE.title}px`,
      fontStyle: 'bold',
      color: pv.allowed ? p.bright.css : p.dim.css,
    });
    add(glowShadow(chance, p.main.css));
    const colX = x + 112;
    const lines = [damageLine(pv.expectedDamage), fmt(t('combat.apCost'), { ap: pv.apCost }), fmt(t('combat.distance'), { d: pv.distance })];
    lines.forEach((line, i) => add(glowShadow(makeTermText(s, colX, cy + i * 17, line, { fontSize: `${FONT_SIZE.small}px` }), p.main.css)));
    cy += 52;

    const cover = makeTermText(s, x + PAD, cy, coverLine(pv.cover), {
      fontSize: `${FONT_SIZE.small}px`,
      color: pv.cover > 0 ? p.main.css : p.dim.css,
    });
    add(glowShadow(cover, p.dim.css));
    cy += 18;
    if (reason) {
      add(makeTermText(s, x + PAD, cy, clip(`! ${reason.toUpperCase()}`, charsFit(w - PAD * 2, FONT_SIZE.small)), {
        fontSize: `${FONT_SIZE.small}px`,
        fontStyle: 'bold',
        color: METAL.warning.css,
      }));
      cy += 18;
    }

    // кнопки
    const by = y + h - PAD - BTN_H;
    const gap = 6;
    const defs: { label: string; fn: () => void; ok: boolean }[] = [
      { label: `${t(opts.melee ? 'combat.strike' : 'combat.fire')} ${pv.apCost}`, fn: () => this.on.fire(), ok: pv.allowed },
      { label: t('combat.aim'), fn: () => this.on.aim(), ok: pv.allowed },
    ];
    if (opts.burst) defs.push({ label: t('combat.burst'), fn: () => this.on.burst(), ok: pv.allowed });
    if (opts.stun) defs.push({ label: t('combat.stun'), fn: () => this.on.stun?.(), ok: pv.allowed });
    const inner = w - PAD * 2;
    const bw = Math.floor((inner - gap * (defs.length - 1)) / defs.length);
    this.buttons = defs.map((d, i) => {
      const b = new TermButton(s, x + PAD + i * (bw + gap), by, bw, BTN_H, d.label, d.fn, FONT_SIZE.body);
      b.setEnabled(opts.enabled && d.ok);
      if (i === 0) b.setSelected(opts.enabled && d.ok);
      add(b);
      return b;
    });
    close.setEnabled(true);
    this.enabledFlags = defs.map((d) => d.ok);
  }

  private enabledFlags: boolean[] = [];

  /** Чужой ход — кнопки атаки гаснут, «×» остаётся. */
  setEnabled(enabled: boolean): void {
    this.buttons.forEach((b, i) => {
      const ok = enabled && (this.enabledFlags[i] ?? false);
      b.setEnabled(ok);
      if (i === 0) b.setSelected(ok);
    });
  }

  hide(): void {
    this.objects.forEach((o) => o.destroy());
    this.objects = [];
    this.buttons = [];
  }
}
