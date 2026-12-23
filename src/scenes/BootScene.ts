import Phaser from 'phaser';
import { fitCamera } from '../platform/display';
import { ensureCrtTextures } from '../ui/crt';
import { loadUiFonts } from '../ui/fonts';
import { preloadItemIcons } from '../ui/itemIcon';

/**
 * Загрузка минимальных ассетов. Заставка «Загрузка…» из index.html остаётся до первого показа меню
 * (`hideLoader`), чтобы не было пустого экрана. UI-шрифт грузится через CSS @font-face:
 * сцены стартуют только после него, иначе тексты Phaser останутся в запасном шрифте.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    fitCamera(this);
    // атлас иконок предметов (инвентарь, контейнеры, торговля)
    preloadItemIcons(this);
  }

  create(): void {
    ensureCrtTextures(this);
    void loadUiFonts().then(() => this.scene.start('MainMenu'));
  }
}
