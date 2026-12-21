/**
 * Перевод определений квестов (spec 10.4). Ручные квесты лежат по-русски в content/quests, английский —
 * оверлеем content/i18n/en/quests.json (формат — docs/i18n.md). Процедурные собирают тексты из
 * `procedural.args` на текущем языке. `getQuestDef` (registry.ts) отдаёт уже переведённое определение.
 *
 * Заметки (эффект `note`) в состоянии квеста хранятся по-русски (как в определении) и переводятся
 * при показе — `questNoteText`, поэтому смена языка не плодит дубли заметок.
 */
import { genderize, getLocale, heroGender, overlayRaw, tc, type HeroGender, type Locale } from '../core/i18n';
import { renderProceduralTexts } from './procedural';
import type { QuestDef } from './types';

interface QuestOverlay {
  title?: string;
  giverName?: string;
  summary?: string;
  stages?: Record<string, { description?: string; objectives?: Record<string, string> }>;
  outcomes?: Record<string, string>;
  locations?: Record<string, string>;
  actors?: Record<string, string>;
  notes?: Record<string, string>;
}

const cache = new WeakMap<QuestDef, { locale: Locale; gender: HeroGender; def: QuestDef }>();
const markers = new WeakMap<QuestDef, boolean>();

/** В тексте квеста есть формы по полу героя `{g:он|она}`. */
const hasGenderForms = (def: QuestDef): boolean => {
  let v = markers.get(def);
  if (v === undefined) markers.set(def, (v = JSON.stringify(def).includes('{g:')));
  return v;
};

function genderizeDeep(o: unknown): void {
  if (typeof o !== 'object' || o === null) return;
  const rec = o as Record<string, unknown>;
  for (const k of Object.keys(rec)) {
    const v = rec[k];
    if (typeof v === 'string') rec[k] = genderize(v);
    else genderizeDeep(v);
  }
}

const pick = (id: string, path: string, ru: string | undefined): string | undefined =>
  ru === undefined ? undefined : tc('quests', id, path, ru);

function applyOverlay(def: QuestDef): QuestDef {
  const out = structuredClone(def);
  const id = def.id;
  const ov = (overlayRaw('quests', id) ?? {}) as QuestOverlay;
  out.title = pick(id, 'title', def.title) ?? out.title;
  if (def.giverName !== undefined)
    out.giverName = ov.giverName ?? (def.giver ? tc('npcs', def.giver, 'name', '') : '') ?? def.giverName;
  if (!out.giverName) out.giverName = def.giverName;
  out.summary = pick(id, 'summary', def.summary);
  if (out.summary === undefined) delete out.summary;
  for (const st of out.stages) {
    const so = ov.stages?.[st.id];
    st.description = so?.description ?? tc('quests', id, `stages.${st.id}.description`, st.description);
    for (const o of st.objectives) o.text = so?.objectives?.[o.id] ?? tc('quests', id, `stages.${st.id}.objectives.${o.id}`, o.text);
  }
  for (const [k, o] of Object.entries(out.outcomes ?? {})) o.title = ov.outcomes?.[k] ?? tc('quests', id, `outcomes.${k}`, o.title);
  for (const [k, l] of Object.entries(out.locations ?? {})) l.name = ov.locations?.[k] ?? tc('quests', id, `locations.${k}`, l.name);
  for (const a of out.actors ?? []) a.name = ov.actors?.[a.id] ?? tc('quests', id, `actors.${a.id}`, a.name);
  return out;
}

/** Определение квеста на текущем языке (кэш на язык; исходный объект не меняется). */
export function localizeQuestDef(def: QuestDef): QuestDef {
  const locale = getLocale();
  if (locale === 'ru' && !def.procedural?.args && !hasGenderForms(def)) return def;
  const gender = heroGender();
  const hit = cache.get(def);
  if (hit && hit.locale === locale && hit.gender === gender) return hit.def;
  const out = def.procedural?.args ? renderProceduralTexts(structuredClone(def)) : locale === 'ru' ? structuredClone(def) : applyOverlay(def);
  genderizeDeep(out);
  cache.set(def, { locale, gender, def: out });
  return out;
}

/** Текст заметки квеста на текущем языке (заметки хранятся по-русски). */
export function questNoteText(questId: string, text: string): string {
  if (getLocale() === 'ru') return genderize(text);
  const notes = (overlayRaw('quests', questId) as QuestOverlay | undefined)?.notes;
  return genderize(notes?.[text] ?? text);
}
