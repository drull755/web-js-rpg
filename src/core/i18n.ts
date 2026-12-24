/**
 * Локализация (spec 10.4): русский (основной, по умолчанию) и английский.
 *
 * - Строки интерфейса: `content/i18n/ru.json` и `content/i18n/en.json` с одинаковыми ключами, `t(key, params)`.
 * - Контент (предметы, черты, враги, NPC, квесты): русский — в исходных JSON, английский — оверлеями
 *   `content/i18n/en/<kind>.json` по id сущности. `localize()` вешает на объект контента геттеры, так что
 *   существующий код, читающий `def.name`, сразу получает текст на текущем языке.
 * - Нет перевода — показывается русский, в dev ещё и `console.warn` один раз на ключ.
 *
 * Как добавлять тексты — docs/i18n.md.
 */
import ru from '../../content/i18n/ru.json';
import { EventBus } from './events';

export type Locale = 'ru' | 'en';
export const LOCALES: readonly Locale[] = ['ru', 'en'];
/** Русский, если сборка не просит иного: у itch.io в `.env.itch` стоит `VITE_DEFAULT_LOCALE=en`. */
export const DEFAULT_LOCALE: Locale = import.meta.env?.VITE_DEFAULT_LOCALE === 'en' ? 'en' : 'ru';

export type StringKey = keyof typeof ru;
export type Params = Record<string, string | number>;

// en.json и оверлеи подключаются glob'ом: отсутствующий файл — не ошибка сборки, а фолбэк на русский.
const enFiles = import.meta.glob('../../content/i18n/en.json', { eager: true, import: 'default' });
const en = (Object.values(enFiles)[0] ?? {}) as Partial<Record<string, string>>;

const overlayFiles = import.meta.glob('../../content/i18n/en/*.json', { eager: true, import: 'default' });
/** kind → id → поля. kind — имя файла оверлея без .json (items, traits, enemies, npcs, quests, …). */
const overlays: Record<string, Record<string, unknown>> = {};
for (const [path, data] of Object.entries(overlayFiles)) {
  const kind = path.replace(/^.*\//, '').replace(/\.json$/, '');
  overlays[kind] = (data ?? {}) as Record<string, unknown>;
}

const STRINGS: Record<Locale, Partial<Record<string, string>>> = { ru: ru as Record<string, string>, en };

// ── Текущий язык ────────────────────────────────────────────────────

const STORAGE_KEY = 'dust.locale';

export const i18nEvents = new EventBus<{ changed: Locale }>();

function storage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

function readStored(): Locale {
  const v = storage()?.getItem(STORAGE_KEY);
  return v === 'en' || v === 'ru' ? v : DEFAULT_LOCALE;
}

let locale: Locale = readStored();

export function getLocale(): Locale {
  return locale;
}

/** Сменить язык: сохраняется в localStorage, слушатели `i18nEvents.changed` перерисовывают сцены. */
export function setLocale(next: Locale): void {
  if (next === locale) return;
  locale = next;
  try {
    storage()?.setItem(STORAGE_KEY, next);
  } catch {
    /* приватный режим — язык просто не запомнится */
  }
  i18nEvents.emit('changed', next);
}

/** Следующий язык по кругу (переключатель в настройках). */
export function nextLocale(l: Locale = locale): Locale {
  return LOCALES[(LOCALES.indexOf(l) + 1) % LOCALES.length] ?? DEFAULT_LOCALE;
}

/** Название языка на нём самом: «РУССКИЙ», «ENGLISH». */
export function localeName(l: Locale): string {
  return l === 'ru' ? 'РУССКИЙ' : 'ENGLISH';
}

// ── Фолбэк и предупреждения ─────────────────────────────────────────

const warned = new Set<string>();

function isDev(): boolean {
  return !!import.meta.env?.DEV;
}

/** Один `console.warn` на ключ в dev (и в тестах) — непереведённое видно в консоли. */
function warnMissing(what: string): void {
  if (!isDev() || warned.has(what)) return;
  warned.add(what);
  console.warn(`[i18n] нет перевода (${locale}): ${what}`);
}

/** Для тестов: сбросить список уже выданных предупреждений. */
export function resetI18nWarnings(): void {
  warned.clear();
}

// ── Плюралы и подстановка ───────────────────────────────────────────

/** Индекс формы: ru — 1 / 2–4 / 5+ (патрон/патрона/патронов), en — one/other. */
export function pluralIndex(n: number, l: Locale = locale): number {
  const a = Math.abs(Math.trunc(n));
  if (l === 'en') return a === 1 ? 0 : 1;
  const m10 = a % 10;
  const m100 = a % 100;
  if (m10 === 1 && m100 !== 11) return 0;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 1;
  return 2;
}

/** Форма слова по числу: `plural(5, ['патрон', 'патрона', 'патронов'])`. Лишних форм нет — берётся последняя. */
export function plural(n: number, forms: readonly string[], l: Locale = locale): string {
  return forms[Math.min(pluralIndex(n, l), forms.length - 1)] ?? '';
}

// ── Пол героя в текстах ─────────────────────────────────────────────

export type HeroGender = 'm' | 'f';
let genderProvider: () => HeroGender = () => 'm';

/** Откуда брать пол героя (регистрирует src/model/game.ts); без игры — мужской. */
export function setGenderProvider(fn: () => HeroGender): void {
  genderProvider = fn;
}

export function heroGender(): HeroGender {
  return genderProvider();
}

const GENDER_FORM = /\{g:([^{}|]*)\|([^{}]*)\}/g;

/**
 * Формы по полу героя: `{g:услышал|услышала}` → первая форма для мужчины, вторая для женщины.
 * Работает во всех строках `t()` и тексте контента (`tc`, `tcList`, квесты, реплики NPC).
 * В ink то же делает функция `g(m, f)` (content/story/common.ink).
 */
export function genderize(s: string, g: HeroGender = genderProvider()): string {
  return s.includes('{g:') ? s.replace(GENDER_FORM, (_m, m: string, f: string) => (g === 'f' ? f : m)) : s;
}

/**
 * Подстановка: `{name}` — значение параметра; `{n:патрон|патрона|патронов}` — форма слова по числу n
 * (для en — `{n:round|rounds}`). Неизвестный параметр остаётся как есть.
 */
export function format(s: string, params?: Params, l: Locale = locale): string {
  s = genderize(s);
  if (!params) return s;
  return s.replace(/\{(\w+)(?::([^{}]*))?\}/g, (m, k: string, forms: string | undefined) => {
    if (!(k in params)) return m;
    const v = params[k] as string | number;
    if (forms === undefined) return String(v);
    return plural(Number(v), forms.split('|'), l);
  });
}

// ── Строки интерфейса ───────────────────────────────────────────────

function lookup(key: string): string | undefined {
  const s = STRINGS[locale][key];
  if (s !== undefined) return s;
  const r = STRINGS.ru[key];
  if (locale !== 'ru' && r !== undefined) warnMissing(key);
  return r;
}

/** Строка интерфейса на текущем языке с подстановкой параметров. */
export function t(key: StringKey, params?: Params): string {
  const s = lookup(key);
  if (s === undefined) {
    warnMissing(key);
    return key;
  }
  return format(s, params);
}

/** То же для ключа, собранного в рантайме (`attr.${id}`). Нет ключа — сам ключ. */
export function tk(key: string, params?: Params): string {
  return t(key as StringKey, params);
}

/** Ключ есть в русском словаре. */
export function hasKey(key: string): key is StringKey {
  return key in ru;
}

/** Все ключи словаря языка (тесты полноты). */
export function stringKeys(l: Locale): string[] {
  return Object.keys(STRINGS[l]);
}

/**
 * Таблица строк, читающая перевод при каждом обращении: `T.title` → `t('prefix.title')`.
 * Так старые объекты-словари (`MAP_STRINGS.noPath`) переводятся без правки мест использования.
 */
export function tTable<K extends string>(prefix: string, keys: readonly K[]): Readonly<Record<K, string>> {
  const out = {} as Record<K, string>;
  for (const k of keys) Object.defineProperty(out, k, { get: () => tk(`${prefix}.${k}`), enumerable: true });
  return out;
}

/**
 * Словарь «значение → ключ строки», читающий перевод при обращении: `tRecord({ [Ground.Sand]: 'map.ground.sand' })`.
 * Для таблиц с ключами-enum'ами (биомы, типы клеток, статусы).
 */
export function tRecord<K extends PropertyKey>(keys: Record<K, StringKey>): Readonly<Record<K, string>> {
  const out = {} as Record<K, string>;
  for (const k of Object.keys(keys) as K[]) Object.defineProperty(out, k, { get: () => t(keys[k]), enumerable: true });
  return out;
}

// ── Контент: оверлеи ────────────────────────────────────────────────

/** Виды контента с оверлеями: имя файла в content/i18n/en/. */
export type ContentKind = 'items' | 'traits' | 'enemies' | 'npcs' | 'quests' | 'perks' | 'locations' | (string & {});

function getPath(obj: unknown, path: string): unknown {
  let cur = obj;
  for (const part of path.split('.')) {
    if (typeof cur !== 'object' || cur === null) return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

/** Сырые данные оверлея (kind, id) на текущем языке; для ru — undefined. */
export function overlayOf(kind: ContentKind, id: string): Record<string, unknown> | undefined {
  if (locale === 'ru') return undefined;
  return overlays[kind]?.[id] as Record<string, unknown> | undefined;
}

/** Есть ли английский оверлей вида kind (для тестов полноты). */
export function overlayIds(kind: ContentKind): string[] {
  return Object.keys(overlays[kind] ?? {});
}

/** Значение из оверлея целиком (тесты). */
export function overlayRaw(kind: ContentKind, id: string): unknown {
  return overlays[kind]?.[id];
}

/**
 * Текст поля контента на текущем языке: `tc('items', 'stim', 'name', 'Стимулятор')`.
 * Поле — путь через точку (`naturalAttack.name`). Нет перевода — fallback (русский) и предупреждение.
 */
export function tc(kind: ContentKind, id: string, field: string, fallback: string): string {
  if (locale === 'ru') return genderize(fallback);
  const v = getPath(overlays[kind]?.[id], field);
  if (typeof v === 'string' && v) return genderize(v);
  if (fallback) warnMissing(`${kind}:${id}.${field}`);
  return genderize(fallback);
}

/** Список строк (реплики NPC): перевод берётся, только если в нём столько же строк. */
export function tcList(kind: ContentKind, id: string, field: string, fallback: readonly string[]): readonly string[] {
  if (locale === 'ru') return fallback.map((s) => genderize(s));
  const v = getPath(overlays[kind]?.[id], field);
  if (Array.isArray(v) && v.length === fallback.length && v.every((x) => typeof x === 'string')) return (v as string[]).map((s) => genderize(s));
  if (fallback.length) warnMissing(`${kind}:${id}.${field}`);
  return fallback.map((s) => genderize(s));
}

const ruBases = new WeakMap<object, Record<string, () => unknown>>();

/** Исходный (русский) текст поля объекта, переведённого `localize`; у обычного объекта — само поле. */
export function ruText(obj: object, field: string): string {
  const parts = field.split('.');
  const leaf = parts.pop() as string;
  const parent = (parts.length ? getPath(obj, parts.join('.')) : obj) as object | undefined;
  if (!parent) return '';
  const get = ruBases.get(parent)?.[leaf];
  return String(get ? get() : (parent as Record<string, unknown>)[leaf] ?? '');
}

/**
 * Перевести объект контента на месте: поля `fields` (пути через точку) становятся геттерами, которые
 * отдают текст текущего языка; русский остаётся исходным значением. Запись в поле меняет русский текст.
 * Вызывается один раз при загрузке контента. Возвращает тот же объект.
 */
export function localize<T extends object>(kind: ContentKind, id: string, obj: T, fields: readonly string[]): T {
  for (const path of fields) {
    const parts = path.split('.');
    const leaf = parts.pop() as string;
    const parent = parts.length ? getPath(obj, parts.join('.')) : obj;
    if (typeof parent !== 'object' || parent === null) continue;
    const desc = Object.getOwnPropertyDescriptor(parent, leaf);
    if (!desc || !('value' in desc)) continue; // поля нет или уже переведено
    let base = desc.value as unknown;
    if (typeof base !== 'string' && !Array.isArray(base)) continue;
    const bases = ruBases.get(parent) ?? {};
    ruBases.set(parent, bases);
    bases[leaf] = () => base;
    Object.defineProperty(parent, leaf, {
      get: () => (Array.isArray(base) ? tcList(kind, id, path, base as string[]) : tc(kind, id, path, base as string)),
      set: (v: unknown) => {
        base = v;
      },
      enumerable: true,
      configurable: true,
    });
  }
  return obj;
}
