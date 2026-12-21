import Phaser from 'phaser';
import { t, type StringKey } from '../core/i18n';
import { playerEvents } from '../model/session';
import { pushBackHandler } from '../platform/back';
import { cssSize, fitCamera, getSafeArea } from '../platform/display';
import { CrtOverlay, glowShadow } from '../ui/crt';
import { recentLog, uiEvents, type PdaTab } from '../ui/events';
import { makeMetalTexture, type Rect } from '../ui/metal';
import { MetalButton } from '../ui/MetalButton';
import { buildInvTab } from '../ui/pda/invTab';
import { buildStatTab } from '../ui/pda/statTab';
import type { TabCtx } from '../ui/pda/tab';
import { TermMenu, Typewriter, type TermMenuItem } from '../ui/terminal';
import { charsFit, wrapText } from '../ui/textwrap';
import { FONT_SIZE, METAL, MIN_TOUCH, theme } from '../ui/theme';
import { makeText, makeTermText } from '../ui/widgets';

const CASE_TEXTURE = 'ui-pda-case';
const TABS: { id: PdaTab; key: StringKey; hotkey: string }[] = [
  { id: 'stat', key: 'pda.tab.stat', hotkey: 'C' },
  { id: 'inv', key: 'pda.tab.inv', hotkey: 'I' },
  { id: 'journal', key: 'pda.tab.journal', hotkey: 'J' },
  { id: 'map', key: 'pda.tab.map', hotkey: 'M' },
  { id: 'sys', key: 'pda.tab.sys', hotkey: 'ESC' },
];
/** Сцены под КПК, которые ставим на паузу, пока он открыт. */
const UNDERLAY = ['LocalMap', 'UI'] as const;

/**
 * Наручный КПК (spec 10.3): модальный оверлей поверх карты. Металлический корпус, люминофорный экран
 * с вкладками сверху, эффекты ЭЛТ. Закрывается крестиком, «Назад» Android и Esc на вкладке «СИСТ».
 * Пока открыт, карта и HUD на паузе.
 */
export class PdaScene extends Phaser.Scene {
  private tab: PdaTab = 'stat';
  private paused: string[] = [];
  private content: { destroy(): void }[] = [];
  private tabObjects: { bg: Phaser.GameObjects.Rectangle; text: Phaser.GameObjects.Text; id: PdaTab }[] = [];
  private menu?: TermMenu;
  private typer?: Typewriter;
  private crt?: CrtOverlay;
  private screenRect: Rect = { x: 0, y: 0, w: 1, h: 1 };
  private contentRect: Rect = { x: 0, y: 0, w: 1, h: 1 };
  private confirmToMenu = false;

  constructor() {
    super('Pda');
  }

  init(data: { tab?: PdaTab }): void {
    this.tab = data.tab ?? 'stat';
    this.confirmToMenu = false;
  }

  create(): void {
    this.paused = [];
    for (const key of UNDERLAY) {
      if (this.scene.isActive(key)) {
        this.scene.pause(key);
        this.paused.push(key);
      }
    }
    uiEvents.emit('pdaVisible', true);

    const removeBack = pushBackHandler(() => (this.confirmToMenu ? this.showTab('sys') : this.close()));
    const offTheme = theme.events.on('changed', () => this.rebuild());
    // данные игрока поменялись (надели, использовали, вложили очко) — перерисовать вкладку без печати
    const offPlayer = playerEvents.on('changed', () => {
      if (this.tab === 'stat' || this.tab === 'inv') this.scheduleRedraw();
    });
    this.events.on('tab', this.showTab, this);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.rebuild, this);
    this.bindKeys();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      removeBack();
      offTheme();
      offPlayer();
      this.events.off('tab', this.showTab, this);
      this.scale.off(Phaser.Scale.Events.RESIZE, this.rebuild, this);
      this.clearContent();
      this.crt?.destroy();
      this.crt = undefined;
      for (const key of this.paused) if (this.scene.isPaused(key)) this.scene.resume(key);
      this.paused = [];
      uiEvents.emit('pdaVisible', false);
    });

    this.rebuild();
  }

  private bindKeys(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    for (const tab of TABS) {
      kb.on(`keydown-${tab.hotkey}`, () => (this.tab === tab.id ? this.close() : this.showTab(tab.id)));
    }
  }

  /** Закрыть КПК и вернуть управление карте. */
  close(): void {
    this.scene.stop();
  }

  private toMainMenu(): void {
    this.paused = []; // сцены под нами останавливаем, а не возобновляем
    this.scene.stop('UI');
    this.scene.stop('LocalMap');
    this.scene.start('MainMenu');
  }

  /** Полная перерисовка: при открытии, повороте экрана и смене темы. */
  private rebuild(): void {
    this.clearContent();
    this.crt?.destroy();
    this.children.removeAll(true);
    this.tabObjects = [];
    fitCamera(this);

    const { width: W, height: H } = cssSize(this);
    const safe = getSafeArea();
    const p = theme.phosphor;

    // затемнение карты; ловит тапы мимо КПК, чтобы они не уходили вниз
    this.add.rectangle(0, 0, W, H, 0x000000, 0.62).setOrigin(0).setInteractive();

    const margin = 8;
    const box: Rect = {
      x: safe.left + margin,
      y: safe.top + margin,
      w: Math.min(W - safe.left - safe.right - margin * 2, 1100),
      h: Math.min(H - safe.top - safe.bottom - margin * 2, 640),
    };
    box.x = safe.left + (W - safe.left - safe.right - box.w) / 2;
    box.y = safe.top + (H - safe.top - safe.bottom - box.h) / 2;

    const bezel = 14;
    const side = 76; // правая боковина корпуса под кнопку закрытия и лампы
    const screen: Rect = { x: bezel, y: bezel, w: box.w - bezel - side, h: box.h - bezel * 2 };
    makeMetalTexture(this, CASE_TEXTURE, box.w, box.h, {
      seed: 451,
      radius: 14,
      rivets: true,
      rust: 0.45,
      seams: [box.w - side + 6],
      wells: [screen],
    });
    this.add.image(box.x, box.y, CASE_TEXTURE).setOrigin(0).setDisplaySize(box.w, box.h);

    this.screenRect = { x: box.x + screen.x, y: box.y + screen.y, w: screen.w, h: screen.h };
    const sr = this.screenRect;
    this.add.rectangle(sr.x, sr.y, sr.w, sr.h, p.screen.num).setOrigin(0);

    // боковина: крестик, индикатор питания, маркировка
    const sideX = box.x + box.w - side / 2 + 3;
    const closeBtn = new MetalButton(this, '×', () => this.close(), 54, 54, FONT_SIZE.title);
    closeBtn.setPosition(sideX, box.y + bezel + 27);
    const lampY = box.y + bezel + 54 + 22;
    this.add.circle(sideX, lampY, 5, METAL.darkest.num);
    const lamp = this.add.circle(sideX, lampY, 3.5, p.main.num);
    this.tweens.add({ targets: lamp, alpha: 0.35, duration: 900, yoyo: true, repeat: -1 });
    makeText(this, sideX, box.y + box.h - 16, t('pda.model'), {
      fontSize: `${FONT_SIZE.small}px`,
      color: METAL.paint.css,
    })
      .setOrigin(0, 0.5)
      .setRotation(-Math.PI / 2)
      .setAlpha(0.75);

    // вкладки сверху экрана
    const tabH = MIN_TOUCH;
    const tabW = (sr.w - 12) / TABS.length;
    TABS.forEach((tab, i) => {
      const tx = sr.x + 6 + i * tabW;
      const bg = this.add
        .rectangle(tx + 2, sr.y + 6, tabW - 4, tabH - 8, p.main.num)
        .setOrigin(0)
        .setStrokeStyle(1, p.dim.num);
      const text = makeTermText(this, tx + tabW / 2, sr.y + 6 + (tabH - 8) / 2, t(tab.key), {
        fontSize: `${FONT_SIZE.body}px`,
        fontStyle: 'bold',
      }).setOrigin(0.5);
      const zone = this.add.zone(tx, sr.y, tabW, tabH).setOrigin(0).setInteractive({ useHandCursor: true });
      zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => this.showTab(tab.id));
      this.tabObjects.push({ bg, text, id: tab.id });
    });
    this.add.rectangle(sr.x + 6, sr.y + tabH, sr.w - 12, 1, p.dim.num).setOrigin(0);

    this.contentRect = { x: sr.x + 16, y: sr.y + tabH + 10, w: sr.w - 32, h: sr.h - tabH - 20 };
    this.crt = new CrtOverlay(this);
    this.crt.layout(sr);
    this.showTab(this.tab, true);
  }

  private clearContent(): void {
    this.typer?.destroy();
    this.menu?.destroy();
    this.typer = undefined;
    this.menu = undefined;
    for (const o of this.content) o.destroy();
    this.content = [];
  }

  private showTab(tab: PdaTab, instant = false): void {
    if (tab !== 'sys' || this.tab !== 'sys') this.confirmToMenu = false;
    this.tab = tab;
    this.clearContent();
    const p = theme.phosphor;
    for (const o of this.tabObjects) {
      const active = o.id === tab;
      o.bg.setFillStyle(active ? p.main.num : p.screen.num);
      o.text.setColor(active ? p.screen.css : p.main.css);
      if (active) o.text.setShadow(0, 0, 'transparent', 0);
      else glowShadow(o.text, p.main.css);
    }

    const r = this.contentRect;
    const texts: Phaser.GameObjects.Text[] = [];
    const add = (txt: Phaser.GameObjects.Text) => {
      glowShadow(txt, p.main.css);
      this.content.push(txt);
      texts.push(txt);
      return txt;
    };
    const line = (y: number, s: string, color = p.main.css) =>
      add(makeTermText(this, r.x, y, s, { color, lineSpacing: 2 }).setOrigin(0, 0));
    const chars = charsFit(r.w, FONT_SIZE.body);

    switch (tab) {
      case 'stat':
        buildStatTab(this.tabCtx());
        break;
      case 'inv':
        buildInvTab(this.tabCtx());
        break;
      case 'journal': {
        line(r.y, t('pda.journal.empty'));
        line(r.y + 30, t('pda.journal.log'), p.bright.css);
        const maxLines = Math.max(1, Math.floor((r.h - 54) / 18));
        const entries = recentLog(maxLines).flatMap((s) => wrapText(`· ${s}`, chars)).slice(-maxLines);
        line(r.y + 52, entries.join('\n'));
        break;
      }
      case 'map':
        this.drawMapStub(r);
        line(r.y, t('pda.map.noSignal'));
        line(r.y + r.h - 20, t('pda.map.stub'), p.dim.css);
        break;
      case 'sys':
        this.buildSys(r, texts);
        break;
    }

    if (instant || texts.length === 0) {
      this.menu?.setInputEnabled(true);
      return;
    }
    this.menu?.setInputEnabled(false);
    this.typer = new Typewriter(this, 600, () => this.menu?.setInputEnabled(true));
    texts.forEach((txt) => this.typer?.add(txt));
    this.typer.start();
  }

  /** Контекст для вкладок из src/ui/pda: всё созданное ими удаляется при смене вкладки. */
  private tabCtx(): TabCtx {
    return {
      scene: this,
      r: this.contentRect,
      own: (o) => {
        this.content.push(o);
        return o;
      },
      redraw: () => this.scheduleRedraw(),
    };
  }

  private redrawQueued = false;

  /**
   * Перерисовка вкладки после обработчика ввода: кнопка, по которой тапнули, сама будет уничтожена,
   * поэтому не трогаем объекты посреди рассылки событий Phaser. Несколько изменений — одна перерисовка.
   */
  private scheduleRedraw(): void {
    if (this.redrawQueued) return;
    this.redrawQueued = true;
    queueMicrotask(() => {
      this.redrawQueued = false;
      if (this.sys.isActive() && (this.tab === 'stat' || this.tab === 'inv')) this.showTab(this.tab, true);
    });
  }

  private buildSys(r: Rect, texts: Phaser.GameObjects.Text[]): void {
    const p = theme.phosphor;
    let items: TermMenuItem[];
    if (this.confirmToMenu) {
      const chars = charsFit(r.w, FONT_SIZE.body);
      const q = makeTermText(this, r.x, r.y, wrapText(t('pda.sys.toMenuConfirm'), chars).join('\n'), {
        color: p.bright.css,
        lineSpacing: 2,
      }).setOrigin(0, 0);
      glowShadow(q, p.main.css);
      this.content.push(q);
      texts.push(q);
      items = [
        { label: t('term.no'), action: () => this.showTab('sys', true) },
        { label: t('pda.sys.confirm'), action: () => this.toMainMenu() },
      ];
    } else {
      const s = theme.settings;
      const phosphor = s.phosphor === 'green' ? t('term.phosphor.green') : t('term.phosphor.amber');
      items = [
        { label: t('pda.sys.resume'), action: () => this.close() },
        { label: `${t('term.phosphor')}: ${phosphor}`, action: () => theme.togglePhosphor() },
        { label: `${t('term.crt')}: ${s.crtEffects ? t('term.on') : t('term.off')}`, action: () => theme.toggleCrt() },
        {
          label: t('pda.sys.toMenu'),
          action: () => {
            this.confirmToMenu = true;
            this.showTab('sys', true);
          },
        },
      ];
    }
    this.menu = new TermMenu(this, items, FONT_SIZE.large);
    const top = this.confirmToMenu ? r.y + 50 : r.y;
    const rowH = Phaser.Math.Clamp(Math.floor((r.h - (top - r.y)) / items.length), MIN_TOUCH, 56);
    this.menu.layout(r.x - 6, top + rowH / 2, Math.min(r.w, 520) + 6, rowH);
    texts.push(...this.menu.texts);
  }

  /** Заглушка карты: координатная сетка и «шум» вместо сигнала. */
  private drawMapStub(r: Rect): void {
    const p = theme.phosphor;
    const g = this.add.graphics();
    this.content.push(g);
    const area: Rect = { x: r.x, y: r.y + 28, w: r.w, h: r.h - 56 };
    g.lineStyle(1, p.dark.num, 1);
    for (let x = area.x; x <= area.x + area.w; x += 32) g.lineBetween(x, area.y, x, area.y + area.h);
    for (let y = area.y; y <= area.y + area.h; y += 32) g.lineBetween(area.x, y, area.x + area.w, y);
    g.lineStyle(1, p.dim.num, 1).strokeRect(area.x, area.y, area.w, area.h);
    // метка «вы здесь» в центре
    const cx = area.x + area.w / 2;
    const cy = area.y + area.h / 2;
    g.lineStyle(2, p.main.num, 1).strokeCircle(cx, cy, 8);
    g.lineBetween(cx - 14, cy, cx - 10, cy).lineBetween(cx + 10, cy, cx + 14, cy);
    g.lineBetween(cx, cy - 14, cx, cy - 10).lineBetween(cx, cy + 10, cx, cy + 14);
  }
}
