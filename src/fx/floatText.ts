/**
 * Всплывающие тексты над клетками (урон, «ПРОМАХ», статусы) из пула: Text-объекты создаются один
 * раз и переиспользуются. Если все заняты — самый старый досрочно гаснет и отдаётся новому.
 */
import Phaser from 'phaser';
import { getDpr } from '../platform/display';
import { Pool } from './pool';

export const FLOAT_TEXT_CAPACITY = 16;

interface FloatItem {
  text: Phaser.GameObjects.Text;
  tween?: Phaser.Tweens.Tween;
  /** Номер выдачи: отложенный возврат не должен спрятать уже переиспользованный текст. */
  gen: number;
  /** Разрешить промис показа (и при досрочном возврате в пул). */
  done?: () => void;
}

export interface FloatTextOptions {
  color: string;
  /** Кегль, px мира. */
  size: number;
  /** Сколько мс текст живёт (0 — без анимации, просто короткий показ). */
  hold: number;
  /** На сколько px всплывает. */
  rise?: number;
  /** Крупный текст сначала «выпрыгивает» (крит). */
  pop?: boolean;
}

export class FloatTextPool {
  private readonly pool: Pool<FloatItem>;

  constructor(
    private readonly scene: Phaser.Scene,
    depth: number,
  ) {
    this.pool = new Pool<FloatItem>(
      {
        create: () => ({
          gen: 0,
          text: scene.add
            .text(0, 0, '', {
              fontFamily: 'system-ui, sans-serif',
              fontSize: '8px',
              fontStyle: 'bold',
              color: '#ffffff',
              stroke: '#000000',
              strokeThickness: 2,
            })
            .setOrigin(0.5, 1)
            .setDepth(depth)
            .setResolution(getDpr() * 4)
            .setVisible(false),
        }),
        activate: (it) => {
          it.gen++;
        },
        deactivate: (it) => {
          it.tween?.stop();
          it.tween = undefined;
          it.text.setVisible(false);
          const done = it.done;
          it.done = undefined;
          done?.();
        },
        destroy: (it) => it.text.destroy(),
      },
      FLOAT_TEXT_CAPACITY,
    );
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.pool.destroy());
  }

  /** Сколько Text-объектов создано (для тестов и отладки). */
  get created(): number {
    return this.pool.size;
  }

  show(x: number, y: number, label: string, o: FloatTextOptions): Promise<void> {
    const it = this.pool.acquire();
    const t = it.text;
    t.setText(label).setColor(o.color).setFontSize(o.size).setPosition(x, y).setAlpha(1).setScale(1).setVisible(true);
    return new Promise((resolve) => {
      it.done = resolve;
      if (o.hold <= 0) {
        const gen = it.gen;
        this.scene.time.delayedCall(400, () => it.gen === gen && this.pool.release(it));
        it.done = undefined;
        resolve();
        return;
      }
      if (o.pop) t.setScale(1.6);
      it.tween = this.scene.tweens.add({
        targets: t,
        y: y - (o.rise ?? 10),
        scale: 1,
        alpha: { from: 1, to: 0 },
        duration: o.hold,
        ease: 'Quad.easeIn',
        onComplete: () => this.pool.release(it),
      });
    });
  }
}
