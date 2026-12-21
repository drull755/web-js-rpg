/**
 * Реестр определений квестов: ручные из content/quests/*.json (Vite glob, eager — работает и в Vitest),
 * плюс зарегистрированные в рантайме (процедурные). Принятые процедурные квесты сохраняются во флагах
 * игры (`qdef_<id>` — JSON-строка), чтобы пережить сохранение и загрузку.
 */
import { getGame, hasGame } from '../model/game';
import { localizeQuestDef } from './i18n';
import type { QuestDef } from './types';

const files = import.meta.glob('../../content/quests/*.json', { eager: true, import: 'default' });

const manual = new Map<string, QuestDef>();
for (const [path, data] of Object.entries(files)) {
  const list = Array.isArray(data) ? data : [data];
  for (const def of list as QuestDef[]) {
    if (!def || typeof def.id !== 'string') throw new Error(`${path}: квест без id`);
    if (manual.has(def.id)) throw new Error(`${path}: повтор id квеста «${def.id}»`);
    manual.set(def.id, def);
  }
}

const runtime = new Map<string, QuestDef>();

/** Префикс флага, в котором хранится определение процедурного квеста. */
export const QDEF_FLAG = 'qdef_';

export function registerQuestDef(def: QuestDef): void {
  if (manual.has(def.id)) throw new Error(`registerQuestDef: id «${def.id}» занят ручным квестом`);
  runtime.set(def.id, def);
}

/** Сохранить определение в состоянии игры (для процедурных при принятии). */
export function persistQuestDef(def: QuestDef): void {
  if (manual.has(def.id) || !hasGame()) return;
  getGame().flags[QDEF_FLAG + def.id] = JSON.stringify(def);
}

/** Определение квеста на текущем языке (см. src/quests/i18n.ts). */
export function getQuestDef(id: string): QuestDef | undefined {
  const d = rawQuestDef(id);
  return d ? localizeQuestDef(d) : undefined;
}

/** Исходное определение (русский текст, как в content/quests или в сохранении). */
export function rawQuestDef(id: string): QuestDef | undefined {
  const d = manual.get(id) ?? runtime.get(id);
  if (d) return d;
  if (!hasGame()) return undefined;
  const raw = getGame().flags[QDEF_FLAG + id];
  if (typeof raw !== 'string') return undefined;
  try {
    const def = JSON.parse(raw) as QuestDef;
    runtime.set(id, def);
    return def;
  } catch {
    return undefined;
  }
}

export function manualQuestDefs(): QuestDef[] {
  return [...manual.values()];
}

/** Для тестов: забыть рантайм-определения. */
export function resetRuntimeDefs(): void {
  runtime.clear();
}
