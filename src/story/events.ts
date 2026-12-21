/**
 * События диалогов. Карта и NPC (M4) слушают их: конец разговора, запрос торговли и боя из ink.
 * Торговля и бой приходят после `dialogueEnded`, когда окно диалога уже закрыто.
 */
import { EventBus } from '../core/events';

export interface DialogueRef {
  npcId?: string;
  knot: string;
}

export type StoryEvents = {
  dialogueStarted: DialogueRef;
  dialogueEnded: DialogueRef;
  /** `start_trade(npcId)` в ink. */
  tradeRequested: { npcId: string };
  /** `start_combat()` в ink: напасть на собеседника (npcId — с кем говорили). */
  combatRequested: { npcId?: string };
};

export const storyEvents = new EventBus<StoryEvents>();
