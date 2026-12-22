/** Глава 10 «В эфире»: пути к креслу за героя и героиню, пять финалов (§3) — открыты по условиям и закрыты без них. */
import { afterEach, describe, expect, it } from 'vitest';
import en from '../content/i18n/en/epilogue.json';
import cards from '../content/epilogue/cards.json';
import { selectCards, type EpilogueCardDef } from '../src/epilogue/logic';
import { clearGame, getGame } from '../src/model/game';
import { getQuestState, questStatus } from '../src/quests';
import { currentView, endDialogue, startDialogue } from '../src/story';
import { setStoryBridge } from '../src/story/bridge';
import { activeAllies, activeForces, forceMods } from '../src/world/storyForces';
import { disabled, GENDERS, getFlag, goTo, has, items, peek, setFlag, skills, startLate, talk, texts, winForces, type Gender } from './story-late-fixtures';

const Q = 'ch10_main_on_air';
const stage = (): string | undefined => getQuestState(Q)?.stage;
type Flags = Record<string, string | number | boolean>;
type Reps = Record<string, number>;

const LABEL: Record<string, string> = {
  new_air: '(Новый эфир)', free_choir: '(Свободный хор)', operator: '(Оператор)', iron: '(Железный порядок)', silence: '(Вечная тишина)',
};

/** Глава 10: от подъёмника до Зала хора. */
function begin(g: Gender, flags: Flags = {}, reps: Reps = {}): void {
  startLate(g, { ch8_voice_stance: 'trust', ...flags }, reps);
  setFlag('ch9_done', true);
  expect(questStatus(Q)).toBe('active');
  goTo('ch10_capsule_cathedral');
  talk('ch10_ca_lift', 'Приложить ладонь.');
  expect(getFlag('reveal_ch10_core_hall')).toBe(true);
  goTo('ch10_core_hall');
  expect(stage()).toBe('nabat');
  expect(getFlag(g === 'f' ? 'ch10_g_capture_mode' : 'ch10_g_officer')).toBe(true);
  expect(getFlag(g === 'f' ? 'ch10_g_officer' : 'ch10_g_capture_mode')).toBeUndefined();
}

const WAYS: Record<string, () => void> = {
  fight: () => void winForces('ch10_nabat_silo'),
  talk: () => {
    skills.speech = 110;
    talk('ch10_ch_mic', 'Прими отбой.', 'Сдать пост.');
  },
  split: () => {
    skills.electronics = 110;
    talk('ch10_ch_console', 'Запустить разделение.');
    winForces('ch10_core_hall');
    talk('ch10_ch_console', 'Подтвердить.');
  },
  shafts: () => {
    skills.stealth = 95;
    talk('ch10_ss_grate', 'Проскользнуть');
    talk('ch10_ss_ladder', 'Спуститься');
  },
  join: () => {
    talk('ch10_ch_console', 'Передать контур');
    winForces('ch10_core_hall');
  },
};

/** Какие финалы предлагает кресло. */
function open(): string[] {
  expect(stage()).toBe('seat');
  const v = startDialogue('ch10_ch_chair');
  const w = v.choices.some((c) => c.text.startsWith('Сесть')) ? v.choices.find((c) => c.text.startsWith('Сесть'))! : undefined;
  endDialogue();
  expect(w).toBeDefined();
  talk('ch10_ch_chair', 'Сесть.');
  const t = texts(peek('ch10_ch_chair'));
  return Object.keys(LABEL).filter((k) => t.some((x) => x.includes(LABEL[k]!)));
}

function end(x: string): void {
  talk('ch10_ch_chair', LABEL[x]!, 'Да.');
  expect(getFlag('ending')).toBe(x);
  expect(getFlag(`ending_${x}`)).toBe(true);
  expect(questStatus(Q)).toBe('completed');
  expect(getFlag('ch10_done')).toBe(true);
}

afterEach(() => {
  if (currentView()) endDialogue();
  setStoryBridge(null);
  clearGame();
});

describe.each(GENDERS)('глава 10, путь за %s', (g) => {
  it('бой: ядро с пилонами; без разделения сеть неустойчива', () => {
    begin(g);
    expect(activeForces('ch10_nabat_silo').find((f) => f.id === 'core')?.enemies.filter((e) => e === 'nabat_pylon')).toHaveLength(3);
    WAYS.fight!();
    expect(getFlag('ch10_way')).toBe('fight');
    expect(getFlag('ch10_nabat_down')).toBe(true);
    expect(getFlag('ch10_choir_unstable')).toBe(true);
    expect(stage()).toBe('seat');
  });

  it('бой с возможным разделением — сеть устойчива', () => {
    begin(g, { ch9_split_possible: true });
    WAYS.fight!();
    expect(getFlag('ch10_choir_unstable')).toBeUndefined();
    expect(stage()).toBe('seat');
  });

  it('шахты: два луча, провал — преторианцы, но не тупик', () => {
    begin(g);
    talk('ch10_ss_grate', 'Проскользнуть');
    expect(winForces('ch10_service_shafts')).toEqual(['guard1']);
    talk('ch10_ss_grate');
    talk('ch10_ss_ladder', 'Спуститься');
    expect(winForces('ch10_service_shafts')).toEqual(['guard2']);
    talk('ch10_ss_ladder');
    expect(getFlag('ch10_way')).toBe('shafts');
    expect(stage()).toBe('seat');
  });

  it('переговоры: порог 110, улики снимают, не ниже 66', () => {
    begin(g);
    const need = (): number | undefined => peek('ch10_ch_mic').choices.find((c) => c.text.includes('Прими отбой'))?.check?.value;
    expect(need()).toBe(110);
    setFlag('clue_silence_ordered', true);
    setFlag('clue_heir_hunted', true);
    expect(need()).toBe(85);
    for (const f of ['ch7_kolyvan_peace', 'ch6_nabat_cut', 'ch9_operator_witness', g === 'f' ? 'ch8_g_refused_line' : 'ch7_g_recruit']) setFlag(f, true);
    expect(need()).toBe(66);
    skills.speech = 66;
    talk('ch10_ch_mic', 'Прими отбой.', 'Спать.');
    expect(getFlag('ch10_nabat_stood_down')).toBe(true);
    expect(getFlag('ch10_nabat_sleeping')).toBe(true);
    expect(activeForces('ch10_nabat_silo')).toEqual([]);
    expect(stage()).toBe('seat');
  });

  it('разделение: только с программой, две волны', () => {
    begin(g);
    expect(has(peek('ch10_ch_console'), 'Запустить разделение')).toBe(false);
    setFlag('ch9_split_possible', true);
    setFlag('ch9_lev_helps', true);
    setFlag('clue_split_hint', true);
    expect(disabled(peek('ch10_ch_console'), 'Запустить разделение')).toBe(true);
    skills.electronics = 80;
    talk('ch10_ch_console', 'Запустить разделение.');
    expect(has(peek('ch10_ch_console'), 'Подтвердить')).toBe(false);
    expect(winForces('ch10_core_hall')).toEqual(['split1', 'split2']);
    talk('ch10_ch_console', 'Подтвердить.');
    expect(getFlag('ch10_split_done')).toBe(true);
    expect(getFlag('ch10_way')).toBe('split');
    expect(stage()).toBe('seat');
  });

  it('присоединиться: только при стойке nabat, бой со стражами Голоса', () => {
    begin(g);
    expect(has(peek('ch10_ch_console'), 'Передать контур')).toBe(false);
    setFlag('ch8_voice_stance', 'nabat');
    setFlag('ch7_nabat_pact', true);
    WAYS.join!();
    expect(getFlag('ch10_way')).toBe('join');
    expect(stage()).toBe('seat');
  });

  it.each(Object.keys(WAYS))('тишина доступна после пути %s при любой стойке', (way) => {
    for (const st of ['trust', 'reject', 'use', 'nabat']) {
      if (way === 'join' && st !== 'nabat') continue;
      begin(g, { ch8_voice_stance: st, ch7_nabat_pact: st === 'nabat', ch9_split_possible: way === 'split' });
      WAYS[way]!();
      expect(open()).toContain('silence');
      end('silence');
      expect(getFlag('ending_variant')).toBe('hungry');
      expect(getFlag('ending_sleepers')).toBe('lost');
    }
  });
});

describe('глава 10: бой с «Набатом» по полу и флагам', () => {
  it('героиню хватают: урон ×0,7 и −2 ОД; героя бьют насмерть: ×1,15', () => {
    begin('f');
    expect(forceMods('ch10_nabat_silo')).toEqual({ damage: 0.7, apLoss: 2 });
    begin('m');
    expect(forceMods('ch10_nabat_silo')).toEqual({ damage: 1.15 });
  });

  it('офицерский допуск снимает волну; обманутый «Набат» остаётся без пилонов', () => {
    begin('m', { ch7_g_recruit: true, ch7_officer_code: true, ch6_nabat_fooled: true });
    expect(activeForces('ch10_nabat_silo').map((f) => f.id)).toEqual(['core_fooled']);
    begin('m', { ch7_foundry: 'active', ch9_way: 'ice' });
    expect(activeForces('ch10_nabat_silo').map((f) => f.id)).toEqual(['core', 'guard', 'army', 'rear']);
    begin('m', { ch7_foundry: 'destroyed', ch9_way: 'ice', ch8_allies: 2 });
    expect(activeForces('ch10_nabat_silo').map((f) => f.id)).toEqual(['core']);
  });

  it('союзники по флагам', () => {
    begin('f', { ch7_drones_allied: true, ch8_warden_ally: true, ch9_regent_trust: 1, ch9_g_voice_match: true, ch4_g_played_nata: true });
    expect(activeAllies('ch10_nabat_silo').flatMap((a) => a.units)).toEqual(['ally_drone', 'ally_drone', 'ally_warden', 'ally_choir_guard', 'ally_choir_guard']);
    begin('m', { ch9_regent_trust: 1 });
    expect(activeAllies('ch10_nabat_silo')).toEqual([]);
  });

  it('ядро разбито после обходного пути — тоже засчитано', () => {
    begin('m');
    WAYS.shafts!();
    expect(open()).toEqual(['silence']);
    winForces('ch10_nabat_silo');
    peek('ch10_ch_chair');
    expect(getFlag('ch10_nabat_down')).toBe(true);
    expect(getFlag('ch10_choir_unstable')).toBe(true);
    expect(getFlag('ch10_way')).toBe('shafts');
  });
});

// ── Финалы ──────────────────────────────────────────────────────────

const FREE: Flags = { ch8_voice_stance: 'trust', clue_choir_minds: true, ch4_wake_protocol: true, ch9_council_bound: true, ch9_split_possible: true };
const IRON: Flags = { ch8_voice_stance: 'nabat', ch7_nabat_pact: true, ch6_key_given: true };

interface Case { name: string; flags: Flags; reps?: Reps; way: string; x: string; closed: { flags?: Flags; reps?: Reps; way?: string }[] }
const CASES: Case[] = [
  { name: 'Новый эфир', x: 'new_air', flags: { ch8_voice_stance: 'trust' }, reps: { voice: 30 }, way: 'fight',
    closed: [{ reps: { voice: 29 } }, { flags: { ch8_voice_stance: 'reject' } }, { flags: { ch8_voice_stance: 'use' } }, { way: 'shafts' }] },
  { name: 'Оператор (подчинить)', x: 'operator', flags: { ch8_voice_stance: 'use' }, way: 'shafts', closed: [{ flags: { ch8_voice_stance: 'reject' } }] },
  { name: 'Оператор (доверие 60)', x: 'operator', flags: { ch8_voice_stance: 'trust' }, reps: { voice: 60 }, way: 'talk', closed: [{ reps: { voice: 59 } }] },
  { name: 'Железный порядок', x: 'iron', flags: IRON, way: 'join',
    closed: [{ flags: { ch6_key_given: false } }, { way: 'fight' }, { flags: { ch8_voice_stance: 'use' }, way: 'shafts' }] },
  { name: 'Свободный хор', x: 'free_choir', flags: FREE, way: 'split',
    closed: [{ flags: { clue_choir_minds: false } }, { flags: { ch4_wake_protocol: false } }, { flags: { ch9_council_bound: false } }, { flags: { ch8_voice_stance: 'use' } }, { way: 'fight' }] },
  { name: 'Свободный хор (отверг, три союзника)', x: 'free_choir', flags: { ...FREE, ch8_voice_stance: 'reject', ch9_council_bound: false, ch4_wake_protocol: false, ch4_sleepers: 'woken' },
    reps: { settlers: 30, order: 30, woken: 30 }, way: 'talk', closed: [{ reps: { settlers: 30, order: 30 } }] },
];

describe.each(GENDERS)('финалы за %s', (g) => {
  it.each(CASES.map((c) => [c.name, c] as const))('%s: открыт при условиях, закрыт без любого из них', (_n, c) => {
    begin(g, c.flags, c.reps);
    WAYS[c.way]!();
    expect(open()).toContain(c.x);
    end(c.x);
    for (const k of c.closed) {
      begin(g, { ...c.flags, ...k.flags }, k.reps ?? c.reps);
      WAYS[k.way ?? c.way]!();
      expect(open(), JSON.stringify(k)).not.toContain(c.x);
    }
  });
});

describe('варианты финалов', () => {
  const run = (g: Gender, flags: Flags, reps: Reps, way: string, x: string): [unknown, unknown] => {
    begin(g, flags, reps);
    WAYS[way]!();
    open();
    end(x);
    return [getFlag('ending_variant'), getFlag('ending_variant2')];
  };
  const T = { ch8_voice_stance: 'trust' };
  const U = { ch8_voice_stance: 'use' };

  it('Новый эфир: last_year, gentle, full; старейшина у героини', () => {
    expect(run('m', { ...T, ch4_wake_protocol: true }, { voice: 40 }, 'fight', 'new_air')).toEqual(['last_year', undefined]);
    expect(run('m', { ...T, ch4_wake_protocol: true }, { voice: 40 }, 'talk', 'new_air')).toEqual(['gentle', undefined]);
    expect(run('f', { ...T, ch8_g_tally_heir: true }, { voice: 40 }, 'talk', 'new_air')).toEqual(['full', 'elder']);
  });

  it('Тишина: родник жив при книге, коридоре с насосом или Проснувшихся', () => {
    expect(run('m', { ...T, ch6_agronomy_book: true, ch4_wake_protocol: true }, {}, 'fight', 'silence')[0]).toBe('dry_spring');
    expect(getFlag('ending_sleepers')).toBe('woken');
    expect(run('m', T, { woken: 40 }, 'fight', 'silence')[0]).toBe('dry_spring');
  });

  it('Оператор: market, warden, line (только героиня), new_voice', () => {
    expect(run('m', { ...U, ch3_rust_ally: true }, { rust: 40 }, 'shafts', 'operator')[0]).toBe('market');
    expect(run('f', { ...U, ch3_g_vera_daughter: true }, { rust: 25 }, 'shafts', 'operator')[0]).toBe('market');
    expect(run('m', { ...U, ch4_sleepers: 'woken', ch7_kolyvan_peace: true }, {}, 'shafts', 'operator')[0]).toBe('warden');
    expect(run('f', U, {}, 'shafts', 'operator')[0]).toBe('line');
    expect(run('f', { ...U, ch8_g_refused_line: true }, {}, 'shafts', 'operator')[0]).toBe('new_voice');
    expect(run('m', U, {}, 'shafts', 'operator')[0]).toBe('new_voice');
  });

  it('Железный порядок: order/machine и mother/marshal', () => {
    expect(run('f', { ...IRON, ch6_order_fate: 'puppet' }, {}, 'join', 'iron')).toEqual(['order', 'mother']);
    expect(run('m', IRON, {}, 'join', 'iron')).toEqual(['machine', 'marshal']);
  });

  it('Свободный хор: council и scattered', () => {
    expect(run('m', FREE, {}, 'split', 'free_choir')[0]).toBe('council');
    expect(run('m', { ...FREE, ch9_council_bound: false }, { settlers: 30, rust: 30, order: 30 }, 'split', 'free_choir')[0]).toBe('scattered');
  });
});

describe('глава 10: зал хора', () => {
  it('Голос отдаёт снаряжение, при стойке nabat — нет', () => {
    begin('f');
    talk('ch10_avatar', 'против «Набата»', 'Пора.');
    expect(items('ch10_operator_rifle')).toBe(1);
    expect(items('ch10_operator_suit')).toBe(1);
    begin('f', { ch8_voice_stance: 'nabat' });
    expect(has(peek('ch10_avatar'), 'против «Набата»')).toBe(false);
  });

  it('до «Набата» кресло не слушается', () => {
    begin('m');
    expect(peek('ch10_ch_chair').choices).toEqual([]);
    expect(getGame().flags['ending']).toBeUndefined();
  });
});

describe('карточки эпилога', () => {
  const list = cards as { id: string; order: number; title: string; text: string; ending?: string[] }[];
  const VARIANTS: Record<string, string[]> = {
    new_air: ['full', 'last_year', 'gentle'], silence: ['dry_spring', 'hungry'], operator: ['market', 'warden', 'line', 'new_voice'],
    iron: ['order', 'machine'], free_choir: ['council', 'scattered'],
  };

  it('у каждой карточки есть английский текст, заглушек нет', () => {
    const table = en as Record<string, { title: string; text: string }>;
    expect(Object.keys(table).sort()).toEqual(list.map((c) => c.id).sort());
    for (const c of list) {
      expect(c.id).not.toContain('stub');
      expect(table[c.id]!.text.length, c.id).toBeGreaterThan(10);
      expect(/[А-Яа-яЁё]/.test(table[c.id]!.text + table[c.id]!.title), c.id).toBe(false);
    }
  });

  it.each(Object.entries(VARIANTS).flatMap(([x, vs]) => vs.flatMap((v) => GENDERS.map((g) => [x, v, g] as const))))('%s / %s за %s: финал, фракции и люди', (x, v, g) => {
    startLate(g, { ending: x, ending_variant: v, [`ending_${x}`]: true, ending_sleepers: 'lost' });
    const ids = selectCards(cards as EpilogueCardDef[], getGame().flags, g).map((c) => c.id);
    expect(ids.some((i) => i.startsWith(`epi_${x}_`)), ids.join()).toBe(true);
    expect(ids).toContain(`epi_${x}_${v}`);
    expect(ids.length).toBeGreaterThanOrEqual(8);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
