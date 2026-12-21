/**
 * Отладка прокачки и врагов из консоли браузера — только если в адресе есть `?debug`:
 *
 *   __dust.addXp(1500)              — опыт игроку (уведомление «НОВЫЙ УРОВЕНЬ» придёт как обычно);
 *   __dust.levelUp()                — открыть экран прокачки;
 *   __dust.swapEnemies('raider_brute') — заменить всех врагов текущей локации на этот тип (позиции те же);
 *   __dust.game                     — экземпляр Phaser.Game.
 */
import type Phaser from 'phaser';
import { Rng } from '../../core/rng';
import { addXp } from '../../model/character';
import { getPlayer, hasPlayer, notifyPlayerChanged } from '../../model/session';
import { createEnemy } from '../../rules/combat/enemies';
import type { Combatant } from '../../rules/combat/types';
import { enemySpriteCrop } from '../../scenes/map/combatApi';
import { ensureSheetSprite } from '../../scenes/map/tileset';
import { openLevelUp } from './notify';

interface MapEnemyLike {
  c: Combatant;
  sprite: Phaser.GameObjects.Image;
}

export function installDebugConsole(game: Phaser.Game): void {
  if (typeof location === 'undefined' || !/[?&]debug\b/.test(location.search)) return;
  const topScene = (): Phaser.Scene | undefined => game.scene.getScenes(true).at(-1);
  (globalThis as Record<string, unknown>).__dust = {
    game,
    addXp(n: number): number {
      if (!hasPlayer()) return 0;
      const gained = addXp(getPlayer().character, n).levelsGained;
      notifyPlayerChanged();
      return gained;
    },
    levelUp(): void {
      const s = topScene();
      if (s) openLevelUp(s);
    },
    swapEnemies(defId: string): number {
      const scene = game.scene.getScene('LocalMap') as Phaser.Scene & { enemies?: { list: MapEnemyLike[] } };
      const list = scene?.enemies?.list ?? [];
      const rng = new Rng(1);
      list.forEach((e, i) => {
        if (!e.c.alive) return;
        const c = createEnemy(defId, e.c.pos, rng, `dbg${i}`);
        c.id = e.c.id;
        e.c = c;
        const { key, crop, color } = enemySpriteCrop(c);
        e.sprite.setTexture(ensureSheetSprite(scene, key, crop, color));
      });
      return list.length;
    },
  };
  console.info('[debug] __dust: addXp(n), levelUp(), swapEnemies(id), game');
}
