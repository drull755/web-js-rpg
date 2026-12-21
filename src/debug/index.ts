/** Точка входа debug-меню (spec 16). Грузится динамически из main.ts только в dev-сборке. */
import type Phaser from 'phaser';
import { installApi } from './api';
import { installPanel } from './panel';

export function installDebug(game: Phaser.Game): void {
  installApi(game);
  installPanel();
}
