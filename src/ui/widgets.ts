import Phaser from 'phaser';
import { onTap } from './tap';
import { getDpr } from '../platform/display';
import { FONT_FAMILY, FONT_SIZE, MIN_TOUCH, METAL, theme } from './theme';

export { MIN_TOUCH };

/** Базовые цвета сцен (фон игры). Цвета интерфейса — в `theme.ts`. */
export const COLORS = {
  bg: 0x1a1612,
  panel: 0x2b241d,
  accent: 0xd08a3a,
  text: '#e8d8b8',
  textDark: '#1a1612',
} as const;

/** Текст, чёткий на hi-dpi: разрешение текстуры = DPR. Шрифт — пиксельный моноширинный UI-шрифт. */
export function makeText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  style: Phaser.Types.GameObjects.Text.TextStyle = {},
): Phaser.GameObjects.Text {
  return scene.add
    .text(x, y, text, {
      fontFamily: FONT_FAMILY,
      fontSize: `${FONT_SIZE.large}px`,
      color: COLORS.text,
      align: 'center',
      ...style,
    })
    .setResolution(getDpr());
}

/** Текст терминала цвета текущего люминофора. */
export function makeTermText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  style: Phaser.Types.GameObjects.Text.TextStyle = {},
): Phaser.GameObjects.Text {
  return makeText(scene, x, y, text, {
    fontSize: `${FONT_SIZE.body}px`,
    color: theme.phosphor.main.css,
    align: 'left',
    ...style,
  });
}

/** Простая кнопка: панель + подпись, срабатывает по отпусканию пальца над ней. */
export function makeButton(
  scene: Phaser.Scene,
  label: string,
  onClick: () => void,
  width = 220,
): Phaser.GameObjects.Container {
  const height = Math.max(MIN_TOUCH, 56);
  const bg = scene.add.rectangle(0, 0, width, height, METAL.base.num).setStrokeStyle(2, METAL.highlight.num);
  const text = makeText(scene, 0, 0, label, { fontSize: `${FONT_SIZE.large}px`, color: METAL.paint.css }).setOrigin(0.5);
  const button = scene.add.container(0, 0, [bg, text]).setSize(width, height);
  button.setInteractive({ useHandCursor: true });
  button.on('pointerdown', () => bg.setFillStyle(METAL.dark.num));
  button.on('pointerout', () => bg.setFillStyle(METAL.base.num));
  button.on('pointerup', () => bg.setFillStyle(METAL.base.num));
  onTap(button, onClick);
  return button;
}
