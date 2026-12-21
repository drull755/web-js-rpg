/**
 * Названия локаций на текущем языке. В GameState (и в сохранениях) названия лежат по-русски — так их
 * генерирует src/world/generate.ts, — а переводятся при показе:
 *   1. по таблице `content/i18n/en/locations.json` (names: русское → английское),
 *      с хвостом-номером для повторов («Сухое озеро 2» → «Dry Lake 2»);
 *   2. квестовая локация — из оверлея квеста (`content/i18n/en/quests.json` → locations[id]).
 *      Таблица идёт первой: квест может звать уже существующую локацию по-своему (q_water_pump
 *      зовёт старт «Колодцем», а в мире он «Пустошь у Колодца»);
 *   3. иначе — как есть (и предупреждение в dev).
 */
import { getLocale, overlayIds, overlayRaw, ruText, t, tc, type StringKey } from '../core/i18n';
import { allEnemyDefs } from '../rules/combat/enemies';

function questLocationName(id: string): string | undefined {
  for (const qid of overlayIds('quests')) {
    const q = overlayRaw('quests', qid) as { locations?: Record<string, string> } | undefined;
    const n = q?.locations?.[id];
    if (typeof n === 'string' && n) return n;
  }
  return undefined;
}

function tableName(name: string): string | undefined {
  const names = (overlayRaw('locations', 'names') ?? {}) as Record<string, string>;
  const direct = names[name];
  if (direct) return direct;
  const m = /^(.*) (\d+)$/.exec(name);
  const base = m?.[1] !== undefined ? names[m[1]] : undefined;
  return base && m ? `${base} ${m[2]}` : undefined;
}

/** Название локации (или любой строки-названия из мира/сохранения) на текущем языке. */
export function locName(loc: { id?: string; name: string }): string {
  if (getLocale() === 'ru') return loc.name;
  return tableName(loc.name) || (loc.id && questLocationName(loc.id)) || tc('locations', 'names', loc.name, loc.name);
}

/** Все русские названия из таблицы генератора — для теста полноты. */
export function locationNameKeys(): string[] {
  return Object.keys((overlayRaw('locations', 'names') ?? {}) as Record<string, string>);
}

/** Русские имена контейнеров генератора (src/worldgen/containers.ts, работает в воркере — всегда по-русски). */
const CONTAINER_KEYS: Record<string, StringKey> = {
  Ящик: 'cont.name.crate',
  Бочка: 'cont.name.barrel',
  Останки: 'cont.name.remains',
  'Остов машины': 'cont.name.car',
};

/** Имя контейнера на текущем языке: генераторные — по таблице, «Труп: X» — с переводом имени врага. */
export function containerName(name: string): string {
  if (getLocale() === 'ru') return name;
  const key = CONTAINER_KEYS[name];
  if (key) return t(key);
  const m = /^Труп: (.*)$/.exec(name);
  if (m?.[1] !== undefined) return t('combat.corpse', { name: enemyName(m[1]) });
  return name;
}

/** Имя врага, записанное по-русски (труп из старого боя) → текущий язык. */
function enemyName(ru: string): string {
  return allEnemyDefs().find((d) => ruText(d, 'name') === ru)?.name ?? ru;
}
