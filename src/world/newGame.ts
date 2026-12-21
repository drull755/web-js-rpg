/**
 * Новая игра с глобальной картой: GameState через newGame (src/model/game.ts) с генератором мира
 * generateWorld, старт в локации `start`.
 */
import { clearGame, gameEvents, getGame, setCurrentLocation, setWorldGenerator } from '../model/game';
import type { GameState } from '../model/gameState';
import { setPlayer } from '../model/session';
import type { PlayerState } from '../model/types';
import { generateWorld, START_ID, upgradeWorld } from './generate';
import { installStoryReveals } from './story';

/** Подключить генератор мира к newGame (зовётся при старте приложения). */
let upgradeInstalled = false;

export function installWorldGenerator(): void {
  setWorldGenerator(generateWorld);
  installStoryReveals();
  // старые сохранения (до M6): при загрузке дописать в мир хаб и сюжетные локации
  if (!upgradeInstalled) {
    upgradeInstalled = true;
    gameEvents.on('changed', (g) => {
      if (g.world.width > 1) upgradeWorld(g.world, g.worldSeed);
      // уже начатая игра из сохранения до туториала (M7): обучение и подсказки для новичка не включаем
      const started = g.player.character.xp > 0 || g.quests.length > 0 || g.time.day > 1;
      if (started && !Object.keys(g.flags).some((k) => k.startsWith('tut:'))) {
        g.flags['tut:skip'] = true;
        g.flags['tut:hints'] = false;
      }
    });
  }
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
