import Phaser from 'phaser';
import { nextLocale, setLocale, t } from '../core/i18n';
import { VERSION } from '../version';
import { exitApp, pushBackHandler } from '../platform/back';
import { cssSize, fitCamera, getSafeArea, hideLoader } from '../platform/display';
import { clearGame } from '../model/game';
import { loadGame } from '../save';
import { CrtOverlay, glowShadow } from '../ui/crt';
import { makeMetalTexture, type Rect } from '../ui/metal';
import { drawWasteland } from '../ui/screen';
import { BlinkCursor, TermMenu, Typewriter, type TermMenuItem } from '../ui/terminal';
import { enterLoadedGame } from '../ui/save/enterGame';
import { cachedLatest, refreshLatest } from '../ui/save/latest';
import { SaveMenu, saveErrorText } from '../ui/save/saveMenu';
import { charsFit, wrapText } from '../ui/textwrap';
import { FONT_SIZE, MIN_TOUCH, theme } from '../ui/theme';
import { settingsMenuItems, settingsPage, settingsTitle } from '../ui/settingsMenu';
import { makeTermText } from '../ui/widgets';

type Screen = 'main' | 'settings' | 'exit' | 'load';

interface MenuData {
  screen?: Screen;
  /** Первый показ: печатаем весь экран, включая загрузочные строки. */
  intro?: boolean;
  /** Ничего не печатать (перерисовка после смены настроек или поворота). */
  instant?: boolean;
}

const BEZEL_TEXTURE = 'ui-menu-bezel';
const BEZEL = 12;
const LINE = 20;
/** Сколько ждать сохранения до показа меню. */
const SAVES_WAIT_MS = 800;

/**
 * Главное меню — ЭЛТ-терминал (spec 10.3): металлическая рамка, люминофорный экран со статичной пустошью,
 * загрузочные строки, заголовок и пункты в стиле командной строки с мигающим курсором.
 * Смена экрана (настройки, выход) перезапускает сцену с новыми данными — так проще держать вёрстку в одном месте.
 */
export class MainMenuScene extends Phaser.Scene {
  private screenId: Screen = 'main';
  /** Номер запуска сцены: поздний ответ базы не должен трогать уже другой экран. */
  private run = 0;
  private typer?: Typewriter;
  private menu?: TermMenu;
  private freeCursor?: BlinkCursor;
  private crt?: CrtOverlay;
  /** Экраны «ЗАГРУЗИТЬ» (screen 'load'); живёт между перезапусками сцены. */
  private readonly saveMenu = new SaveMenu(
    {
      refresh: () => this.go(this.saveMenu.active ? 'load' : 'main', true),
      enterGame: (g) => enterLoadedGame(this, g),
    },
    { maxChars: () => charsFit(this.colWidth(), FONT_SIZE.body) },
  );

  constructor() {
    super('MainMenu');
  }

  init(data: MenuData): void {
    // Phaser отдаёт данные прошлого запуска, если start('MainMenu') вызван без данных;
    // экран загрузки без открытого SaveMenu пуст — ни пунктов, ни выхода.
    this.screenId = data.screen === 'load' && !this.saveMenu.active ? 'main' : (data.screen ?? 'main');
  }

  create(data: MenuData): void {
    fitCamera(this);
    const intro = data.intro ?? !data.screen;
    const instant = data.instant ?? false;
    // следующий start('MainMenu') без данных — свежий главный экран, а не повтор последнего restart
    this.sys.settings.data = {};
    // «ПРОДОЛЖИТЬ» зависит от наличия сохранений — дочитываем их до первой отрисовки (обычно миллисекунды).
    // База может и молчать: тогда меню показываем без неё, а пункт включаем, когда ответит.
    const run = ++this.run;
    if (this.screenId === 'main' && cachedLatest() === undefined) {
      let shown = false;
      const alive = () => this.run === run && this.sys.isActive();
      const show = () => {
        if (shown || !alive()) return;
        shown = true;
        this.build(intro, instant);
      };
      const timer = setTimeout(show, SAVES_WAIT_MS);
      void refreshLatest().then(() => {
        clearTimeout(timer);
        if (!shown) show();
        else if (alive()) this.go('main', true);
      });
    } else {
      this.build(intro, instant);
    }

    // «Назад»: из настроек и вопроса о выходе — на главный экран, с главного — вопрос «Выйти?».
    const removeBack = pushBackHandler(() =>
      this.screenId === 'load' ? this.saveMenu.back() : this.go(this.screenId === 'main' ? 'exit' : 'main'),
    );
    const offTheme = theme.events.on('changed', () => this.go(this.screenId, true));
    const onResize = () => this.go(this.screenId, true);
    this.scale.on(Phaser.Scale.Events.RESIZE, onResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      removeBack();
      offTheme();
      this.scale.off(Phaser.Scale.Events.RESIZE, onResize);
      this.typer?.destroy();
      this.menu?.destroy();
      this.freeCursor?.destroy();
      this.crt?.destroy();
      this.typer = this.menu = this.freeCursor = this.crt = undefined;
    });
  }

  private go(screen: Screen, instant = false): void {
    this.scene.restart({ screen, intro: false, instant } satisfies MenuData);
  }

  private items(): TermMenuItem[] {
    switch (this.screenId) {
      case 'main':
        return [
          {
            label: t('term.newGame'),
            action: () => {
              clearGame();
              this.scene.start('CharacterCreation');
            },
          },
          cachedLatest()
            ? { label: t('term.continue'), action: () => this.continueLatest() }
            : { label: t('term.continue'), disabled: true, note: t('term.noData') },
          { label: t('save.load'), action: () => this.saveMenu.open('load') },
          { label: t('save.files'), action: () => this.saveMenu.open('files') },
          {
            label: t('term.settings'),
            action: () => {
              settingsPage.index = 0;
              this.go('settings');
            },
          },
          { label: t('term.exit'), action: () => this.go('exit') },
        ];
      case 'settings':
        return settingsMenuItems({
          refresh: () => this.go('settings', true),
          back: () => this.go('main'),
          switchLanguage: () => {
            setLocale(nextLocale());
            this.go('settings', true);
          },
        });
      case 'exit':
        return [
          { label: t('term.no'), action: () => this.go('main') },
          { label: t('term.yes'), action: () => exitApp() },
        ];
      case 'load':
        return this.saveMenu.items();
    }
  }

  /** «ПРОДОЛЖИТЬ»: самое свежее сохранение; ошибка — на экран загрузки. */
  private continueLatest(): void {
    const latest = cachedLatest();
    if (!latest) return;
    this.menu?.setInputEnabled(false);
    loadGame(latest.slot)
      .then((g) => enterLoadedGame(this, g))
      .catch((e: unknown) => this.saveMenu.message(saveErrorText(e)));
  }

  private colWidth(): number {
    const { width: W } = cssSize(this);
    const safe = getSafeArea();
    return Math.min(W - safe.left - safe.right - BEZEL * 2 - 40, 560);
  }

  private build(intro: boolean, instant: boolean): void {
    hideLoader();
    const { width: W, height: H } = cssSize(this);
    const safe = getSafeArea();
    const p = theme.phosphor;
    const screen: Rect = {
      x: safe.left + BEZEL,
      y: safe.top + BEZEL,
      w: W - safe.left - safe.right - BEZEL * 2,
      h: H - safe.top - safe.bottom - BEZEL * 2,
    };

    makeMetalTexture(this, BEZEL_TEXTURE, W, H, { seed: 2077, rivets: true, rust: 0.7, wells: [screen] });
    this.add.image(0, 0, BEZEL_TEXTURE).setOrigin(0).setDisplaySize(W, H);
    this.add.rectangle(screen.x, screen.y, screen.w, screen.h, p.screen.num).setOrigin(0);
    drawWasteland(this.add.graphics(), screen, p.dark.num);

    // вертикальная вёрстка колонки текста
    const items = this.items();
    const x = screen.x + 20;
    const colW = Math.min(screen.w - 40, 560);
    const titleH = FONT_SIZE.title + 6;
    const fixed = 14 + titleH + LINE * 2 + items.length * MIN_TOUCH + 22 + 8;
    const bootCount = Phaser.Math.Clamp(Math.floor((screen.h - fixed) / LINE), 0, 4);

    let y = screen.y + 14;
    // версия — последней строкой; не хватает высоты — убираем верхние строки, а не её
    const version = t('term.version', { v: VERSION });
    const boot = [t('term.boot1'), t('term.boot2'), t('term.boot3'), version];
    const bootTexts = boot.slice(boot.length - bootCount).map((line) => {
      const txt = makeTermText(this, x, y, line, { color: p.dim.css }).setOrigin(0, 0);
      y += LINE;
      return glowShadow(txt, p.dim.css);
    });
    if (bootCount) y += 4;
    else {
      const txt = makeTermText(this, screen.x + screen.w - 20, screen.y + 14, version, { fontSize: `${FONT_SIZE.small}px`, color: p.dim.css });
      glowShadow(txt.setOrigin(1, 0), p.dim.css);
    }

    const title = makeTermText(this, x, y, t('term.title'), {
      fontSize: `${FONT_SIZE.title}px`,
      fontStyle: 'bold',
      color: p.bright.css,
    }).setOrigin(0, 0);
    if (theme.settings.crtEffects) title.setShadow(0, 0, p.main.css, 12, false, true);
    y += titleH;

    const header =
      this.screenId === 'settings'
        ? settingsTitle()
        : this.screenId === 'exit'
          ? t('term.exitConfirm')
          : this.screenId === 'load'
            ? this.saveMenu.title()
            : t('term.subtitle');
    const headerLines = wrapText(header, charsFit(colW, FONT_SIZE.body));
    const sub = glowShadow(makeTermText(this, x, y, headerLines.join('\n')).setOrigin(0, 0), p.main.css);
    y += LINE * headerLines.length;
    const sep = glowShadow(
      makeTermText(this, x, y, '─'.repeat(charsFit(colW, FONT_SIZE.body)), { color: p.dim.css }).setOrigin(0, 0),
      p.dim.css,
    );
    y += LINE + 4;

    const small = this.screenId === 'load' && this.saveMenu.small;
    this.menu = new TermMenu(this, items, small ? FONT_SIZE.body : FONT_SIZE.large);
    // шесть строк на экране 375 px: строка может ужаться, но не ниже 40 px
    const rowH = Phaser.Math.Clamp(Math.floor((screen.y + screen.h - 4 - y) / items.length), 40, MIN_TOUCH);
    this.menu.layout(x - 6, y + rowH / 2, colW + 6, rowH, 40);

    const hint = glowShadow(
      makeTermText(this, x, screen.y + screen.h - 10, t('term.hint'), { fontSize: `${FONT_SIZE.small}px`, color: p.dim.css }).setOrigin(0, 1),
      p.dim.css,
    );
    // на низком экране подсказка налезла бы на последний пункт — прячем её
    if (y + items.length * rowH > hint.y - FONT_SIZE.small - 2) hint.setVisible(false);

    this.crt = new CrtOverlay(this);
    this.crt.layout(screen);

    if (instant) return;

    // печать: при первом показе — всё, при смене экрана — заголовок раздела и пункты
    this.menu.setInputEnabled(false);
    this.freeCursor = new BlinkCursor(this, FONT_SIZE.body);
    const typer = (this.typer = new Typewriter(this, intro ? 140 : 260, () => {
      this.freeCursor?.destroy();
      this.freeCursor = undefined;
      this.menu?.setInputEnabled(true);
    }));
    if (intro) {
      bootTexts.forEach((b) => typer.add(b));
      typer.add(title);
    }
    typer.add(sub).add(sep);
    this.menu.texts.forEach((txt) => typer.add(txt));
    typer.add(hint);
    typer.start();

    const follow = () => {
      const cur = this.typer?.current;
      if (this.freeCursor && cur && !this.typer?.done) this.freeCursor.placeAfter(cur);
    };
    this.events.on(Phaser.Scenes.Events.UPDATE, follow);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off(Phaser.Scenes.Events.UPDATE, follow));
    // тап по экрану во время печати — допечатать сразу
    this.input.once(Phaser.Input.Events.POINTER_DOWN, () => this.typer?.skip());
    this.input.keyboard?.once('keydown', () => this.typer?.skip());
  }
}
