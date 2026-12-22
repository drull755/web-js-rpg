import Phaser from 'phaser';
import { genderize, heroGender, t } from '../core/i18n';
import { epilogueFor } from '../epilogue/cards';
import { buildSummary, ENDINGS, EPILOGUE_DONE_FLAG, endingOf, paginate, type EpiloguePage, type EpilogueSummary } from '../epilogue/logic';
import { getGame, setFlag } from '../model/game';
import { clearPlayer } from '../model/session';
import { pushBackHandler } from '../platform/back';
import { fitCamera } from '../platform/display';
import { autosave } from '../save';
import { resetCombatUi } from '../ui/combat/state';
import { CrtOverlay, glowShadow } from '../ui/crt';
import { dotted } from '../ui/format';
import { buildTerminalFrame } from '../ui/frame';
import { drawWasteland } from '../ui/screen';
import { TermMenu, Typewriter } from '../ui/terminal';
import { charsFit, wrapText } from '../ui/textwrap';
import { FONT_SIZE, MIN_TOUCH, theme } from '../ui/theme';
import { makeTermText } from '../ui/widgets';

const TEXTURE = 'ui-epilogue-bezel';
const LINE = 20;
const HEADER_H = 40;
const FOOTER_H = 30;
const TITLE_H = 36;

/**
 * Экран эпилога: карточки по одной (заголовок, текст с печатью), тап — дальше, «ПРОПУСТИТЬ» — к итогам.
 * Длинный текст режется на страницы по высоте экрана. В конце итоги прохождения и выход в меню.
 * Системная «Назад» и Esc: допечатать, иначе на страницу назад; из показа не выходят.
 * Запускает `installEpilogue` (src/epilogue/launcher.ts), когда в игре появился флаг `ending`.
 */
export class EpilogueScene extends Phaser.Scene {
  private pages: EpiloguePage[] = [];
  private summary!: EpilogueSummary;
  private ending = '';
  private index = 0;
  private menu?: TermMenu;
  private typer?: Typewriter;
  private crt?: CrtOverlay;
  private leaving = false;
  private summaryMode = false;

  constructor() {
    super('Epilogue');
  }

  create(): void {
    this.leaving = false;
    this.summaryMode = false;
    this.index = 0;
    const g = getGame();
    this.ending = endingOf(g.flags) ?? '';
    this.summary = buildSummary(g);
    this.build(true);

    const removeBack = pushBackHandler(() => this.back());
    const onResize = (): void => this.rebuild();
    const offTheme = theme.events.on('changed', onResize);
    this.scale.on(Phaser.Scale.Events.RESIZE, onResize);
    const kb = this.input.keyboard;
    const onKey = (ev: KeyboardEvent): void => {
      if (ev.key === 'Escape') this.back();
      else if (ev.key === ' ' || ev.key === 'Enter') this.advance();
    };
    kb?.on('keydown', onKey);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      removeBack();
      offTheme();
      this.scale.off(Phaser.Scale.Events.RESIZE, onResize);
      kb?.off('keydown', onKey);
      this.teardown();
    });
  }

  private get onSummary(): boolean {
    return this.summaryMode;
  }

  private teardown(): void {
    this.typer?.destroy();
    this.menu?.destroy();
    this.crt?.destroy();
    this.typer = this.menu = this.crt = undefined;
  }

  /** Перерисовка после поворота или смены темы: на той же карточке, без печати. */
  private rebuild(): void {
    this.teardown();
    this.children.removeAll(true);
    this.build(false);
  }

  /** Тап / пробел: допечатать или следующая страница. */
  private advance(): void {
    if (this.leaving) return;
    if (this.typer && !this.typer.done) return this.typer.skip();
    if (this.onSummary) return;
    this.show(this.index + 1, true);
  }

  private back(): void {
    if (this.leaving) return;
    if (this.typer && !this.typer.done) return this.typer.skip();
    if (this.onSummary) return this.show(this.pages.length - 1, false);
    if (this.index > 0) this.show(this.index - 1, false);
  }

  private skipToSummary(): void {
    if (this.leaving || this.onSummary) return;
    this.show(this.pages.length, false);
  }

  private show(i: number, animate: boolean): void {
    this.summaryMode = i >= this.pages.length;
    this.index = i;
    this.teardown();
    this.children.removeAll(true);
    this.build(animate);
  }

  private leave(): void {
    if (this.leaving) return;
    this.leaving = true;
    setFlag(EPILOGUE_DONE_FLAG, true);
    void autosave(); // снимок снимается сразу, до clearPlayer
    clearPlayer();
    resetCombatUi();
    this.scene.start('MainMenu');
  }

  /** Страницы под текущий размер экрана. */
  private paginateAll(chars: number, perPage: number): EpiloguePage[] {
    const g = getGame();
    const cards = epilogueFor(g.flags, heroGender());
    return cards.flatMap((c, i) => paginate(i, c.title, wrapText(genderize(c.text), chars), perPage));
  }

  private build(animate: boolean): void {
    fitCamera(this);
    const { screen, crt } = buildTerminalFrame(this, TEXTURE, 9090);
    this.crt = crt;
    const p = theme.phosphor;
    drawWasteland(this.add.graphics(), screen, p.dark.num, 21);

    const x = screen.x + 20;
    const colW = Math.min(screen.w - 40, 640);
    const chars = charsFit(colW, FONT_SIZE.body);
    const bodyTop = screen.y + HEADER_H + TITLE_H;
    const perPage = Math.max(3, Math.floor((screen.h - HEADER_H - TITLE_H - FOOTER_H - 6) / LINE));
    const keepCard = this.pages[this.index]?.card;
    this.pages = this.paginateAll(chars, perPage);
    if (keepCard !== undefined && this.pages[this.index]?.card !== keepCard) {
      this.index = Math.max(0, this.pages.findIndex((pg) => pg.card === keepCard));
    }
    this.index = Math.min(this.index, Math.max(0, this.pages.length - 1));
    if (this.pages.length === 0) this.summaryMode = true;

    // тап по пустому месту — дальше (кнопки лежат выше и перехватывают свои тапы)
    const tap = this.add.zone(screen.x, screen.y, screen.w, screen.h).setOrigin(0).setInteractive();
    tap.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => this.advance());

    const texts: Phaser.GameObjects.Text[] = [];
    const typed: Phaser.GameObjects.Text[] = [];
    const add = (txt: Phaser.GameObjects.Text, glow: string, type = false) => {
      glowShadow(txt, glow);
      texts.push(txt);
      if (type) typed.push(txt);
      return txt;
    };

    // шапка: слева «ЭПИЛОГ», справа «ПРОПУСТИТЬ»
    const total = this.pages.length;
    add(makeTermText(this, x, screen.y + 10, t('epilogue.header'), { color: p.dim.css }), p.dim.css);
    if (!this.onSummary) {
      const label = `${t('epilogue.skip')} ▸▸`;
      const w = label.length * FONT_SIZE.body * 0.5 + 24;
      const sx = screen.x + screen.w - 20 - w;
      add(makeTermText(this, sx + 12, screen.y + 10, label, { color: p.main.css }), p.main.css);
      const zone = this.add.zone(sx, screen.y, w, HEADER_H + 8).setOrigin(0).setInteractive({ useHandCursor: true });
      zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => this.skipToSummary());
    }
    this.add.rectangle(x, screen.y + HEADER_H - 6, colW, 1, p.dim.num).setOrigin(0, 0);

    if (this.onSummary) this.buildSummary(x, bodyTop - TITLE_H + 4, colW, chars, add);
    else {
      const pg = this.pages[this.index]!;
      const title = pg.parts > 1 ? `${pg.title} (${pg.part + 1}/${pg.parts})` : pg.title;
      add(makeTermText(this, x, screen.y + HEADER_H, title, { fontSize: `${FONT_SIZE.large}px`, fontStyle: 'bold' }), p.main.css);
      add(makeTermText(this, x, bodyTop, pg.lines.join('\n'), { lineSpacing: LINE - FONT_SIZE.body - 3 }), p.main.css, true);
      const hint = this.index + 1 < total ? t('epilogue.tap') : t('epilogue.tapEnd');
      add(makeTermText(this, x, screen.y + screen.h - FOOTER_H + 4, `${hint}   ${this.index + 1}/${total}`, { color: p.dim.css }), p.dim.css);
    }

    if (!animate) return;
    this.menu?.setInputEnabled(false);
    const typer = (this.typer = new Typewriter(this, 110, () => this.menu?.setInputEnabled(true)));
    typed.forEach((txt) => typer.add(txt));
    this.menu?.texts.forEach((txt) => typer.add(txt));
    typer.start();
  }

  private buildSummary(
    x: number,
    y0: number,
    colW: number,
    chars: number,
    add: (txt: Phaser.GameObjects.Text, glow: string, type?: boolean) => Phaser.GameObjects.Text,
  ): void {
    const p = theme.phosphor;
    let y = y0 + HEADER_H - 4;
    add(makeTermText(this, x, y, t('epilogue.summary'), { fontSize: `${FONT_SIZE.large}px`, fontStyle: 'bold' }), p.main.css);
    y += TITLE_H - 4;
    const s = this.summary;
    const w = Math.min(chars, 40);
    const ending = (ENDINGS as readonly string[]).includes(this.ending) ? t(`epilogue.ending.${this.ending}` as never) : '';
    const rows: string[] = [
      dotted(s.name ? s.name.toUpperCase() : t('death.name'), `${t('epilogue.level')} ${s.level}`, w),
      ...(ending ? [dotted(t('epilogue.ending'), ending, w)] : []),
      dotted(t('epilogue.days'), s.days, w),
      dotted(t('epilogue.fights'), s.fights, w),
      dotted(t('epilogue.kills'), s.kills, w),
      dotted(t('epilogue.quests'), s.quests, w),
    ];
    add(makeTermText(this, x, y, rows.join('\n'), { lineSpacing: LINE - FONT_SIZE.body - 3 }), p.main.css, true);
    y += rows.length * LINE + 6;
    this.menu = new TermMenu(this, [{ label: t('epilogue.toMenu'), action: () => this.leave() }], FONT_SIZE.large);
    this.menu.layout(x - 6, y + MIN_TOUCH / 2 - 4, colW + 6, MIN_TOUCH);
  }
}
