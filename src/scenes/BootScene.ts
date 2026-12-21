import Phaser from 'phaser';
import { cssSize, fitCamera } from '../platform/display';
import { ensureCrtTextures } from '../ui/crt';
import { loadUiFonts } from '../ui/fonts';
import { preloadItemIcons } from '../ui/itemIcon';
import { COLORS } from '../ui/widgets';

/**
 * Загрузка минимальных ассетов с полосой прогресса. UI-шрифт грузится через CSS @font-face:
 * сцены стартуют только после него, иначе тексты Phaser останутся в запасном шрифте.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    fitCamera(this);
    document.getElementById('loader')?.remove();

    const { width, height } = cssSize(this);
    const barWidth = Math.min(320, width * 0.6);
    const x = (width - barWidth) / 2;
    const y = height / 2;
    this.add.rectangle(x, y, barWidth, 8, COLORS.panel).setOrigin(0, 0.5);
    const bar = this.add.rectangle(x, y, 0, 8, COLORS.accent).setOrigin(0, 0.5);
    this.load.on(Phaser.Loader.Events.PROGRESS, (p: number) => (bar.width = barWidth * p));
    // атлас иконок предметов (инвентарь, контейнеры, торговля)
    preloadItemIcons(this);
  }

  create(): void {
    ensureCrtTextures(this);
    void loadUiFonts().then(() => this.scene.start('MainMenu'));
  }
}
