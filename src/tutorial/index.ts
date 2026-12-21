/**
 * Туториал новой игры (M7): обучение в мире через Старика Расти (квест tut_basics, ink
 * mentor_rusty) и одноразовые подсказки-плашки в момент, когда механика впервые нужна.
 * Подключение — `installTutorial(game)` из main.ts; пункт настроек — `toggleHints()`.
 */
import type Phaser from 'phaser';
import { TUTORIAL_SCENE, TutorialScene } from './TutorialScene';

export { hintsVisible, toggleHints } from './state';
export { TUTORIAL_SCENE } from './TutorialScene';

/** Добавить сцену-оверлей туториала (запущена всё время, поверх остальных — только с плашкой). */
export function installTutorial(game: Phaser.Game): void {
  game.scene.add(TUTORIAL_SCENE, TutorialScene, true);
}
