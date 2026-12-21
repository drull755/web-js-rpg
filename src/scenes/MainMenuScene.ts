import Phaser from 'phaser';
import { t } from '../core/i18n';
import { exitApp, pushBackHandler } from '../platform/back';
import { cssSize, fitCamera } from '../platform/display';
import { COLORS, makeButton, makeText } from '../ui/widgets';

export class MainMenuScene extends Phaser.Scene {
  private title!: Phaser.GameObjects.Text;
  private subtitle!: Phaser.GameObjects.Text;
  private newGame!: Phaser.GameObjects.Container;
  private confirm?: Phaser.GameObjects.Container;
  private shade?: Phaser.GameObjects.Rectangle;

  constructor() {
    super('MainMenu');
  }

  create(): void {
    this.title = makeText(this, 0, 0, t('title'), { fontSize: '44px', fontStyle: 'bold' }).setOrigin(0.5);
    this.subtitle = makeText(this, 0, 0, t('subtitle'), { fontSize: '18px', color: '#a89878' }).setOrigin(0.5);
    this.newGame = makeButton(this, t('menu.newGame'), () => this.scene.start('LocalMap'));

    // «Назад» на главном экране: спросить «Выйти?», повторное «Назад» закрывает вопрос.
    const removeBack = pushBackHandler(() => (this.confirm ? this.closeConfirm() : this.openConfirm()));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, removeBack);

    this.layout();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this),
    );
  }

  private layout(): void {
    fitCamera(this);
    const { width, height } = cssSize(this);
    this.title.setPosition(width / 2, height * 0.32);
    this.subtitle.setPosition(width / 2, height * 0.32 + 40);
    this.newGame.setPosition(width / 2, height * 0.62);
    this.confirm?.setPosition(width / 2, height / 2);
    this.shade?.setScale(width, height); // затемнение во весь экран
  }

  private openConfirm(): void {
    const shade = (this.shade = this.add.rectangle(0, 0, 1, 1, 0x000000, 0.6).setInteractive()); // ловит тапы мимо окна
    const panel = this.add.rectangle(0, 0, 360, 180, COLORS.panel).setStrokeStyle(2, COLORS.accent);
    const question = makeText(this, 0, -45, t('exit.confirm'), { fontSize: '24px' }).setOrigin(0.5);
    const yes = makeButton(this, t('exit.yes'), () => exitApp(), 150).setPosition(-85, 35);
    const no = makeButton(this, t('exit.no'), () => this.closeConfirm(), 150).setPosition(85, 35);
    this.confirm = this.add.container(0, 0, [shade, panel, question, yes, no]).setDepth(100);
    this.layout();
  }

  private closeConfirm(): void {
    this.confirm?.destroy();
    this.confirm = undefined;
    this.shade = undefined;
  }
}
