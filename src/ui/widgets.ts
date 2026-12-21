import Phaser from 'phaser';
import { getDpr } from '../platform/display';

export const COLORS = {
  bg: 0x1a1612,
  panel: 0x2b241d,
  accent: 0xd08a3a,
  text: '#e8d8b8',
  textDark: '#1a1612',
} as const;

/** Минимальный размер тач-цели, CSS-пиксели (spec 10.3). */
export const MIN_TOUCH = 48;

/** Текст, чёткий на hi-dpi: разрешение текстуры = DPR. */
export function makeText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  style: Phaser.Types.GameObjects.Text.TextStyle = {},
): Phaser.GameObjects.Text {
  return scene.add
    .text(x, y, text, {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '18px',
      color: COLORS.text,
      align: 'center',
      ...style,
    })
    .setResolution(getDpr());
}

/** Простая кнопка: панель + подпись, срабатывает по отпусканию пальца над ней. */
export function makeButton(
  scene: Phaser.Scene,
  label: string,
  onClick: () => void,
  width = 220,
): Phaser.GameObjects.Container {
  const height = Math.max(MIN_TOUCH, 56);
  const bg = scene.add
    .rectangle(0, 0, width, height, COLORS.panel)
    .setStrokeStyle(2, COLORS.accent);
  const text = makeText(scene, 0, 0, label, { fontSize: '22px' }).setOrigin(0.5);
  const button = scene.add.container(0, 0, [bg, text]).setSize(width, height);
  button.setInteractive({ useHandCursor: true });
  button.on('pointerdown', () => bg.setFillStyle(COLORS.accent));
  button.on('pointerout', () => bg.setFillStyle(COLORS.panel));
  button.on('pointerup', () => {
    bg.setFillStyle(COLORS.panel);
    onClick();
  });
  return button;
}
