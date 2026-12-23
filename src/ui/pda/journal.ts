/**
 * Вкладка КПК «ЖУРН» (spec 8.3): фильтры активные / выполненные / проваленные, слева список
 * заданий, справа карточка выбранного — заказчик, срок, где цель, описание стадии, цели с
 * отметками и счётчиками, заметки-улики. Если игрок знает, где цель, — «отметить на карте»
 * (флаг trackedQuest; маркер рисует карта). Ещё два раздела — «СЮЖЕТ» (пересказ пройденных глав) и
 * «КТО И ЧТО» (справочник); их тексты и условия — `src/chronicle`.
 */
import { GUIDE_GROUPS, isChapterQuest, openChapters, openGuide, type OpenArticle, type OpenChapter, type OpenGuideArticle } from '../../chronicle';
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

type QuestFilter = 'active' | 'completed' | 'failed';
type Filter = QuestFilter | 'story' | 'guide';
const FILTERS: Filter[] = ['active', 'completed', 'failed', 'story', 'guide'];
/** Столько места справа от фильтров нужно кнопке «отметить на карте». */
const TRACK_W = 156;
const LINE = 18;

/** Состояние вкладки между перерисовками. */
export const journalState: {
  filter: Filter;
  selected?: string;
  scroll?: number;
  /** Прокрутка карточки справа и запись, к которой она относится. */
  card?: { id?: string; scroll: number };
} = { filter: 'active' };

/** Вкладку открыли (а не перерисовали): карточка читается с начала. */
export function journalOpened(): void {
  journalState.card = undefined;
}

export function buildJournalTab(ctx: TabCtx): void {
  const { r, scene } = ctx;
  const p = theme.phosphor;
  if (!hasGame()) {
    termText(ctx, r.x, r.y, t('journal.noPlayer'));
    return;
  }
  const all = quests.allQuests().reverse(); // свежие сверху
  const { filter } = journalState;

  // фильтры: ширина по подписи, а не поровну — иначе пять кнопок и «отметить на карте» не помещаются
  const fh = MIN_TOUCH - 6;
  const labels = FILTERS.map((f) => tf(`journal.filter.${f}`, { n: all.filter((q) => q.status === f).length }));
  const natural = labels.map((s) => Math.max(MIN_TOUCH, Math.ceil((s.length * FONT_SIZE.body) / 2) + 16));
  const room = r.w - TRACK_W - FILTERS.length * 4;
  const k = Math.min(1, room / natural.reduce((s, w) => s + w, 0));
  let fx = r.x;
  FILTERS.forEach((f, i) => {
    const fw = Math.floor(natural[i]! * k);
    ctx
      .own(
        new TermButton(scene, fx, r.y, fw, fh, labels[i]!, () => {
          journalState.filter = f;
          journalState.scroll = undefined;
          journalState.selected = undefined;
          ctx.redraw();
        }),
      )
      .setSelected(filter === f);
    fx += fw + 4;
  });

  const top = r.y + MIN_TOUCH + 2;
  const bodyH = r.y + r.h - top;
  const listW = Math.floor(r.w * 0.36);
  const card = { x: r.x + listW + 14, y: top, w: r.w - listW - 14, h: bodyH };
  /** Список слева: строка без id (заголовок группы) не выбирается. */
  const buildList = (rows: ListRow[], ids: (string | undefined)[]) => {
    const list = ctx.own(
      new TermList(scene, r.x, top, listW, bodyH, MIN_TOUCH - 4, (i) => {
        if (!ids[i]) return;
        journalState.selected = ids[i];
        ctx.redraw();
      }),
    );
    list.setRows(rows);
    // список пересоздаётся на каждый тап: прокрутка сохраняется, к выбранному мотаем только при первом показе
    const first = journalState.scroll === undefined;
    list.keepScroll(journalState.scroll, (v) => (journalState.scroll = v));
    list.setSelected(journalState.selected ? ids.indexOf(journalState.selected) : -1, first);
    ctx.own(scene.add.rectangle(card.x - 7, top, 1, bodyH, p.dark.num).setOrigin(0.5, 0));
  };
  /** Карточка справа: та же запись после перерисовки остаётся на месте, другая — с начала. */
  const buildCard = (rows: ListRow[]) => {
    const id = journalState.selected;
    if (journalState.card?.id !== id) journalState.card = undefined;
    const list = ctx.own(new TermList(scene, card.x - 6, card.y, card.w + 6, card.h, LINE, () => undefined));
    list.setRows(rows);
    list.keepScroll(journalState.card?.scroll, (v) => (journalState.card = { id, scroll: v }));
  };
  const chars = charsFit(card.w - 16, FONT_SIZE.body);

  if (filter === 'story') {
    const chapters = openChapters(getGame());
    const chapter = chapters.find((c) => c.id === journalState.selected) ?? chapters.at(-1);
    if (!chapter) return;
    journalState.selected = chapter.id;
    buildList(
      // «Глава 5. Пыльная стена» с пометкой «сейчас» в список не влезает — слева только номер и название
      chapters.map((c) => ({ text: c.title.replace(/^\D+/, ''), right: c.current ? t('journal.current') : undefined })),
      chapters.map((c) => c.id),
    );
    buildCard(chapterRows(chapter, nextStep(chapter, all), chars));
    return;
  }
  if (filter === 'guide') {
    const articles = openGuide(getGame());
    const article = articles.find((a) => a.id === journalState.selected) ?? articles[0];
    journalState.selected = article?.id;
    const { rows, ids } = guideList(articles);
    buildList(rows.length ? rows : [{ text: t('journal.empty.guide'), dim: true }], ids);
    if (article) buildCard(articleRows(article, chars));
    return;
  }

  const shown = all.filter((q) => q.status === filter);
  if (!shown.some((q) => q.id === journalState.selected)) journalState.selected = shown[0]?.id;
  const sel = shown.find((q) => q.id === journalState.selected);
  const def = sel ? quests.getQuestDef(sel.id) : undefined;

  // «отметить на карте» — только для активного с известной целью
  const target = sel?.status === 'active' ? quests.questTarget(sel.id) : undefined;
  if (sel && target?.known) {
    const tracked = quests.getTrackedQuest() === sel.id;
    const bw = Math.min(200, r.x + r.w - fx);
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

  const tracked = quests.getTrackedQuest();
  buildList(
    shown.length === 0
      ? [{ text: t(`journal.empty.${filter}`), dim: true }]
      : shown.map((q) => ({
          text: quests.getQuestDef(q.id)?.title ?? q.id,
          right: q.id === tracked ? '◉' : undefined,
          dim: q.status !== 'active',
        })),
    shown.map((q) => q.id),
  );

  if (!sel || !def) {
    if (shown.length > 0) termText(ctx, card.x, card.y, t('journal.select'), { color: p.dim.css });
    return;
  }
  buildCard(questCardRows(sel, def, chars));
}

const wrapped = (s: string, chars: number, o: Partial<ListRow> = {}): ListRow[] =>
  wrapText(s, chars).map((text) => ({ text, ...o }));

/** Заголовок и абзацы через пустую строку. */
export function articleRows(a: OpenArticle, chars: number): ListRow[] {
  const rows = wrapped(a.title.toUpperCase(), chars, { bright: true });
  for (const text of a.texts) rows.push({ text: '' }, ...wrapped(text, chars));
  return rows;
}

/** Глава: пересказ и, если она идёт сейчас, — что делать дальше. */
export function chapterRows(c: OpenChapter, next: string | undefined, chars: number): ListRow[] {
  const rows = articleRows(c, chars);
  if (next) rows.push({ text: '' }, ...wrapped(tf('journal.next', { text: next }), chars, { bright: true }));
  return rows;
}

/** Описание стадии главного задания текущей главы. */
function nextStep(c: OpenChapter, all: readonly QuestState[]): string | undefined {
  const q = c.current ? all.find((x) => x.status === 'active' && isChapterQuest(x.id, c.id)) : undefined;
  const def = q && quests.getQuestDef(q.id);
  return def ? currentStage(q, def)?.description : undefined;
}

/** Список справочника: статьи под заголовками групп (у заголовка нет id). */
export function guideList(articles: readonly OpenGuideArticle[]): { rows: ListRow[]; ids: (string | undefined)[] } {
  const rows: ListRow[] = [];
  const ids: (string | undefined)[] = [];
  for (const group of GUIDE_GROUPS) {
    const own = articles.filter((a) => a.group === group);
    if (own.length === 0) continue;
    rows.push({ text: `— ${t(`journal.guide.${group}`)} —`, dim: true });
    ids.push(undefined);
    for (const a of own) {
      rows.push({ text: a.title });
      ids.push(a.id);
    }
  }
  return { rows, ids };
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
    if (def.summary) {
      rows.push({ text: '' });
      push(tf('journal.why', { text: def.summary }));
    }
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
    if (def.summary) push(tf('journal.about', { text: def.summary }));
    const outcome = q.outcome ? def.outcomes?.[q.outcome]?.title : undefined;
    if (outcome) rows.push({ text: '' });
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
