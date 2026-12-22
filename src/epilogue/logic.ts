/**
 * Эпилог: какие карточки показать и в каком порядке. Без Phaser — проверяется в тестах.
 *
 * Данные — `content/epilogue/cards.json` (формат: docs/story/epilogue.md). Условие `when` — выражение над
 * флагами в синтаксисе `zoneTables` (`evalFlagExpr` из worldgen/spawn.ts). К флагам игры добавлены
 * `gender` (`m`/`f`) и `ending_<значение>` (на случай, если ink не поставил булев дубль).
 */
import { evalFlagExpr } from '../worldgen/spawn';

export const ENDINGS = ['new_air', 'silence', 'operator', 'iron', 'free_choir'] as const;
export type Ending = (typeof ENDINGS)[number];
export type EpilogueGender = 'm' | 'f';

/** Эпилог показан до конца (или пропущен до итогов и выход в меню): флаг ставит экран. */
export const EPILOGUE_DONE_FLAG = 'epilogue_done';

export interface EpilogueCardDef {
  id: string;
  /** Порядок показа (по возрастанию); при равных — по id. */
  order: number;
  /** Показывать только при этих значениях флага `ending`; нет поля — при любом. */
  ending?: string[];
  /** Дополнительное условие над флагами (`ending_variant = elder AND ch8_nata = awake`). */
  when?: string;
  /** Только для героя (`m`) или героини (`f`). */
  gender?: EpilogueGender;
  title: string;
  text: string;
}

type Flags = Readonly<Record<string, unknown>>;

/** Значение `ending`, если финал выбран: строка или `true` (тогда — пустая строка «неизвестный»). */
export function endingOf(flags: Flags): string | undefined {
  const v = flags['ending'];
  if (typeof v === 'string' && v) return v;
  return undefined;
}

/** Нужно ли показывать эпилог: финал выбран, а экран ещё не отработал. */
export function epilogueDue(flags: Flags): boolean {
  return endingOf(flags) !== undefined && !flags[EPILOGUE_DONE_FLAG];
}

/** Запускать ли экран сейчас: эпилог положен, диалог закрыт, экран не открыт. */
export function shouldLaunch(flags: Flags, state: { dialogueOpen: boolean; epilogueOpen: boolean }): boolean {
  return epilogueDue(flags) && !state.dialogueOpen && !state.epilogueOpen;
}

/** `gender == "f"` из библии → `gender = f`: выражения пишут и так, и так. */
function normalizeWhen(expr: string): string {
  return expr.replace(/==/g, '=').replace(/"([^"]*)"/g, '$1');
}

function contextFlags(flags: Flags, gender: EpilogueGender): Flags {
  const out: Record<string, unknown> = { ...flags, gender };
  const e = endingOf(flags);
  if (e && out[`ending_${e}`] === undefined) out[`ending_${e}`] = true;
  return out;
}

/** Подходит ли карточка под флаги и пол. */
export function cardMatches(card: EpilogueCardDef, flags: Flags, gender: EpilogueGender): boolean {
  const e = endingOf(flags);
  if (card.ending && card.ending.length > 0 && (e === undefined || !card.ending.includes(e))) return false;
  if (card.gender && card.gender !== gender) return false;
  if (card.when && !evalFlagExpr(normalizeWhen(card.when), contextFlags(flags, gender))) return false;
  return true;
}

/** Карточки эпилога для финала `ending` (+ `ending_variant`, `ending_variant2`), в порядке показа. Без финала — пусто. */
export function selectCards(cards: readonly EpilogueCardDef[], flags: Flags, gender: EpilogueGender): EpilogueCardDef[] {
  if (endingOf(flags) === undefined) return [];
  return cards
    .filter((c) => cardMatches(c, flags, gender))
    .sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Проверка формата cards.json (тесты и разбор): ошибки по-русски, пусто — всё в порядке. */
export function validateCards(raw: unknown): string[] {
  if (!Array.isArray(raw)) return ['cards.json: ожидается массив'];
  const errs: string[] = [];
  const seen = new Set<string>();
  raw.forEach((c, i) => {
    const o = (c ?? {}) as Record<string, unknown>;
    const at = `[${i}] ${String(o.id ?? '?')}`;
    if (typeof o.id !== 'string' || !o.id) errs.push(`${at}: нет id`);
    else if (seen.has(o.id)) errs.push(`${at}: id повторяется`);
    else seen.add(o.id);
    if (typeof o.order !== 'number') errs.push(`${at}: order — число`);
    if (typeof o.title !== 'string' || !o.title) errs.push(`${at}: нет title`);
    if (typeof o.text !== 'string' || !o.text) errs.push(`${at}: нет text`);
    if (o.ending !== undefined && (!Array.isArray(o.ending) || o.ending.some((e) => !(ENDINGS as readonly string[]).includes(String(e))))) {
      errs.push(`${at}: ending — список из ${ENDINGS.join(', ')}`);
    }
    if (o.when !== undefined && typeof o.when !== 'string') errs.push(`${at}: when — строка`);
    if (o.gender !== undefined && o.gender !== 'm' && o.gender !== 'f') errs.push(`${at}: gender — "m" или "f"`);
  });
  return errs;
}

// ── Итоги прохождения ───────────────────────────────────────────────

export interface EpilogueSummary {
  name: string;
  level: number;
  days: number;
  fights: number;
  kills: number;
  quests: number;
}

interface SummarySource {
  time: { day: number };
  player: { character: { name: string; level: number } };
  quests: readonly { status: string }[];
  stats: { fights: number; kills: number; daysSurvived: number };
}

export function buildSummary(g: SummarySource): EpilogueSummary {
  return {
    name: g.player.character.name,
    level: g.player.character.level,
    // daysSurvived растёт от advanceTime; без него (старые сохранения) — номер текущего дня
    days: Math.max(g.stats.daysSurvived, 0) || g.time.day,
    fights: g.stats.fights,
    kills: g.stats.kills,
    quests: g.quests.filter((q) => q.status === 'completed' || q.status === 'done').length,
  };
}

// ── Страницы ────────────────────────────────────────────────────────

export interface EpiloguePage {
  card: number;
  title: string;
  lines: string[];
  /** Номер страницы внутри карточки и их число (для «1/2»). */
  part: number;
  parts: number;
}

/** Разбить строки карточки на страницы по `perPage` строк. */
export function paginate(card: number, title: string, lines: readonly string[], perPage: number): EpiloguePage[] {
  const n = Math.max(1, Math.floor(perPage));
  const parts = Math.max(1, Math.ceil(lines.length / n));
  return Array.from({ length: parts }, (_, part) => ({ card, title, lines: lines.slice(part * n, part * n + n), part, parts }));
}
