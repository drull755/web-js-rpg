/**
 * Публичный API квестов (spec 8). Диалоги (ink: start_quest, quest_status, set_quest_stage,
 * complete_objective, complete_quest, fail_quest), карта, NPC и доска объявлений ходят только сюда.
 */
export {
  activeQuests,
  addQuestNote,
  allQuests,
  checkTimers,
  completeObjective,
  completeQuest,
  daysLeft,
  failQuest,
  getQuestState,
  getTrackedQuest,
  locationName,
  notify,
  pendingDeliveries,
  pendingReports,
  questEvents,
  questStatus,
  questTarget,
  setQuestStage,
  startQuest,
  trackQuest,
  TRACKED_FLAG,
  type QuestEvents,
  type QuestTarget,
} from './engine';
export { getQuestDef, manualQuestDefs, registerQuestDef } from './registry';
export { questNoteText } from './i18n';
export { generateBoardQuests, questLocationRequests, type BoardOptions, type LocationRequest } from './procedural';
export type * from './types';
