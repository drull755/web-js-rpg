/**
 * Летопись: пересказ пройденного сюжета по главам и справочник «Кто и что» (вкладка «ЖУРН»). Без Phaser.
 *
 * Тексты — `content/chronicle/{chapters,guide}.json`, перевод — `content/i18n/en/chronicle.json` по id.
 * Абзац открывается, когда выполнено его условие `when` (синтаксис `evalFlagExpr`): к флагам игры добавлены
 * `quest.<id>` — статус задания. Ничего не хранится отдельно, поэтому летопись работает и на старых сохранениях.
 */
import chaptersRaw from '../../content/chronicle/chapters.json';
import guideRaw from '../../content/chronicle/guide.json';
import { genderize, tc } from '../core/i18n';
import type { GameState } from '../model/gameState';
import { evalFlagExpr } from '../worldgen/spawn';

export interface ChronicleEntry {
  id: string;
  /** Нет условия — открыт вместе с главой. */
  when?: string;
  text: string;
}
export interface ChapterDef {
  id: string;
  when?: string;
  title: string;
  entries: ChronicleEntry[];
}
export const GUIDE_GROUPS = ['main', 'people', 'factions', 'places'] as const;
export type GuideGroup = (typeof GUIDE_GROUPS)[number];
/** Статья видна, как только открыт хотя бы один её абзац. */
export interface GuideDef {
  id: string;
  group: GuideGroup;
  title: string;
  entries: ChronicleEntry[];
}

export const CHAPTERS = chaptersRaw as readonly ChapterDef[];
export const GUIDE = guideRaw as readonly GuideDef[];

export interface OpenArticle {
  id: string;
  title: string;
  /** Открытые абзацы на текущем языке. */
  texts: string[];
}
export interface OpenChapter extends OpenArticle {
  /** Последняя открытая глава, пока финал не выбран. */
  current: boolean;
}
export interface OpenGuideArticle extends OpenArticle {
  group: GuideGroup;
}

type ChronicleState = Pick<GameState, 'flags' | 'quests'>;
type Flags = Readonly<Record<string, unknown>>;

function contextFlags(g: ChronicleState): Flags {
  const out: Record<string, unknown> = { ...g.flags };
  for (const q of g.quests) out[`quest.${q.id}`] = q.status;
  return out;
}

const holds = (when: string | undefined, flags: Flags) => !when || evalFlagExpr(when, flags);

const openTexts = (entries: readonly ChronicleEntry[], flags: Flags): string[] =>
  entries.filter((e) => holds(e.when, flags)).map((e) => genderize(tc('chronicle', e.id, 'text', e.text)));

/** Открытые главы по порядку. */
export function openChapters(g: ChronicleState): OpenChapter[] {
  const flags = contextFlags(g);
  const open = CHAPTERS.filter((c) => holds(c.when, flags));
  return open.map((c, i) => ({
    id: c.id,
    title: tc('chronicle', c.id, 'title', c.title),
    texts: openTexts(c.entries, flags),
    current: i === open.length - 1 && !flags['ending'],
  }));
}

/** Открытые статьи справочника, сгруппированные в порядке `GUIDE_GROUPS`. */
export function openGuide(g: ChronicleState): OpenGuideArticle[] {
  const flags = contextFlags(g);
  return GUIDE_GROUPS.flatMap((group) => GUIDE.filter((a) => a.group === group))
    .map((a) => ({ id: a.id, group: a.group, title: tc('chronicle', a.id, 'title', a.title), texts: openTexts(a.entries, flags) }))
    .filter((a) => a.texts.length > 0);
}

/** Главное задание главы: `main_01_signal` … — глава 1, `ch3_main_hook` — глава 3. */
export function isChapterQuest(questId: string, chapterId: string): boolean {
  return chapterId === 'ch1' ? /^main_\d/.test(questId) : questId.startsWith(`${chapterId}_main_`);
}
