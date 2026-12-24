import Phaser from 'phaser';
import { onTap } from '../ui/tap';
import { nextLocale, setLocale, t, type StringKey } from '../core/i18n';
import { combatUi } from '../ui/combat/state';
import { wornGear } from '../model/condition';
import { advanceTime, clearGame, getGame, hasGame } from '../model/game';
import { hoursToHeal, restBlocked, SLEEP_HOURS, sleepHeal } from '../rules/rest';
import { log } from '../ui/events';
import { getPlayer, hasPlayer, notifyPlayerChanged, playerEvents } from '../model/session';
import { pushBackHandler } from '../platform/back';
import { cssSize, fitCamera, getSafeArea } from '../platform/display';
import { CrtOverlay, glowShadow } from '../ui/crt';
import { uiEvents, type PdaTab } from '../ui/events';
import { makeMetalTexture, type Rect } from '../ui/metal';
import { MetalButton } from '../ui/MetalButton';
import { buildInvTab, invOpened } from '../ui/pda/invTab';
import { buildJournalTab, journalOpened } from '../ui/pda/journal';
import { buildMapTab } from '../ui/pda/map';
import { buildStatTab } from '../ui/pda/statTab';
import { enterLoadedGame } from '../ui/save/enterGame';
import { SaveMenu } from '../ui/save/saveMenu';
import type { TabCtx } from '../ui/pda/tab';
import { TermMenu, Typewriter, type TermMenuItem } from '../ui/terminal';
import { charsFit, wrapText } from '../ui/textwrap';
import { settingsMenuItems, settingsPage } from '../ui/settingsMenu';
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
  /** Красная точка на вкладке «ИНВ»: надетое изношено. */
  private invAlert?: Phaser.GameObjects.Arc;
  private menu?: TermMenu;
  private typer?: Typewriter;
  private crt?: CrtOverlay;
  private screenRect: Rect = { x: 0, y: 0, w: 1, h: 1 };
  private contentRect: Rect = { x: 0, y: 0, w: 1, h: 1 };
  private confirmToMenu = false;
  /** СИСТ → НАСТРОЙКИ (люминофор, ЭЛТ). */
  private sysSettings = false;
  private sysSleep = false;
  /** СИСТ → сохранить / загрузить / экспорт / импорт. */
  private readonly saveMenu = new SaveMenu(
    {
      refresh: () => {
        if (this.sys.isActive() && this.tab === 'sys') this.showTab('sys', true);
      },
      enterGame: (g) => {
        this.paused = []; // карту и HUD перезапускаем, а не возобновляем
        enterLoadedGame(this, g);
      },
    },
    { confirmLoad: true, maxChars: () => charsFit(this.contentRect.w, FONT_SIZE.body) },
  );

  constructor() {
    super('Pda');
  }

  init(data: { tab?: PdaTab }): void {
    this.tab = data.tab ?? 'stat';
    this.confirmToMenu = false;
    this.sysSettings = false;
    this.sysSleep = false;
    this.saveMenu.reset();
    if (this.tab === 'inv') invOpened();
    if (this.tab === 'journal') journalOpened();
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

    const removeBack = pushBackHandler(() => {
      if (this.tab === 'sys' && this.saveMenu.active) this.saveMenu.back();
      else if (this.confirmToMenu || this.sysSettings || this.sysSleep) {
        this.confirmToMenu = this.sysSettings = this.sysSleep = false;
        this.showTab('sys', true);
      } else this.close();
    });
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

  /**
   * Сменить язык посреди игры: игровые сцены пересоздаются из текущего состояния (как после загрузки),
   * изменения локации записываются при её остановке. Сохранения не трогаются. В бою недоступно.
   */
  private switchLanguage(): void {
    setLocale(nextLocale());
    if (!hasGame()) return this.rebuild();
    this.paused = []; // сцены под нами останавливает enterLoadedGame
    enterLoadedGame(this, getGame());
  }

  private toMainMenu(): void {
    this.paused = []; // сцены под нами останавливаем, а не возобновляем
    this.scene.stop('UI');
    this.scene.stop('LocalMap');
    clearGame();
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
      onTap(zone, () => this.showTab(tab.id));
      this.tabObjects.push({ bg, text, id: tab.id });
      if (tab.id === 'inv') this.invAlert = this.add.circle(tx + tabW - 14, sr.y + 17, 5, METAL.warning.num);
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
    if (tab !== 'sys' || this.tab !== 'sys') {
      this.confirmToMenu = this.sysSettings = this.sysSleep = false;
      this.saveMenu.reset();
    }
    if (tab === 'inv' && this.tab !== 'inv') invOpened();
    if (tab === 'journal' && this.tab !== 'journal') journalOpened();
    this.tab = tab;
    this.clearContent();
    this.invAlert?.setVisible(hasPlayer() && wornGear(getPlayer().inventory).length > 0);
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

    switch (tab) {
      case 'stat':
        buildStatTab(this.tabCtx());
        break;
      case 'inv':
        buildInvTab(this.tabCtx());
        break;
      case 'journal':
        buildJournalTab(this.tabCtx());
        break;
      case 'map':
        if (buildMapTab(this.tabCtx())) break;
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
      if (this.sys.isActive() && (this.tab === 'stat' || this.tab === 'inv' || this.tab === 'journal')) this.showTab(this.tab, true);
    });
  }

  private buildSys(r: Rect, texts: Phaser.GameObjects.Text[]): void {
    const p = theme.phosphor;
    let items: TermMenuItem[];
    let font: number = FONT_SIZE.large;
    let top = r.y;
    if (this.saveMenu.active) {
      const chars = charsFit(r.w, FONT_SIZE.body);
      const lines = wrapText(this.saveMenu.title(), chars);
      const q = makeTermText(this, r.x, r.y, lines.join('\n'), { color: p.bright.css, lineSpacing: 2 }).setOrigin(0, 0);
      glowShadow(q, p.main.css);
      this.content.push(q);
      texts.push(q);
      items = this.saveMenu.items();
      if (this.saveMenu.small) font = FONT_SIZE.body;
      top = r.y + lines.length * 18 + 6;
    } else if (this.sysSettings) {
      items = settingsMenuItems({
        refresh: () => this.showTab('sys', true),
        back: () => {
          this.sysSettings = false;
          this.showTab('sys', true);
        },
        switchLanguage: combatUi.active ? undefined : () => this.switchLanguage(),
      });
    } else if (this.sysSleep) {
      const { text, items: sleepItems } = this.sleepScreen();
      const chars = charsFit(r.w, FONT_SIZE.body);
      items = sleepItems;
      if (text) {
        const lines = wrapText(text, chars);
        const q = makeTermText(this, r.x, r.y, lines.join('\n'), { color: p.bright.css, lineSpacing: 2 }).setOrigin(0, 0);
        glowShadow(q, p.main.css);
        this.content.push(q);
        texts.push(q);
        top = r.y + lines.length * 18 + 10;
      }
    } else if (this.confirmToMenu) {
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
      // «Вернуться в игру» — крестик, «Назад» и Esc: на телефоне в экран влезает пять строк
      items = [
        {
          label: t('pda.sys.sleep'),
          action: () => {
            this.sysSleep = true;
            this.showTab('sys', true);
          },
        },
        { label: t('save.save'), action: () => this.saveMenu.open('save') },
        { label: t('save.load'), action: () => this.saveMenu.open('load') },
        { label: t('save.files'), action: () => this.saveMenu.open('files') },
        {
          label: t('term.settings'),
          action: () => {
            this.sysSettings = true;
            settingsPage.index = 0;
            this.showTab('sys', true);
          },
        },
        {
          label: t('pda.sys.toMenu'),
          action: () => {
            this.confirmToMenu = true;
            this.showTab('sys', true);
          },
        },
      ];
    }
    this.menu = new TermMenu(this, items, font);
    if (this.confirmToMenu) top = r.y + 50;
    // шесть строк системного меню должны влезать в 375 px по высоте: строка не ниже 40 px
    const rowH = Phaser.Math.Clamp(Math.floor((r.h - (top - r.y)) / items.length), Math.min(MIN_TOUCH, 40), 56);
    this.menu.layout(r.x - 6, top + rowH / 2, (font === FONT_SIZE.large ? Math.min(r.w, 520) : r.w) + 6, rowH, 40);
    texts.push(...this.menu.texts);
  }

  /** Экран сна: сколько ОЗ не хватает, варианты «до восстановления» и на выбранное число часов. */
  private sleepScreen(): { text: string; items: TermMenuItem[] } {
    const back: TermMenuItem = {
      label: t('term.back'),
      action: () => {
        this.sysSleep = false;
        this.showTab('sys', true);
      },
    };
    if (!hasGame() || !hasPlayer()) return { text: t('pda.sleep.enemies'), items: [back] };
    const blocked = combatUi.active ? 'pda.sleep.enemies' : restBlocked();
    if (blocked) return { text: t(blocked), items: [back] };
    const c = getPlayer().character;
    const full = hoursToHeal(c);
    const items: TermMenuItem[] = [];
    if (full > 0) items.push({ label: t('pda.sleep.untilHealed', { h: full }), action: () => this.sleep(full) });
    for (const h of SLEEP_HOURS) items.push({ label: t(`pda.sleep.for.${h}`), action: () => this.sleep(h) });
    items.push(back);
    // Раненому шесть строк: на телефоне над ними нет места для пояснения, часы видны в первой строке.
    return { text: full > 0 ? '' : t('pda.sleep.healthy'), items };
  }

  private sleep(hours: number): void {
    const c = getPlayer().character;
    const healed = sleepHeal(c, hours);
    advanceTime(hours * 60);
    notifyPlayerChanged();
    log(t('pda.sleep.log', { h: hours, hp: healed }));
    this.close();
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
