import Phaser from 'phaser';
import { cssSize, fitCamera, getSafeArea } from '../platform/display';
import { makeText } from '../ui/widgets';

/** HUD поверх игровой сцены. Всё размещается внутри безопасной зоны (вырезы экрана). */
export class UIScene extends Phaser.Scene {
  private fps!: Phaser.GameObjects.Text;
  private frame!: Phaser.GameObjects.Rectangle;

  constructor() {
    super('UI');
  }

  create(): void {
    // Рамка безопасной зоны — отладочная подсказка для M0, уберём вместе с настоящим HUD.
    this.frame = this.add.rectangle(0, 0, 1, 1).setOrigin(0).setStrokeStyle(1, 0xd08a3a, 0.4);
    this.fps = makeText(this, 0, 0, '', { fontSize: '14px', align: 'left' });

    this.layout();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this),
    );
  }

  override update(): void {
    this.fps.setText(`FPS ${Math.round(this.game.loop.actualFps)}`);
  }

  private layout(): void {
    fitCamera(this);
    const { width, height } = cssSize(this);
    const safe = getSafeArea();
    const pad = 8;
    this.frame.setPosition(safe.left, safe.top);
    this.frame.setSize(width - safe.left - safe.right, height - safe.top - safe.bottom);
    this.fps.setPosition(safe.left + pad, safe.top + pad);
  }
}
