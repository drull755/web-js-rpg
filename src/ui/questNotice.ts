/**
 * Плашки о квестах: что показать и в каком порядке. Без Phaser; рисует ui/QuestBanner.ts.
 * Очередь живёт вне сцен: квест может закончиться на глобальной карте или в разговоре,
 * а показать итог нужно, когда игрок снова видит локацию.
 */
import { getGame, hasGame } from '../model/game';
import type { QuestState } from '../model/gameState';
import { findItemDef } from '../model/content';
import { getQuestDef, questEvents } from '../quests';
import { factionName } from '../quests/engine';
import type { Effect, QuestDef } from '../quests/types';
import { t } from '../core/i18n';
import { tf } from './format';

export type QuestNoticeKind = 'started' | 'updated' | 'completed' | 'failed';

export interface QuestNotice {
  kind: QuestNoticeKind;
  questId: string;
  /** «Квест выполнен: …». */
  head: string;
  /** Чем кончилось («Филин вернулся домой»). */
  outcome?: string;
  /** «+100 опыта», «Поселенцы Колодца: +5». */
  rewards: string[];
}

const signed = (n: number): string => (n > 0 ? `+${n}` : String(n));

/** Награды одной строкой каждая; одинаковые (общие и за исход) складываются. */
function rewardLines(effects: readonly Effect[]): string[] {
  let xp = 0;
  let money = 0;
  const items = new Map<string, number>();
  const rep = new Map<string, number>();
  const add = (m: Map<string, number>, k: string, n: number) => m.set(k, (m.get(k) ?? 0) + n);
  for (const e of effects) {
    if (e.type === 'xp') xp += e.amount;
    else if (e.type === 'money') money += Math.floor(e.amount);
    else if (e.type === 'item' && (e.count ?? 1) > 0) add(items, e.item, e.count ?? 1);
    else if (e.type === 'rep') add(rep, e.faction, e.delta);
  }
  const out: string[] = [];
  if (xp) out.push(tf('quest.log.xp', { n: xp }));
  if (money) out.push(tf('quest.notice.money', { n: signed(money) }));
  for (const [id, n] of items) out.push(n > 1 ? `${findItemDef(id)?.name ?? id} ×${n}` : (findItemDef(id)?.name ?? id));
  for (const [id, n] of rep) if (n) out.push(`${factionName(id)}: ${signed(n)}`);
  return out;
}

export function buildNotice(kind: QuestNoticeKind, q: QuestState, def: QuestDef): QuestNotice {
  const notice: QuestNotice = { kind, questId: q.id, head: `${t(`quest.notice.${kind}`)}: ${def.title}`, rewards: [] };
  if (kind === 'completed') {
    const o = q.outcome ? def.outcomes?.[q.outcome] : undefined;
    if (o?.title) notice.outcome = o.title;
    notice.rewards = rewardLines([...(def.onComplete ?? []), ...(o?.effects ?? [])]);
  } else if (kind === 'failed') notice.rewards = rewardLines(def.onFail ?? []);
  return notice;
}

const queue: { notice: QuestNotice; game: object }[] = [];
/** Последняя виденная стадия: `updated` приходит и на каждый шаг цели, плашка нужна только на новую стадию. */
const lastStage = new WeakMap<QuestState, string>();

function push(kind: QuestNoticeKind, q: QuestState): void {
  const def = getQuestDef(q.id);
  if (!def || !hasGame()) return;
  const before = lastStage.get(q);
  lastStage.set(q, q.stage);
  if (kind === 'updated' && (before === undefined || before === q.stage)) return;
  // Ещё не показанное об этом квесте устарело; «новый» важнее, чем «обновлён».
  const i = queue.findIndex((x) => x.notice.questId === q.id);
  if (i >= 0) {
    if (kind === 'updated' && queue[i]!.notice.kind === 'started') return;
    queue.splice(i, 1);
  }
  queue.push({ notice: buildNotice(kind, q, def), game: getGame() });
}

for (const kind of ['started', 'updated', 'completed', 'failed'] as const) questEvents.on(kind, (q) => push(kind, q));

/** Следующая плашка; оставшиеся от другой игры (загрузка, новая) выбрасываются. */
export function nextNotice(): QuestNotice | undefined {
  while (queue.length) {
    const x = queue.shift()!;
    if (hasGame() && x.game === getGame()) return x.notice;
  }
  return undefined;
}
