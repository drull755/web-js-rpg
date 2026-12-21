/**
 * Меню действий с NPC по долгому тапу (spec 10.1): «Говорить», «Торговать», «Атаковать», «Отмена».
 * Небольшой экран-терминал внизу по центру поверх карты; тап мимо — закрыть. Карта на это время
 * не реагирует на ввод (сцена считается окном поверх карты).
 * Запуск: `scene.launch('NpcMenu', { title, actions: [{ label, run, danger? }] })`.
 */
import Phaser from 'phaser';
import { t } from '../../core/i18n';
import { pushBackHandler } from '../../platform/back';
import { cssSize, fitCamera } from '../../platform/display';
import { glowShadow } from '../crt';
import { TermButton } from '../termkit';
import { FONT_SIZE, METAL, MIN_TOUCH, theme } from '../theme';
import { makeTermText } from '../widgets';

export interface NpcMenuAction {
  label: string;
  run: () => void;
  /** Опасное действие (нападение) — красная подпись-предупреждение рядом. */
  danger?: boolean;
}

export interface NpcMenuData {
  title: string;
  subtitle?: string;
  actions: NpcMenuAction[];
}

const PAD = 10;
const BTN_W = 150;
const GAP = 8;

export class NpcMenuScene extends Phaser.Scene {
  private data_!: NpcMenuData;

  constructor() {
    super('NpcMenu');
  }

  init(data: NpcMenuData): void {
    this.data_ = data;
  }

  create(): void {
    const removeBack = pushBackHandler(() => this.close());
    this.input.keyboard?.on('keydown-ESC', this.close, this);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.build, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      removeBack();
      this.input.keyboard?.off('keydown-ESC', this.close, this);
      this.scale.off(Phaser.Scale.Events.RESIZE, this.build, this);
    });
    this.build();
  }

  close(): void {
    this.scene.stop();
  }

  private build(): void {
    this.children.removeAll(true);
    fitCamera(this);
    const { width: W, height: H } = cssSize(this);
    const p = theme.phosphor;
    const acts = [...this.data_.actions, { label: t('inv.btn.cancel'), run: () => undefined }];
    // Тап мимо меню закрывает его.
    this.add.rectangle(0, 0, W, H, 0x000000, 0.35).setOrigin(0).setInteractive().on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => this.close());

    const cols = Math.min(acts.length, Math.max(1, Math.floor((W - PAD * 4) / (BTN_W + GAP))));
    const rows = Math.ceil(acts.length / cols);
    const boxW = cols * BTN_W + (cols - 1) * GAP + PAD * 2;
    const headH = this.data_.subtitle ? 44 : 28;
    const boxH = headH + rows * MIN_TOUCH + (rows - 1) * GAP + PAD * 2;
    const x0 = Math.round((W - boxW) / 2);
    const y0 = Math.round(H - boxH - 12);
    this.add
      .rectangle(x0, y0, boxW, boxH, p.screen.num, 0.96)
      .setOrigin(0)
      .setStrokeStyle(2, METAL.highlight.num)
      .setInteractive(); // съедает тапы, чтобы не закрыть меню
    glowShadow(
      makeTermText(this, x0 + PAD, y0 + PAD, this.data_.title.toUpperCase(), { color: p.bright.css }),
      p.main.css,
    );
    if (this.data_.subtitle) {
      glowShadow(
        makeTermText(this, x0 + PAD, y0 + PAD + 18, this.data_.subtitle, { fontSize: `${FONT_SIZE.small}px`, color: p.dim.css }),
        p.dim.css,
      );
    }
    acts.forEach((a, i) => {
      const c = i % cols;
      const r = Math.floor(i / cols);
      const bx = x0 + PAD + c * (BTN_W + GAP);
      const by = y0 + PAD + headH + r * (MIN_TOUCH + GAP);
      new TermButton(this, bx, by, BTN_W, MIN_TOUCH, a.label, () => {
        this.close();
        a.run();
      });
      if ('danger' in a && a.danger) this.add.rectangle(bx, by, 4, MIN_TOUCH, METAL.warning.num).setOrigin(0);
    });
  }
}
