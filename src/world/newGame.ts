/**
 * Новая игра с глобальной картой: GameState через newGame (src/model/game.ts) с генератором мира
 * generateWorld, старт в локации `start`.
 */
import { clearGame, getGame, setCurrentLocation, setWorldGenerator } from '../model/game';
import type { GameState } from '../model/gameState';
import { setPlayer } from '../model/session';
import type { PlayerState } from '../model/types';
import { generateWorld, START_ID } from './generate';
import { installStoryReveals } from './story';

/** Подключить генератор мира к newGame (зовётся при старте приложения). */
export function installWorldGenerator(): void {
  setWorldGenerator(generateWorld);
  installStoryReveals();
  // Отладка в dev-сборке: состояние игры из консоли браузера.
  if (import.meta.env.DEV) (globalThis as Record<string, unknown>).__getGame = getGame;
}

/**
 * Начать новую игру за созданного персонажа: старое состояние сбрасывается, мир генерируется
 * по случайному сиду (setPlayer → newGame), игрок — в стартовой локации.
 */
export function startNewGame(player: PlayerState): GameState {
  installWorldGenerator();
  clearGame();
  setPlayer(player);
  const g = getGame();
  if (g.world.locations[START_ID]) setCurrentLocation(START_ID);
  return g;
}
