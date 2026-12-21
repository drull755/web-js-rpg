/**
 * Рамки экранов-терминалов: полноэкранный терминал (как главное меню) и модальный корпус
 * (как КПК) поверх карты. Сцена вызывает их при каждой полной перерисовке.
 */
import Phaser from 'phaser';
import { cssSize, getSafeArea } from '../platform/display';
import { CrtOverlay } from './crt';
import { makeMetalTexture, type Rect } from './metal';
import { MetalButton } from './MetalButton';
import { FONT_SIZE, theme } from './theme';

/** Полноэкранный терминал: металлическая рамка во весь экран и экран люминофора. */
export function buildTerminalFrame(scene: Phaser.Scene, textureKey: string, seed: number): { screen: Rect; crt: CrtOverlay } {
  const { width: W, height: H } = cssSize(scene);
  const safe = getSafeArea();
  const bezel = H < 400 ? 8 : 12;
  const screen: Rect = {
    x: safe.left + bezel,
    y: safe.top + bezel,
    w: W - safe.left - safe.right - bezel * 2,
    h: H - safe.top - safe.bottom - bezel * 2,
  };
  makeMetalTexture(scene, textureKey, W, H, { seed, rivets: true, rust: 0.6, wells: [screen] });
  scene.add.image(0, 0, textureKey).setOrigin(0).setDisplaySize(W, H);
  scene.add.rectangle(screen.x, screen.y, screen.w, screen.h, theme.phosphor.screen.num).setOrigin(0);
  const crt = new CrtOverlay(scene);
  crt.layout(screen);
  return { screen, crt };
}

/**
 * Модальный корпус поверх карты: затемнение (ловит тапы), металлический корпус, экран
 * и крестик на правой боковине. Возвращает прямоугольник экрана.
 */
export function buildModalCase(
  scene: Phaser.Scene,
  textureKey: string,
  seed: number,
  onClose: () => void,
): { screen: Rect; crt: CrtOverlay } {
  const { width: W, height: H } = cssSize(scene);
  const safe = getSafeArea();
  scene.add.rectangle(0, 0, W, H, 0x000000, 0.62).setOrigin(0).setInteractive();

  const margin = 8;
  const box: Rect = {
    x: 0,
    y: 0,
    w: Math.min(W - safe.left - safe.right - margin * 2, 1100),
    h: Math.min(H - safe.top - safe.bottom - margin * 2, 640),
  };
  box.x = safe.left + (W - safe.left - safe.right - box.w) / 2;
  box.y = safe.top + (H - safe.top - safe.bottom - box.h) / 2;

  const bezel = 14;
  const side = 76;
  const local: Rect = { x: bezel, y: bezel, w: box.w - bezel - side, h: box.h - bezel * 2 };
  makeMetalTexture(scene, textureKey, box.w, box.h, {
    seed,
    radius: 14,
    rivets: true,
    rust: 0.45,
    seams: [box.w - side + 6],
    wells: [local],
  });
  scene.add.image(box.x, box.y, textureKey).setOrigin(0).setDisplaySize(box.w, box.h);
  const screen: Rect = { x: box.x + local.x, y: box.y + local.y, w: local.w, h: local.h };
  scene.add.rectangle(screen.x, screen.y, screen.w, screen.h, theme.phosphor.screen.num).setOrigin(0);

  const sideX = box.x + box.w - side / 2 + 3;
  new MetalButton(scene, '×', onClose, 54, 54, FONT_SIZE.title).setPosition(sideX, box.y + bezel + 27);

  const crt = new CrtOverlay(scene);
  crt.layout(screen);
  return { screen, crt };
}
