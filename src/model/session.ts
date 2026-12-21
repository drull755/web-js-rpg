/**
 * Глобальное состояние игрока до появления сохранений (M5). Экраны читают getPlayer(),
 * после изменений зовут notifyPlayerChanged(), подписчики слушают playerEvents.on('changed').
 */
import { EventBus } from '../core/events';
import { addItem, emptyInventory, equip } from './inventory';
import type { Character, Inventory, PlayerState } from './types';

export type PlayerEvents = {
  changed: PlayerState;
};

export const playerEvents = new EventBus<PlayerEvents>();

let player: PlayerState | null = null;

export function hasPlayer(): boolean {
  return player !== null;
}

export function getPlayer(): PlayerState {
  if (!player) throw new Error('Игрок ещё не создан');
  return player;
}

export function setPlayer(p: PlayerState): void {
  player = p;
  playerEvents.emit('changed', p);
}

/** Сбросить игрока (выход в меню, тесты). */
export function clearPlayer(): void {
  player = null;
}

export function notifyPlayerChanged(): void {
  if (player) playerEvents.emit('changed', player);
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
