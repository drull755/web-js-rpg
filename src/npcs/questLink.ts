/**
 * Связь NPC, карты и окон с модулем квестов (src/quests, сессия m4-quests): события для целей
 * и объявления доски. Ошибки модуля квестов не ломают карту и окна — только предупреждение в консоль.
 */
import { hashSeed } from '../core/rng';
import { getGame, hasGame, setFlag } from '../model/game';
import { allZoneStoryLocations } from '../world/zones';
import { generateBoardQuests, getQuestDef, manualQuestDefs, notify, questStatus, startQuest } from '../quests';
import type { QuestDef, QuestEvent } from '../quests/types';
import { actorNpcDef, findNpcDef, setNpcFallback, type NpcContentDef } from './content';

/**
 * Актёры квестов (QuestDef.actors) как NPC: ищем среди взятых квестов игрока, затем среди ручных.
 * NpcDef для них нет — описание собирается из актёра (см. actorNpcDef).
 */
export function questActorDef(id: string): NpcContentDef | undefined {
  try {
    const defs = [
      ...(hasGame() ? getGame().quests.map((q) => getQuestDef(q.id)) : []),
      ...manualQuestDefs(),
    ];
    for (const d of defs) {
      const a = d?.actors?.find((x) => x.id === id);
      if (a) return actorNpcDef(a);
    }
  } catch (err) {
    console.warn('quests.actors', id, err);
  }
  return undefined;
}
setNpcFallback(questActorDef);

/** Объявление доски: определение процедурного квеста (заголовок, заказчик, награда, локация). */
export type BoardQuest = QuestDef;

/** Сколько объявлений висит на доске в день. */
export const BOARD_SIZE = 4;

/** Заказчики объявлений на доске лагеря — жители стартовой локации. */
export const BOARD_GIVERS: Record<string, readonly string[]> = {
  board_camp: ['mentor_rusty', 'villager_bors', 'villager_mila', 'trader_jay'],
  /** Доска у забегаловки Зои в хабе «Колодец» (M6). */
  board_well: ['barkeep_zoya', 'farmer_gleb', 'medic_lena', 'guard_bogdan', 'elder_marta'],
};

/** Событие для квестов. */
export function notifyQuests(e: QuestEvent): void {
  // Босс главы убит: флаг гибели из zones.json (`boss.deadFlag`) — раньше целей квестов.
  if (e.type === 'kill' && hasGame()) for (const l of allZoneStoryLocations()) if (l.boss?.enemy === e.enemyDefId && l.boss.deadFlag) setFlag(l.boss.deadFlag, true);
  try {
    notify(e);
  } catch (err) {
    console.warn('quests.notify', e, err);
  }
}

/** Объявления доски на сегодня: детерминированы от сида мира, доски и дня. */
export function boardQuests(boardNpcId: string): BoardQuest[] {
  if (!hasGame()) return [];
  const g = getGame();
  const givers = (BOARD_GIVERS[boardNpcId] ?? [])
    .map((id) => findNpcDef(id))
    .filter((d) => d !== undefined)
    .map((d) => ({ id: d.id, name: d.name }));
  try {
    return generateBoardQuests(hashSeed(g.worldSeed, boardNpcId), g.time.day, BOARD_SIZE, {
      hubLocationId: g.currentLocation,
      givers: givers.length ? givers : undefined,
    });
  } catch (err) {
    console.warn('generateBoardQuests', err);
    return [];
  }
}

/** Статус объявления: ещё не взято / взято / выполнено / провалено. */
export function boardQuestStatus(q: BoardQuest): ReturnType<typeof questStatus> {
  return questStatus(q.id);
}

/** Взять квест с доски. false — квест уже взят или не начался. */
export function takeBoardQuest(q: BoardQuest): boolean {
  try {
    return startQuest(q.id);
  } catch (err) {
    console.warn('startQuest', q.id, err);
    return false;
  }
}
