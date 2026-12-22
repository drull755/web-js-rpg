import Phaser from 'phaser';
import { t } from '../core/i18n';
import { clearPlayer } from '../model/session';
import { pushBackHandler } from '../platform/back';
import { fitCamera } from '../platform/display';
import { resetCombatUi } from '../ui/combat/state';
import { CrtOverlay, glowShadow } from '../ui/crt';
import { dotted } from '../ui/format';
import { buildTerminalFrame } from '../ui/frame';
import { drawWasteland } from '../ui/screen';
import { TermMenu, Typewriter } from '../ui/terminal';
import { charsFit } from '../ui/textwrap';
import { FONT_SIZE, METAL, MIN_TOUCH, theme } from '../ui/theme';
import { makeTermText } from '../ui/widgets';

/** Что показать на экране смерти. */
export interface DeathData {
  name: string;
  level: number;
  fights: number;
  rounds: number;
  /** Героиню не убили, а захватили (гл. 10, шахта «Набата»): другой текст, итог тот же — откат на сохранение. */
  captured?: boolean;
}

const TEXTURE = 'ui-death-bezel';
const LINE = 20;

/**
 * Экран смерти: терминал «СИГНАЛ ПОТЕРЯН» с краткой статистикой и выходом в главное меню
 * или в новую игру. Сохранений пока нет (M5), поэтому «Загрузить» не предлагаем.
 * Системная «Назад» и Esc ведут в главное меню.
 */
export class DeathScene extends Phaser.Scene {
  private data_: DeathData = { name: '', level: 1, fights: 0, rounds: 0 };
  private menu?: TermMenu;
  private typer?: Typewriter;
  private crt?: CrtOverlay;
  private flicker?: Phaser.Time.TimerEvent;

  constructor() {
    super('Death');
  }

  init(data: Partial<DeathData>): void {
    this.data_ = { name: data.name ?? '', level: data.level ?? 1, fights: data.fights ?? 0, rounds: data.rounds ?? 0, captured: data.captured };
  }

  create(): void {
    this.build(true);
    const removeBack = pushBackHandler(() => this.leave('MainMenu'));
    const onResize = () => this.rebuild();
    const offTheme = theme.events.on('changed', () => this.rebuild());
    this.scale.on(Phaser.Scale.Events.RESIZE, onResize);
    this.input.keyboard?.on('keydown-ESC', () => this.leave('MainMenu'));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      removeBack();
      offTheme();
      this.scale.off(Phaser.Scale.Events.RESIZE, onResize);
      this.teardown();
    });
  }

  private teardown(): void {
    this.typer?.destroy();
    this.menu?.destroy();
    this.crt?.destroy();
    this.flicker?.remove();
    this.typer = this.menu = this.crt = this.flicker = undefined;
  }

  /** Перерисовка после поворота или смены темы — без печати. */
  private rebuild(): void {
    this.teardown();
    this.children.removeAll(true);
    this.build(false);
  }

  private leave(to: 'MainMenu' | 'CharacterCreation'): void {
    clearPlayer();
    resetCombatUi();
    this.scene.start(to);
  }

  private build(animate: boolean): void {
    fitCamera(this);
    const { screen, crt } = buildTerminalFrame(this, TEXTURE, 6660);
    this.crt = crt;
    const p = theme.phosphor;
    drawWasteland(this.add.graphics(), screen, p.dark.num, 13);

    const x = screen.x + 20;
    const colW = Math.min(screen.w - 40, 520);
    const chars = charsFit(colW, FONT_SIZE.body);
    let y = screen.y + 12;
    const texts: Phaser.GameObjects.Text[] = [];
    const line = (text: string, color: string, size: number = FONT_SIZE.body, bold = false) => {
      const txt = glowShadow(makeTermText(this, x, y, text, { fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : '' }), color);
      texts.push(txt);
      return txt;
    };

    // загрузочные строки — сколько влезает по высоте
    const fixed = 12 + FONT_SIZE.title + 8 + LINE * 2 + 4 + LINE * 3 + 10 + MIN_TOUCH * 2 + 8;
    const bootCount = Phaser.Math.Clamp(Math.floor((screen.h - fixed) / LINE), 0, 2);
    (['death.boot1', 'death.boot2'] as const).slice(0, bootCount).forEach((k) => {
      line(t(k), p.dim.css);
      y += LINE;
    });

    const title = line(t('death.title'), METAL.warning.css, FONT_SIZE.title, true);
    if (theme.settings.crtEffects) title.setShadow(0, 0, METAL.warning.css, 12, false, true);
    y += FONT_SIZE.title + 8;
    line(t(this.data_.captured ? 'death.captured' : 'death.subtitle'), p.main.css);
    y += LINE;
    line('─'.repeat(chars), p.dim.css);
    y += LINE + 4;

    const d = this.data_;
    const statW = Math.min(chars, 34);
    const stats = [
      dotted(d.name ? d.name.toUpperCase() : t('death.name'), `${t('death.level')} ${d.level}`, statW),
      dotted(t('death.fights'), d.fights, statW),
      dotted(t('death.rounds'), d.rounds, statW),
    ];
    stats.forEach((s) => {
      line(s, p.main.css);
      y += LINE;
    });
    y += 10;

    this.menu = new TermMenu(
      this,
      [
        { label: t('death.toMenu'), action: () => this.leave('MainMenu') },
        { label: t('death.newGame'), action: () => this.leave('CharacterCreation') },
      ],
      FONT_SIZE.large,
    );
    this.menu.layout(x - 6, y + MIN_TOUCH / 2, colW + 6, MIN_TOUCH);

    // заголовок изредка «теряет сигнал»
    this.flicker = this.time.addEvent({
      delay: 1700,
      loop: true,
      callback: () => {
        title.setAlpha(0.25);
        this.time.delayedCall(90, () => title.setAlpha(1));
      },
    });

    if (!animate) return;
    this.menu.setInputEnabled(false);
    const typer = (this.typer = new Typewriter(this, 160, () => this.menu?.setInputEnabled(true)));
    texts.forEach((txt) => typer.add(txt));
    this.menu.texts.forEach((txt) => typer.add(txt));
    typer.start();
    this.input.once(Phaser.Input.Events.POINTER_DOWN, () => this.typer?.skip());
  }
}
