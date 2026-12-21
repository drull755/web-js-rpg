import type Phaser from 'phaser';
import type { GameState } from '../../model/gameState';

/** Игровые сцены, которые надо остановить перед входом в загруженную игру. */
const GAME_SCENES = ['Container', 'UI', 'LocalMap', 'WorldMap'] as const;

/**
 * Войти в загруженную (уже поставленную через setGame) игру: в локацию, если игрок в ней,
 * иначе на глобальную карту (пока её сцены нет — тоже в локальную карту).
 * Вызывающая сцена останавливается сама (scene.start из неё).
 */
export function enterLoadedGame(scene: Phaser.Scene, g: GameState): void {
  const keys = scene.game.scene.keys as Record<string, unknown>;
  for (const key of GAME_SCENES) {
    if (key === scene.scene.key || !keys[key]) continue;
    if (scene.scene.isActive(key) || scene.scene.isPaused(key) || scene.scene.isSleeping(key)) {
      scene.scene.stop(key);
    }
  }
  if (!g.currentLocation && keys['WorldMap']) scene.scene.start('WorldMap');
  else scene.scene.start('LocalMap', { locationId: g.currentLocation });
}
