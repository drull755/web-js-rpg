/** Настоящее окружение режиссёра: флаги и квесты игры, инвентарь игрока. */
import { getFlag, getGame, hasGame, setFlag } from '../model/game';
import { findItemDef } from '../model/content';
import { activeWeapon, countItem } from '../model/inventory';
import { getPlayer } from '../model/session';
import { getQuestState, questStatus } from '../quests/engine';
import type { TutorialEnv } from './director';
import { hintsVisible } from './state';

export const gameTutorialEnv: TutorialEnv = {
  flag: (name) => (hasGame() ? getFlag(name) : undefined),
  setFlag: (name, value) => {
    if (hasGame()) setFlag(name, value);
  },
  questStatus: (id) => (hasGame() ? questStatus(id) : 'none'),
  questStage: (id) => (hasGame() ? getQuestState(id)?.stage : undefined),
  hintsVisible,
  hasItem: (id) => hasGame() && countItem(getPlayer().inventory, id) > 0,
  equipped: (id) => {
    if (!hasGame()) return false;
    const inv = getPlayer().inventory;
    return Object.values(inv.equipped).some((uid) => inv.items.find((s) => s.uid === uid)?.defId === id);
  },
  weaponEmpty: () => {
    if (!hasGame()) return false;
    const w = activeWeapon(getPlayer().inventory);
    const def = w && findItemDef(w.defId);
    return !!w && def?.kind === 'weapon' && def.magazine > 0 && (w.loaded ?? 0) === 0;
  },
  currentLocation: () => (hasGame() ? getGame().currentLocation : undefined),
};
