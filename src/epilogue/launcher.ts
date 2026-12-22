/**
 * Запуск экрана эпилога: когда в игре есть флаг `ending`, диалог закрыт и игрок на карте.
 * Срабатывает на смену флага, конец диалога, загрузку сохранения (тогда эпилог идёт заново, пока не отработал).
 */
import type Phaser from 'phaser';
import { gameEvents, getGame, hasGame } from '../model/game';
import { autosave } from '../save';
import { storyEvents } from '../story/events';
import { shouldLaunch } from './logic';

export const EPILOGUE_SCENE = 'Epilogue';

/** Сцены, которые гасим перед эпилогом (всё игровое и модальное). */
const STOP = ['Dialogue', 'Pda', 'Container', 'Trade', 'Board', 'NpcMenu', 'LevelUp', 'Confirm', 'UI', 'LocalMap', 'WorldMap'];
const PLAYING = ['LocalMap', 'WorldMap'];

let installed = false;

function active(game: Phaser.Game, key: string): boolean {
  const s = game.scene;
  return !!s.keys[key] && (s.isActive(key) || s.isPaused(key) || s.isSleeping(key));
}

export function installEpilogue(game: Phaser.Game): void {
  if (installed) return;
  installed = true;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const tryLaunch = (retries: number): void => {
    timer = undefined;
    if (!hasGame()) return;
    const flags = getGame().flags;
    const state = { dialogueOpen: active(game, 'Dialogue'), epilogueOpen: active(game, EPILOGUE_SCENE) };
    if (!shouldLaunch(flags, { ...state })) {
      // эпилог положен, но диалог ещё закрывается — повторим чуть позже
      if (state.dialogueOpen && retries > 0 && flags['ending'] !== undefined) schedule(retries - 1, 150);
      return;
    }
    // игра ещё не на карте (идёт загрузка/переход): подождём
    if (!PLAYING.some((k) => active(game, k))) {
      if (retries > 0) schedule(retries - 1, 150);
      return;
    }
    void autosave(); // ending уже в состоянии: если закроют посреди эпилога, он покажется снова
    for (const key of STOP) if (active(game, key)) game.scene.stop(key);
    game.scene.start(EPILOGUE_SCENE);
  };
  const schedule = (retries = 20, delay = 60): void => {
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(() => tryLaunch(retries), delay);
  };

  gameEvents.on('flagChanged', ({ name }) => name === 'ending' && schedule());
  gameEvents.on('locationChanged', () => schedule());
  storyEvents.on('dialogueEnded', () => schedule());
}
