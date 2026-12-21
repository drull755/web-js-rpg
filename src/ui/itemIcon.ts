/**
 * Иконки предметов 16×16 из атласа `public/assets/icons/items.png` (генератор tools/art/items.mjs).
 * Поле `icon` предмета — ключ кадра в ITEM_ICON_FRAMES. Нет поля, ключа или атлас не загрузился —
 * вызывающий рисует старую заглушку по `kind` (kindGlyph).
 */
import Phaser from 'phaser';
import { ITEM_ICON_FRAMES, ITEM_ICON_SHEET, ITEM_ICON_SIZE } from '../art/itemIcons';
import type { ItemDef } from '../model/types';
import { kindGlyph } from './format';

export const ITEM_ICON_TEXTURE = 'item-icons';

/** Поставить атлас в очередь загрузки (из preload() сцены). */
export function preloadItemIcons(scene: Phaser.Scene): void {
  if (scene.textures.exists(ITEM_ICON_TEXTURE)) return;
  scene.load.spritesheet(ITEM_ICON_TEXTURE, ITEM_ICON_SHEET, { frameWidth: ITEM_ICON_SIZE, frameHeight: ITEM_ICON_SIZE });
}

/** Номер кадра иконки предмета или undefined (нет иконки). */
export function itemIconFrame(def: Pick<ItemDef, 'icon'>): number | undefined {
  return def.icon !== undefined ? ITEM_ICON_FRAMES[def.icon] : undefined;
}

/** Иконку можно нарисовать: атлас загружен и у предмета есть кадр. */
export function canDrawItemIcon(scene: Phaser.Scene, def: Pick<ItemDef, 'icon'>): boolean {
  return itemIconFrame(def) !== undefined && scene.textures.exists(ITEM_ICON_TEXTURE);
}

/** Целый масштаб, чтобы иконка помещалась в `px` и пиксели оставались квадратными. */
export function itemIconScale(px: number): number {
  return Math.max(1, Math.floor(px / ITEM_ICON_SIZE));
}

/** Картинка иконки с центром в (x, y), не больше `px` по стороне; undefined — рисовать нечего. */
export function addItemIcon(scene: Phaser.Scene, x: number, y: number, def: Pick<ItemDef, 'icon'>, px: number): Phaser.GameObjects.Image | undefined {
  const frame = itemIconFrame(def);
  if (frame === undefined || !scene.textures.exists(ITEM_ICON_TEXTURE)) return undefined;
  return scene.add.image(Math.round(x), Math.round(y), ITEM_ICON_TEXTURE, frame).setScale(itemIconScale(px));
}

/**
 * Поля строки списка для предмета: иконка, если её можно нарисовать, иначе глиф по `kind` в начале текста.
 * `mark` — свой знак вместо глифа (например «+» у отобранного в торговле); с иконкой он остаётся перед текстом.
 */
export function itemRow(scene: Phaser.Scene, def: ItemDef, text: string, mark?: string): { text: string; icon?: number } {
  if (canDrawItemIcon(scene, def)) return { text: mark ? `${mark} ${text}` : text, icon: itemIconFrame(def) };
  return { text: `${mark ?? kindGlyph(def.kind)} ${text}` };
}
