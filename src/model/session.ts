/**
 * Игрок поверх глобального состояния игры (src/model/game.ts): getPlayer() — это getGame().player.
 * Экраны читают getPlayer(), после изменений зовут notifyPlayerChanged(), подписчики слушают
 * playerEvents.on('changed').
 */
import { EventBus } from '../core/events';
import { clearGame, getGame, hasGame, newGame, notifyGameChanged, randomWorldSeed } from './game';
import { linkGear } from './effects';
import { addItem, emptyInventory, equip } from './inventory';
import type { Character, Inventory, PlayerState } from './types';

export type PlayerEvents = {
  changed: PlayerState;
};

export const playerEvents = new EventBus<PlayerEvents>();

export function hasPlayer(): boolean {
  return hasGame();
}

export function getPlayer(): PlayerState {
  if (!hasGame()) throw new Error('Игрок ещё не создан');
  const p = getGame().player;
  linkGear(p.character, p.inventory);
  return p;
}

/** Поставить игрока; если игры ещё нет — начинает новую со случайным сидом мира. */
export function setPlayer(p: PlayerState): void {
  if (hasGame()) {
    getGame().player = p;
    notifyGameChanged();
  } else {
    newGame(p, randomWorldSeed());
  }
  playerEvents.emit('changed', p);
}

/** Сбросить игру целиком (выход в меню, смерть, тесты). */
export function clearPlayer(): void {
  clearGame();
}

export function notifyPlayerChanged(): void {
  if (hasGame()) playerEvents.emit('changed', getGame().player);
}

/**
 * Стартовый набор: жетоны, нож, самопал с патронами, 2 стимулятора, вода.
 * Профильные навыки добавляют снаряжение по специальности.
 */
export function startingKit(c: Character): Inventory {
  const inv = emptyInventory();
  const tag = (s: Character['tagSkills'][number]): boolean => c.tagSkills.includes(s);

  inv.money = 40 + (tag('barter') ? 60 : 0) + (tag('speech') ? 20 : 0);

  const pipe = addItem(inv, 'zip_gun', 1, { loaded: 1 });
  addItem(inv, 'ammo_scrap', tag('improvised') ? 20 : 10);
  const knife = addItem(inv, 'knife');
  const stim = addItem(inv, 'stim', 2);
  addItem(inv, 'water', 2);
  addItem(inv, 'canned_food', 1);

  equip(inv, pipe.uid, 'weapon1');
  equip(inv, knife.uid, 'weapon2');
  equip(inv, stim.uid, 'belt1');

  if (tag('lightGuns')) addItem(inv, 'ammo_9mm', 12);
  if (tag('heavyGuns')) addItem(inv, 'ammo_scrap', 10);
  if (tag('melee')) {
    const bat = addItem(inv, 'nail_bat');
    equip(inv, bat.uid, 'weapon2');
  }
  if (tag('explosives')) {
    const molotov = addItem(inv, 'molotov', 2);
    equip(inv, molotov.uid, 'belt2');
  }
  if (tag('medicine')) addItem(inv, 'bandage', 3);
  if (tag('survival')) addItem(inv, 'canned_food', 2);
  if (tag('repair') || tag('electronics')) {
    addItem(inv, 'duct_tape', 1);
    addItem(inv, 'wires', 2);
  }
  if (tag('electronics')) addItem(inv, 'battery', 1);
  if (tag('lockpick')) addItem(inv, 'lockpicks', 3);
  if (tag('stealth')) addItem(inv, 'gas_mask');

  addItem(inv, 'note_mentor');
  return inv;
}
