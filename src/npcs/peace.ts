/**
 * Мировая с Ржавыми: они первые, с кем игрок ссорится по сюжету, и торгуют почти везде, поэтому
 * после разрыва отношений у любого их торговца можно откупиться. Чистый TS, без Phaser.
 */
import { addRep, getFlag, getGame, getRep, setFlag } from '../model/game';
import { tradeRefused } from './prices';

export const PEACE_FACTION = 'rust';
export const PEACE_PRICE = 300;
/** Репутация после мировой: торгуют, но помнят. */
export const PEACE_REP = -20;

/** Фракция не торгует, но готова взять отступные. */
export const peaceOffered = (faction: string): boolean => faction === PEACE_FACTION && tradeRefused(getRep(faction));

export const canAffordPeace = (): boolean => getGame().player.inventory.money >= PEACE_PRICE;

/** Заплатить: репутация до −20, враждебность Крюка и Шлагбаума снята. false — нельзя. */
export function makePeace(faction: string): boolean {
  if (!peaceOffered(faction) || !canAffordPeace()) return false;
  getGame().player.inventory.money -= PEACE_PRICE;
  setFlag('ch3_rust_hostile', false);
  // Стычка у Шлагбаума ещё не решена боем — люди Щепы расходятся.
  if (getFlag('ch3_toll_fight') && !getFlag('ch3_toll_cleared')) setFlag('ch3_toll_fight', false);
  addRep(faction, PEACE_REP - getRep(faction));
  return true;
}
