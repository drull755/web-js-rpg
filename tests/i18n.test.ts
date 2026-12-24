/**
 * Локализация (docs/i18n.md): полнота en.json и оверлеев контента, плюралы, фолбэк, перевод на лету,
 * английская сборка ink и покрытие шрифтом. Если тест «нет перевода» упал — допереведите перечисленное
 * или (временно, осознанно) внесите id в UNTRANSLATED ниже.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import ru from '../content/i18n/ru.json';
import en from '../content/i18n/en.json';
import mainStory from '../content/story/main.ink';
import mainStoryEn, { fallbacks as inkFallbacks } from '../content/story/main.ink?locale=en';
import {
  format,
  getLocale,
  overlayRaw,
  plural,
  pluralIndex,
  resetI18nWarnings,
  ruText,
  setLocale,
  t,
  tc,
  tk,
} from '../src/core/i18n';
import { allItemDefs, allTraits, getItemDef } from '../src/model/content';
import { allPerks } from '../src/model/perks';
import { allEnemyDefs } from '../src/rules/combat/enemies';
import { allNpcDefs } from '../src/npcs/content';
import { handmadeMapIds, loadHandmade } from '../src/maps/handmade';
import { manualQuestDefs } from '../src/quests/registry';
import { localizeQuestDef, questNoteText } from '../src/quests/i18n';
import { PEOPLE_COUNT } from '../src/quests/procedural';
import { NAMES, START_NAME } from '../src/world/generate';
import { HUB_NAME, STORY_LOCATIONS } from '../src/world/story';
import { containerName, locName } from '../src/world/names';

/**
 * Явные исключения: контент, который ещё не переведён (например, добавлен M6 после прохода перевода).
 * Ключ — вид (items, traits, enemies, npcs, perks, quests, ink), значение — id (для ink — путь файла).
 */
const UNTRANSLATED: Record<string, readonly string[]> = {};

const CYR = /[А-Яа-яЁё]/;

afterEach(() => {
  setLocale('ru');
  vi.restoreAllMocks();
});

/** «В en нет перевода» — понятный перечень для падения. */
function expectNone(kind: string, missing: string[]): void {
  const allowed = new Set(UNTRANSLATED[kind] ?? []);
  const left = missing.filter((m) => !allowed.has(m.split(/[.:]/)[0] ?? m));
  expect(left, `нет английского перевода (${kind}):\n  ${left.join('\n  ')}`).toEqual([]);
}

// ── Словари интерфейса ──────────────────────────────────────────────

describe('ru.json / en.json', () => {
  const ruKeys = Object.keys(ru);
  const enKeys = Object.keys(en);

  it('у en есть все ключи ru и наоборот', () => {
    expect(ruKeys.filter((k) => !(k in en)), 'нет в en.json').toEqual([]);
    expect(enKeys.filter((k) => !(k in ru)), 'лишние в en.json').toEqual([]);
  });

  it('подстановки совпадают, кириллицы в en нет', () => {
    const names = (s: string) => [...new Set([...s.matchAll(/\{(\w+)(?::[^{}]*)?\}/g)].map((m) => m[1]))].sort();
    const bad: string[] = [];
    for (const k of ruKeys) {
      const r = (ru as Record<string, string>)[k] ?? '';
      const e = (en as Record<string, string>)[k] ?? '';
      if (names(r).join() !== names(e).join()) bad.push(`${k}: ${names(r)} ≠ ${names(e)}`);
      if (CYR.test(e)) bad.push(`${k}: кириллица в en`);
    }
    expect(bad).toEqual([]);
  });

  it('плюральные формы: ru — 3, en — 2', () => {
    const bad: string[] = [];
    const forms = (s: string) => [...s.matchAll(/\{\w+:([^{}]*)\}/g)].map((m) => (m[1] ?? '').split('|').length);
    for (const k of ruKeys) {
      if (forms((ru as Record<string, string>)[k] ?? '').some((n) => n !== 3)) bad.push(`ru ${k}`);
      if (forms((en as Record<string, string>)[k] ?? '').some((n) => n !== 2)) bad.push(`en ${k}`);
    }
    expect(bad).toEqual([]);
  });

  it('имена процедурных квестов: одинаковое число на обоих языках', () => {
    expect(t('quest.proc.people').split('|')).toHaveLength(PEOPLE_COUNT);
    setLocale('en');
    expect(t('quest.proc.people').split('|')).toHaveLength(PEOPLE_COUNT);
  });
});

// ── t(), плюралы, фолбэк ────────────────────────────────────────────

describe('t()', () => {
  it('по умолчанию русский, переключается на английский', () => {
    expect(getLocale()).toBe('ru');
    expect(t('term.newGame')).toBe('НОВАЯ ИГРА');
    setLocale('en');
    expect(t('term.newGame')).toBe((en as Record<string, string>)['term.newGame']);
    expect(t('term.newGame')).not.toMatch(CYR);
  });

  it('подставляет параметры', () => {
    expect(t('inv.money', { n: 12 })).toBe('ЖЕТОНЫ: 12');
    expect(format('{a} и {b}', { a: 1 })).toBe('1 и {b}');
  });

  it('плюралы ru: 1 / 2–4 / 5+ и 11–14', () => {
    const f = ['патрон', 'патрона', 'патронов'];
    expect([1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 101, 111].map((n) => plural(n, f, 'ru'))).toEqual([
      'патрон', 'патрона', 'патрона', 'патронов', 'патронов', 'патронов', 'патронов', 'патрон', 'патрона', 'патронов', 'патрон', 'патронов',
    ]);
    expect(format('{n} {n:патрон|патрона|патронов}', { n: 3 }, 'ru')).toBe('3 патрона');
  });

  it('плюралы en: one / other', () => {
    expect([0, 1, 2, 21].map((n) => pluralIndex(n, 'en'))).toEqual([1, 0, 1, 1]);
    expect(format('{n} {n:round|rounds}', { n: 1 }, 'en')).toBe('1 round');
    expect(format('{n} {n:round|rounds}', { n: 5 }, 'en')).toBe('5 rounds');
  });

  it('нет перевода — русский и одно предупреждение на ключ', () => {
    resetI18nWarnings();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    setLocale('en');
    expect(tc('items', '__no_such_item', 'name', 'Штуковина')).toBe('Штуковина');
    expect(tc('items', '__no_such_item', 'name', 'Штуковина')).toBe('Штуковина');
    expect(tk('no.such.key')).toBe('no.such.key');
    expect(warn).toHaveBeenCalledTimes(2);
  });
});

// ── Контент: оверлеи ────────────────────────────────────────────────

describe('оверлеи контента', () => {
  it('предметы: name, description, text', () => {
    const miss: string[] = [];
    for (const d of allItemDefs()) {
      const o = overlayRaw('items', d.id) as Record<string, string> | undefined;
      for (const f of ['name', 'description', 'text'] as const) {
        const ruVal = ruText(d, f);
        if (ruVal && !o?.[f]) miss.push(`${d.id}.${f}`);
      }
    }
    expectNone('items', miss);
  });

  it('черты и перки: name, description', () => {
    const check = (kind: string, defs: readonly object[]) => {
      const miss: string[] = [];
      for (const d of defs as { id: string }[]) {
        const o = overlayRaw(kind, d.id) as Record<string, string> | undefined;
        for (const f of ['name', 'description']) if (ruText(d, f) && !o?.[f]) miss.push(`${d.id}.${f}`);
      }
      expectNone(kind, miss);
    };
    check('traits', allTraits());
    check('perks', allPerks());
  });

  it('враги: name, naturalAttack.name', () => {
    const miss: string[] = [];
    for (const d of allEnemyDefs()) {
      const o = overlayRaw('enemies', d.id) as { name?: string; naturalAttack?: { name?: string } } | undefined;
      if (!o?.name) miss.push(`${d.id}.name`);
      if (d.naturalAttack && !o?.naturalAttack?.name) miss.push(`${d.id}.naturalAttack.name`);
    }
    expectNone('enemies', miss);
  });

  it('NPC: name, title, lines (столько же строк)', () => {
    const miss: string[] = [];
    for (const d of allNpcDefs()) {
      const o = overlayRaw('npcs', d.id) as { name?: string; title?: string; lines?: string[] } | undefined;
      if (!o?.name) miss.push(`${d.id}.name`);
      if (ruText(d, 'title') && !o?.title) miss.push(`${d.id}.title`);
      const lines = d.lines ?? [];
      if (lines.length && o?.lines?.length !== lines.length) miss.push(`${d.id}.lines`);
    }
    expectNone('npcs', miss);
  });

  it('квесты: заголовки, стадии, цели, исходы, локации, актёры, заметки', () => {
    const miss: string[] = [];
    for (const def of manualQuestDefs()) {
      const o = (overlayRaw('quests', def.id) ?? {}) as {
        title?: string; summary?: string; giverName?: string;
        stages?: Record<string, { description?: string; objectives?: Record<string, string> }>;
        outcomes?: Record<string, string>; locations?: Record<string, string>; actors?: Record<string, string>;
        notes?: Record<string, string>;
      };
      const id = def.id;
      if (!o.title) miss.push(`${id}.title`);
      if (def.summary && !o.summary) miss.push(`${id}.summary`);
      for (const st of def.stages) {
        if (!o.stages?.[st.id]?.description) miss.push(`${id}.stages.${st.id}`);
        for (const ob of st.objectives) if (!o.stages?.[st.id]?.objectives?.[ob.id]) miss.push(`${id}.stages.${st.id}.${ob.id}`);
      }
      for (const k of Object.keys(def.outcomes ?? {})) if (!o.outcomes?.[k]) miss.push(`${id}.outcomes.${k}`);
      for (const k of Object.keys(def.locations ?? {})) if (!o.locations?.[k]) miss.push(`${id}.locations.${k}`);
      for (const a of def.actors ?? []) if (!o.actors?.[a.id]) miss.push(`${id}.actors.${a.id}`);
      const notes: string[] = [];
      JSON.stringify(def, (_k, v: unknown) => {
        const n = v as { type?: string; text?: string };
        if (n && n.type === 'note' && typeof n.text === 'string') notes.push(n.text);
        return v;
      });
      for (const n of notes) if (!o.notes?.[n]) miss.push(`${id}.notes: ${n.slice(0, 30)}`);
    }
    expectNone('quests', miss);
  });

  it('объект контента переводится на лету, русский остаётся исходным', () => {
    const d = getItemDef(allItemDefs()[0]!.id);
    const ruName = d.name;
    setLocale('en');
    expect(d.name).not.toBe(ruName);
    expect(d.name).not.toMatch(CYR);
    expect(ruText(d, 'name')).toBe(ruName);
    expect({ ...d }.name).toBe(d.name);
    setLocale('ru');
    expect(d.name).toBe(ruName);
  });

  it('квест переводится целиком, заметки — при показе', () => {
    setLocale('en');
    for (const def of manualQuestDefs()) {
      const l = localizeQuestDef(def);
      const texts = [l.title, l.summary ?? '', ...l.stages.flatMap((s) => [s.description, ...s.objectives.map((o) => o.text)])];
      expect(texts.filter((x) => CYR.test(x)), def.id).toEqual([]);
    }
    const withNote = manualQuestDefs().find((d) => JSON.stringify(d).includes('"note"'));
    if (withNote) {
      const m = /"type":"note","text":"([^"]+)"/.exec(JSON.stringify(withNote));
      if (m?.[1]) expect(questNoteText(withNote.id, m[1])).not.toMatch(CYR);
    }
  });
});

// ── Мир ─────────────────────────────────────────────────────────────

describe('названия мира', () => {
  it('все названия генератора, сюжета и встреч переведены', () => {
    setLocale('en');
    const all = [...Object.values(NAMES).flat(), START_NAME, HUB_NAME, ...STORY_LOCATIONS.map((s) => s.name), 'Засада', 'Стоянка торговца', 'Пустошь'];
    expectNone('locations', all.filter((n) => CYR.test(locName({ name: n }))));
    expect(locName({ name: `${NAMES.wasteland[0]} 2` })).toMatch(/ 2$/);
    expect(locName({ name: `${NAMES.wasteland[0]} 2` })).not.toMatch(CYR);
    // q_water_pump зовёт старт «Колодцем» (locations.start), но в мире у него своё название.
    expect(locName({ id: 'start', name: START_NAME })).toBe('Wasteland by the Well');
  });

  it('вывески ручных карт переведены', () => {
    const signs = handmadeMapIds().flatMap((id) => loadHandmade(id).signs.map((s) => ({ id: `${id}: ${s.text}`, en: s.en })));
    expect(signs.length).toBeGreaterThan(0);
    expectNone('вывески', signs.filter((s) => !s.en || CYR.test(s.en)).map((s) => s.id));
  });

  it('контейнеры и трупы', () => {
    setLocale('en');
    expect(containerName('Ящик')).not.toMatch(CYR);
    const enemy = allEnemyDefs()[0]!;
    expect(containerName(`Труп: ${ruText(enemy, 'name')}`)).toBe(t('combat.corpse', { name: enemy.name }));
  });
});

// ── Ink ─────────────────────────────────────────────────────────────

/** Имена узлов и стежков скомпилированной истории (до двух уровней). */
function inkNames(json: Record<string, unknown>): string[] {
  const out: string[] = [];
  const named = (arr: unknown): Record<string, unknown> => {
    const last = Array.isArray(arr) ? arr[arr.length - 1] : undefined;
    return last && typeof last === 'object' && !Array.isArray(last) ? (last as Record<string, unknown>) : {};
  };
  for (const [knot, body] of Object.entries(named(json.root))) {
    if (knot.startsWith('#')) continue;
    out.push(knot);
    for (const stitch of Object.keys(named(body))) if (!stitch.startsWith('#')) out.push(`${knot}.${stitch}`);
  }
  return out.sort();
}

describe('ink на английском', () => {
  it('собирается и совпадает с русской историей по узлам и переменным', () => {
    expect(inkNames(mainStoryEn)).toEqual(inkNames(mainStory));
    const vars = (j: Record<string, unknown>) => Object.keys(((j.root as unknown[]).at(-1) as Record<string, unknown>)['global decl'] ?? {});
    expect(vars(mainStoryEn)).toEqual(vars(mainStory));
  });

  it('у всех файлов с текстом есть зеркало в content/story/en/', () => {
    expectNone('ink', [...inkFallbacks]);
  });
});

// ── Шрифт ───────────────────────────────────────────────────────────

interface NodeFs {
  readFileSync(p: string, enc?: 'utf8'): string & { buffer: ArrayBuffer; byteOffset: number; byteLength: number };
  readdirSync(p: string, opts?: { recursive: boolean }): string[];
}
interface NodeZlib {
  brotliDecompressSync(b: Uint8Array): Uint8Array;
}
const fsName = 'node:fs';
const zlibName = 'node:zlib';

/** Кодовые точки шрифта из cmap (WOFF2: заголовок, каталог таблиц, brotli). */
async function fontCodepoints(): Promise<Set<number>> {
  const fs = (await import(/* @vite-ignore */ fsName)) as NodeFs;
  const zlib = (await import(/* @vite-ignore */ zlibName)) as NodeZlib;
  const raw = fs.readFileSync(new URL('../public/assets/fonts/unifont-18.0.02-subset.woff2', import.meta.url).pathname);
  const b = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const numTables = dv.getUint16(12);
  const compressed = dv.getUint32(20);
  let p = 48;
  const b128 = (): number => {
    let a = 0;
    for (let i = 0; i < 5; i++) {
      const d = b[p++] ?? 0;
      a = a * 128 + (d & 127);
      if (!(d & 128)) return a;
    }
    return a;
  };
  const known = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep'];
  const tables: { tag: string; len: number }[] = [];
  for (let i = 0; i < numTables; i++) {
    const f = b[p++] ?? 0;
    let tag = known[f & 63] ?? '?';
    if ((f & 63) === 63) {
      tag = String.fromCharCode(...b.subarray(p, p + 4));
      p += 4;
    }
    const orig = b128();
    const tv = (f >> 6) & 3;
    const transformed = tag === 'glyf' || tag === 'loca' ? tv !== 3 : tv !== 0;
    tables.push({ tag, len: transformed ? b128() : orig });
  }
  const data = zlib.brotliDecompressSync(b.subarray(p, p + compressed));
  let off = 0;
  let cmap: DataView = new DataView(new ArrayBuffer(0));
  for (const tb of tables) {
    if (tb.tag === 'cmap') cmap = new DataView(data.buffer, data.byteOffset + off, tb.len);
    off += tb.len;
  }
  const cps = new Set<number>();
  for (let i = 0; i < cmap.getUint16(2); i++) {
    const o = cmap.getUint32(4 + i * 8 + 4);
    if (cmap.getUint16(o) === 4) {
      const seg = cmap.getUint16(o + 6) / 2;
      for (let s = 0; s < seg; s++) {
        const end = cmap.getUint16(o + 14 + s * 2);
        const start = cmap.getUint16(o + 16 + seg * 2 + s * 2);
        for (let c = start; c <= end && c !== 0xffff; c++) cps.add(c);
      }
    }
  }
  return cps;
}

describe('шрифт', () => {
  it('все символы английских текстов есть в подмножестве Unifont', async () => {
    const cps = await fontCodepoints();
    expect(cps.has('A'.codePointAt(0)!)).toBe(true);
    const fs = (await import(/* @vite-ignore */ fsName)) as NodeFs;
    const root = new URL('../content/', import.meta.url).pathname;
    const files = [
      'i18n/en.json',
      ...fs.readdirSync(root + 'i18n/en').map((f) => `i18n/en/${f}`),
      ...fs.readdirSync(root + 'story/en', { recursive: true }).filter((f) => f.endsWith('.ink')).map((f) => `story/en/${f}`),
    ];
    const missing = new Map<string, string>();
    for (const f of files) {
      for (const ch of fs.readFileSync(root + f, 'utf8')) {
        const c = ch.codePointAt(0)!;
        if (c >= 32 && !CYR.test(ch) && !cps.has(c)) missing.set(ch, f);
      }
    }
    expect([...missing].map(([ch, f]) => `«${ch}» U+${ch.codePointAt(0)!.toString(16)} в ${f}`)).toEqual([]);
  });
});
