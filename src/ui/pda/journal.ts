/**
 * Вкладка КПК «ЖУРН» (spec 8.3): фильтры активные / выполненные / проваленные, слева список
 * заданий, справа карточка выбранного — заказчик, срок, где цель, описание стадии, цели с
 * отметками и счётчиками, заметки-улики. Если игрок знает, где цель, — «отметить на карте»
 * (флаг trackedQuest; маркер рисует карта).
 */
import { t } from '../../core/i18n';
import { getGame, hasGame } from '../../model/game';
import type { QuestState } from '../../model/gameState';
import * as quests from '../../quests';
import { currentStage, isObjectiveDone, objectiveCounter, objectiveLocation } from '../../quests/engine';
import type { Objective, QuestDef } from '../../quests/types';
import { log, uiEvents } from '../events';
import { skillName, tf } from '../format';
import { TermButton, TermList, type ListRow } from '../termkit';
import { charsFit, wrapText } from '../textwrap';
import { FONT_SIZE, MIN_TOUCH, theme } from '../theme';
import { termText, type TabCtx } from './tab';

type Filter = 'active' | 'completed' | 'failed';
const FILTERS: Filter[] = ['active', 'completed', 'failed'];
const LINE = 18;

/** Состояние вкладки между перерисовками. */
export const journalState: { filter: Filter; selected?: string; scroll?: number } = { filter: 'active' };

export function buildJournalTab(ctx: TabCtx): void {
  const { r, scene } = ctx;
  const p = theme.phosphor;
  if (!hasGame()) {
    termText(ctx, r.x, r.y, t('journal.noPlayer'));
    return;
  }
  const all = quests.allQuests().reverse(); // свежие сверху
  const byFilter = (f: Filter) => all.filter((q) => q.status === f);
  const shown = byFilter(journalState.filter);
  if (!shown.some((q) => q.id === journalState.selected)) journalState.selected = shown[0]?.id;
  const sel = shown.find((q) => q.id === journalState.selected);
  const def = sel ? quests.getQuestDef(sel.id) : undefined;

  // фильтры
  const fh = MIN_TOUCH - 6;
  const fw = Math.min(150, Math.floor((r.w * 0.62) / FILTERS.length) - 4);
  FILTERS.forEach((f, i) => {
    ctx
      .own(
        new TermButton(scene, r.x + i * (fw + 4), r.y, fw, fh, tf(`journal.filter.${f}`, { n: byFilter(f).length }), () => {
          journalState.filter = f;
          journalState.scroll = undefined;
          journalState.selected = undefined;
          ctx.redraw();
        }),
      )
      .setSelected(journalState.filter === f);
  });

  // «отметить на карте» — только для активного с известной целью
  const target = sel?.status === 'active' ? quests.questTarget(sel.id) : undefined;
  if (sel && target?.known) {
    const tracked = quests.getTrackedQuest() === sel.id;
    const bw = Math.min(200, r.w - FILTERS.length * (fw + 4) - 4);
    ctx
      .own(
        new TermButton(scene, r.x + r.w - bw, r.y, bw, fh, t(tracked ? 'journal.tracked' : 'journal.track'), () => {
          quests.trackQuest(tracked ? undefined : sel.id);
          if (!tracked && def) log(tf('journal.log.tracked', { title: def.title }));
          ctx.redraw();
        }),
      )
      .setSelected(tracked);
  }

  const top = r.y + MIN_TOUCH + 2;
  const bodyH = r.y + r.h - top;
  const listW = Math.floor(r.w * 0.36);
  const list = ctx.own(
    new TermList(scene, r.x, top, listW, bodyH, MIN_TOUCH - 4, (i) => {
      const q = shown[i];
      if (!q) return;
      journalState.selected = q.id;
      ctx.redraw();
    }),
  );
  const tracked = quests.getTrackedQuest();
  list.setRows(
    shown.length === 0
      ? [{ text: t(`journal.empty.${journalState.filter}`), dim: true }]
      : shown.map((q) => ({
          text: quests.getQuestDef(q.id)?.title ?? q.id,
          right: q.id === tracked ? '◉' : undefined,
          dim: q.status !== 'active',
        })),
  );
  // список пересоздаётся на каждый тап: прокрутка сохраняется, к выбранному мотаем только при первом показе
  const first = journalState.scroll === undefined;
  list.keepScroll(journalState.scroll, (v) => (journalState.scroll = v));
  list.setSelected(shown.findIndex((q) => q.id === journalState.selected), first);

  const card = { x: r.x + listW + 14, y: top, w: r.w - listW - 14, h: bodyH };
  ctx.own(scene.add.rectangle(card.x - 7, top, 1, bodyH, p.dark.num).setOrigin(0.5, 0));
  if (!sel || !def) {
    if (shown.length > 0) termText(ctx, card.x, card.y, t('journal.select'), { color: p.dim.css });
    return;
  }
  const rows = questCardRows(sel, def, charsFit(card.w - 16, FONT_SIZE.body));
  ctx.own(new TermList(scene, card.x - 6, card.y, card.w + 6, card.h, LINE, () => undefined)).setRows(rows);
}

/** Строки карточки квеста (чистая функция — проверяется в тестах). */
export function questCardRows(q: QuestState, def: QuestDef, chars: number): ListRow[] {
  const rows: ListRow[] = [];
  const push = (s: string, o: Partial<ListRow> = {}) => {
    for (const line of wrapText(s, chars)) rows.push({ text: line, ...o });
  };
  push(def.title.toUpperCase(), { bright: true });
  const meta: string[] = [];
  if (def.giverName) meta.push(tf('journal.giver', { name: def.giverName }));
  if (q.status === 'active') {
    const left = quests.daysLeft(q, def);
    if (left !== undefined) meta.push(tf('journal.daysLeft', { n: left }));
  } else meta.push(t(q.status === 'completed' ? 'journal.status.completed' : 'journal.status.failed'));
  if (meta.length) push(meta.join(' · '));

  const stage = currentStage(q, def);
  if (q.status === 'active' && stage) {
    const target = quests.questTarget(q.id);
    push(target ? tf('journal.where', { name: quests.locationName(target.locationId, def) }) : t('journal.whereUnknown'), {
      dim: !target,
    });
    rows.push({ text: '' });
    push(stage.description);
    rows.push({ text: '' });
    if (stage.mode === 'anyOf') push(t('journal.anyOf'));
    for (const o of stage.objectives) {
      const done = isObjectiveDone(q, o);
      if (o.hidden && !done) continue;
      const counter = objectiveCounter(q, o);
      const mark = done ? '[x]' : '[ ]';
      const text = `${mark} ${o.text}${skillHint(o)}${o.optional ? ' *' : ''}`;
      const lines = wrapText(text, chars - (counter ? 6 : 0));
      lines.forEach((line, i) =>
        rows.push({
          text: i === 0 ? line : `    ${line}`,
          right: i === 0 && counter ? `${counter[0]}/${counter[1]}` : undefined,
          dim: done,
          bright: !done && i === 0 && isHere(o, def),
        }),
      );
    }
  } else {
    if (def.summary) push(def.summary);
    const outcome = q.outcome ? def.outcomes?.[q.outcome]?.title : undefined;
    if (outcome) push(tf('journal.outcome', { text: outcome }), { bright: q.status === 'completed' });
  }

  if (q.notes.length) {
    rows.push({ text: '' });
    push(t('journal.notes'));
    for (const n of q.notes) push(`· ${quests.questNoteText(q.id, n)}`);
  }
  return rows;
}

function skillHint(o: Objective): string {
  return o.type === 'skill' && o.min ? ` [${[{ skill: o.skill, min: o.min }, ...(o.alt ?? [])].map((s) => `${skillName(s.skill)} ${s.min}`).join(' / ')}]` : '';
}

/** Цель в текущей локации игрока — подсветить. */
function isHere(o: Objective, def: QuestDef): boolean {
  const loc = objectiveLocation(o, def)?.locationId;
  return !!loc && hasGame() && loc === getGame().currentLocation;
}

// Консоль разработчика (dev-сборка или ?debug в адресе):
//   __quests.startQuest('q_water_pump'); __quests.openJournal()
const debugOn =
  import.meta.env.DEV || (typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug'));
if (debugOn) {
  (globalThis as unknown as { __quests: unknown }).__quests = {
    ...quests,
    openJournal: () => uiEvents.emit('openPda', 'journal'),
    game: getGame,
  };
}
