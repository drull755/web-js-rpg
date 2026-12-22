import { afterEach, describe, expect, it } from 'vitest';
import mainStory from '../content/story/main.ink';
import zonesRaw from '../content/world/zones.json';
import { CHAPTERS, GUIDE, GUIDE_GROUPS, isChapterQuest, openChapters, openGuide } from '../src/chronicle';
import { overlayIds, overlayRaw, setLocale } from '../src/core/i18n';
import type { FlagValue } from '../src/model/game';
import type { QuestState } from '../src/model/gameState';
import { objectiveLocation } from '../src/quests/engine';
import { manualQuestDefs } from '../src/quests/registry';
import { HUB_ID, STORY_LOCATION_IDS } from '../src/world/story';

const sources = Object.values({
  story: JSON.stringify(mainStory),
  ...import.meta.glob('../content/quests/*.json', { eager: true, query: '?raw', import: 'default' }),
  ...import.meta.glob('../src/world/*.ts', { eager: true, query: '?raw', import: 'default' }),
}).join('\n');

const entries = [...CHAPTERS, ...GUIDE].flatMap((c) => c.entries);
const quest = (id: string, status: QuestState['status'] = 'active'): QuestState => ({ id, status, stage: '', progress: {}, notes: [], startedDay: 1 });
const state = (flags: Record<string, FlagValue>, quests: QuestState[] = []) => ({ flags, quests });
const chapter = (id: string, flags: Record<string, FlagValue>) => openChapters(state(flags)).find((c) => c.id === id)!;

afterEach(() => setLocale('ru'));

describe('летопись: данные', () => {
  it('id не повторяются, у каждого текста есть английский, лишних переводов нет', () => {
    const titled = [...CHAPTERS, ...GUIDE].map((c) => c.id);
    const ids = [...titled, ...entries.map((e) => e.id)];
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of titled) expect((overlayRaw('chronicle', id) as { title?: string })?.title, id).toBeTruthy();
    for (const e of entries) {
      const en = (overlayRaw('chronicle', e.id) as { text?: string })?.text;
      expect(en, e.id).toBeTruthy();
      expect(en, e.id).not.toMatch(/[а-яё]|\{g:/i);
    }
    expect(overlayIds('chronicle').filter((id) => !ids.includes(id))).toEqual([]);
    for (const a of GUIDE) expect(GUIDE_GROUPS).toContain(a.group);
  });

  it('условия смотрят только на флаги и значения, которые игра ставит', () => {
    const questIds = manualQuestDefs().map((d) => d.id);
    const word = (w: string) => new RegExp(`(?<![A-Za-z0-9_])${w}(?![A-Za-z0-9_])`).test(sources);
    for (const { id, when } of [...entries, ...CHAPTERS]) {
      if (!when) continue;
      for (const atom of when.split(/\s+(?:OR|AND)\s+/)) {
        const m = /^(?:NOT )?([\w.]+)(?: (?:!=|=) (\w+)| in \{([\w, ]+)\})?$/.exec(atom);
        expect(m, `${id}: «${atom}»`).toBeTruthy();
        const flag = m![1]!;
        if (flag.startsWith('quest.')) expect(questIds, id).toContain(flag.slice(6));
        else if (flag.endsWith('_outcome')) expect(questIds, id).toContain(flag.slice(0, -8));
        else expect(word(flag), `${id}: ${flag}`).toBe(true);
        for (const v of (m![2] ?? m![3] ?? '').split(', ').filter(Boolean)) expect(word(v), `${id}: ${flag} = ${v}`).toBe(true);
      }
    }
  });
});

describe('летопись: что открыто', () => {
  it('в новой игре — только начало первой главы, справочник пуст', () => {
    const open = openChapters(state({}));
    expect(open.map((c) => [c.id, c.current, c.texts.length])).toEqual([['ch1', true, 1]]);
    expect(openGuide(state({}))).toEqual([]);
  });

  it('следующая глава открывается флагом, без пересказа того, чего ещё не было', () => {
    const open = openChapters(state({ ch1_done: true, act1_choice: 'expose' }));
    expect(open.map((c) => [c.id, c.current])).toEqual([['ch1', false], ['ch2', true]]);
    expect(open[1]!.texts).toHaveLength(1);
  });

  it('третья глава сразу объясняет, зачем нужен Крюк', () => {
    const text = chapter('ch3', { ch2_done: true }).texts.join(' ');
    expect(text).toContain('ключ-частота');
    expect(text).toContain('Крюк');
  });

  it('разные решения дают разный пересказ, и ровно один на решение', () => {
    const cases: [string, string, string[]][] = [
      ['ch1', 'act1_choice', ['expose', 'blackmail', 'conspire']],
      ['ch1', 'main_02_bunker_outcome', ['order', 'rust', 'hack', 'card']],
      ['ch2', 'ch2_way', ['assault', 'listeners', 'tunnel', 'order', 'deceit', 'vow']],
      ['ch2', 'ch2_voice_answer', ['trust', 'refuse', 'use']],
      ['ch2', 'ch2_record', ['order', 'broadcast', 'listeners', 'kept']],
      ['ch3', 'ch3_way', ['uprising', 'theft', 'deal', 'engineer', 'frame', 'pit']],
      ['ch3', 'ch3_pens_fate', ['freed', 'released', 'bought', 'remain']],
      ['ch4', 'ch4_way', ['purge', 'vents', 'node_talk', 'wake', 'rust_pumps']],
      ['ch4', 'ch4_sleepers', ['woken', 'partial', 'preserved', 'core_taken']],
      ['ch5', 'ch5_way', ['assault', 'stormwalk', 'drifters', 'beacons', 'nabat_code']],
      ['ch5', 'ch5_storm', ['kept', 'stopped', 'narrowed']],
      ['ch6', 'ch6_way', ['readers', 'trial', 'hack', 'gift', 'initiate', 'assault']],
      ['ch6', 'ch6_order_fate', ['schism', 'readers', 'blind', 'purged', 'puppet']],
      ['ch7', 'ch7_way', ['destroy', 'sabotage', 'kolyvan', 'turn', 'pact']],
      ['ch8', 'ch8_way', ['fight', 'pipe', 'rally', 'warden']],
      ['ch8', 'ch8_voice_stance', ['trust', 'reject', 'use', 'nabat']],
      ['ch8', 'ch8_nata', ['awake', 'sleeping', 'failed']],
      ['ch9', 'ch9_way', ['hold', 'ice', 'regent', 'cable', 'army']],
      ['ch10', 'ch10_way', ['fight', 'shafts', 'talk', 'split', 'join']],
      ['ch10', 'ending', ['new_air', 'silence', 'operator', 'iron', 'free_choir']],
    ];
    const done = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`ch${i + 1}_done`, true]));
    for (const [id, flag, values] of cases) {
      const base = chapter(id, done).texts;
      const seen = values.map((v) => chapter(id, { ...done, [flag]: v }).texts.filter((x) => !base.includes(x)));
      // act1_choice заодно открывает абзац о том, что Марта всё знала
      const own = seen.map((xs) => xs.filter((x) => !seen.every((ys) => ys.includes(x))));
      own.forEach((xs, i) => expect(xs, `${flag} = ${values[i]}`).toHaveLength(1));
      expect(new Set(own.flat()).size, flag).toBe(values.length);
    }
  });

  it('после финала текущей главы нет', () => {
    const done = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`ch${i + 1}_done`, true]));
    expect(openChapters(state({ ...done, ending: 'silence' })).some((c) => c.current)).toBe(false);
  });

  it('статья появляется после встречи и дополняется', () => {
    const rusty = (flags: Record<string, FlagValue>) => openGuide(state(flags)).find((a) => a.id === 'guide_rusty')?.texts.length;
    expect(rusty({})).toBeUndefined();
    expect(rusty({ rusty_met: true })).toBe(1);
    expect(rusty({ rusty_met: true, clue_rusty_ledger: true })).toBe(2);
    expect(openGuide(state({}, [quest('main_01_signal')])).map((a) => a.id)).toEqual(['guide_voice', 'guide_well']);
  });

  it('на английском — английский', () => {
    setLocale('en');
    expect(openChapters(state({}))[0]!.title).toBe('Chapter 1. The Signal');
  });
});

describe('главные задания', () => {
  it('у каждой главы есть своё', () => {
    const ids = manualQuestDefs().map((d) => d.id);
    for (const c of CHAPTERS) expect(ids.some((id) => isChapterQuest(id, c.id)), c.id).toBe(true);
    expect(isChapterQuest('ch10_main_on_air', 'ch1')).toBe(false);
  });

  it('«ГДЕ» известно на каждой стадии ручных заданий', () => {
    const known = new Set([
      'start',
      HUB_ID,
      ...STORY_LOCATION_IDS,
      ...(zonesRaw as { storyLocations?: { id: string }[] }[]).flatMap((z) => (z.storyLocations ?? []).map((l) => l.id)),
    ]);
    const lost: string[] = [];
    for (const d of manualQuestDefs())
      for (const s of d.stages) {
        if (s.where) expect(known.has(s.where) || !!d.locations?.[s.where], `${d.id}.${s.id}: ${s.where}`).toBe(true);
        if (!s.where && !s.objectives.some((o) => objectiveLocation(o, d) || o.type === 'talk')) lost.push(`${d.id}.${s.id}`);
      }
    // эхо разбросаны по пяти местам: они перечислены в описании стадии
    expect(lost).toEqual(['ch9_side_echoes.collect']);
  });
});
