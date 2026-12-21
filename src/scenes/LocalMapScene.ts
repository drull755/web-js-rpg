import Phaser from 'phaser';
import { t } from '../core/i18n';
import { pushBackHandler } from '../platform/back';
import { cssSize, fitCamera } from '../platform/display';
import { makeText } from '../ui/widgets';

/** Основная игровая сцена: исследование и бой на одной карте (spec 3.2). Пока заглушка. */
export class LocalMapScene extends Phaser.Scene {
  private label!: Phaser.GameObjects.Text;

  constructor() {
    super('LocalMap');
  }

  create(): void {
    this.label = makeText(this, 0, 0, t('localMap.stub'), { fontSize: '22px' }).setOrigin(0.5);
    this.scene.launch('UI');

    // Пока нет меню паузы — «Назад» возвращает в главное меню.
    const removeBack = pushBackHandler(() => this.toMenu());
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
    this.label.setPosition(width / 2, height / 2);
  }

  private toMenu(): void {
    this.scene.stop('UI');
    this.scene.start('MainMenu');
  }
}
