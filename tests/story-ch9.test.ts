/** Глава 9 «Хоровая»: пять путей за героя и героиню, три голоса, поворот 9а, побочные квесты. */
import { afterEach, describe, expect, it } from 'vitest';
import { clearGame, getGame, getRep } from '../src/model/game';
import { getQuestState, questStatus } from '../src/quests';
import { currentView, endDialogue, startDialogue } from '../src/story';
import { setStoryBridge } from '../src/story/bridge';
import { activeAllies, forceMods } from '../src/world/storyForces';
import { isZoneUnlocked } from '../src/world/zoneState';
import { zoneOfChapter } from '../src/world/zones';
import { attrs, disabled, GENDERS, getFlag, goTo, has, items, peek, pick, rosterFor, setFlag, skills, startLate, talk, winForces, type Gender } from './story-late-fixtures';

const Q = 'ch9_main_choir';
const stage = (): string | undefined => getQuestState(Q)?.stage;

/** Глава 9 начата, совет выслушан. */
function begin(gender: Gender, flags: Record<string, string | number | boolean> = {}, reps: Record<string, number> = {}): void {
  startLate(gender, { ch8_voice_stance: 'trust', ch5_storm: 'kept', ch4_sleepers: 'preserved', ...flags }, reps);
  setFlag('ch8_done', true);
  expect(questStatus(Q)).toBe('active');
  goTo('ch9_council_camp');
  talk('ch9_cc_fire', 'Начать совет.', 'Отойти от огня.');
  expect(stage()).toBe('breach');
}

/** Три голоса и ядро: общий хвост главы. */
function finish(): void {
  expect(stage()).toBe('three_voices');
  if (!getFlag('ch9_key_voice')) {
    talk('ch9_engineer_lev', 'Регент требует ключ-частоту.', 'До встречи.');
  }
  talk('ch9_regent', 'Я внутри. Что дальше?', 'Уйти.');
  expect(stage()).toBe('core_truth');
  talk('ch9_cg_core', 'Выключить «Набат»?', 'Выключить «Хор»?', 'Мне надо вниз.');
  expect(questStatus(Q)).toBe('completed');
  expect(getFlag('ch9_done')).toBe(true);
  expect(isZoneUnlocked(getGame().flags, zoneOfChapter(10)!)).toBe(true);
}

afterEach(() => {
  if (currentView()) endDialogue();
  setStoryBridge(null);
  clearGame();
});

describe.each(GENDERS)('глава 9, путь за %s', (g) => {
  it('бой: перевал, волны, «Лавина»', () => {
    begin(g);
    goTo('ch9_pass');
    talk('ch9_ps_cairn', 'Встать на перевале', 'К бою.');
    expect(winForces('ch9_pass')).toEqual(['wave1', 'wave2', 'avalanche']);
    expect(getFlag('ch9_way')).toBe('hold');
    finish();
    expect(getFlag('ch9_regent_trust')).toBe(g === 'f' ? 2 : 1);
  });

  it('лёд: проверка без замка, провал — бой и проход', () => {
    begin(g);
    goTo('ch9_ice_caves');
    expect(peek('ch9_ic_lock').choices).toHaveLength(0);
    talk('ch9_ic_crack', 'Пройти между спящими');
    expect(getFlag('ch9_ice_passed')).toBeUndefined();
    expect(winForces('ch9_ice_caves')).toEqual(['crawlers']);
    talk('ch9_ic_crack');
    expect(disabled(peek('ch9_ic_lock'), 'Вскрыть замок')).toBe(true);
    skills.lockpick = 80;
    talk('ch9_ic_lock', 'Вскрыть замок');
    expect(getFlag('ch9_way')).toBe('ice');
    finish();
  });

  it('Регент: порог 90 падает от улик, трижды по десять', () => {
    begin(g, { clue_choir_minds: true, clue_silence_ordered: true, ch4_node_yielded: true });
    skills.speech = g === 'f' ? 54 : 60;
    talk('ch9_regent', 'Открой ворота.');
    expect(getFlag('ch9_way')).toBe('regent');
    expect(items('ch9_regent_key')).toBe(1);
    expect(getFlag('ch9_regent_trust')).toBe(g === 'f' ? 3 : 2);
    finish();
  });

  it('канатка: гнездо, лебёдка, пульт, Лев', () => {
    begin(g);
    goTo('ch9_cable_station');
    expect(has(peek('ch9_cs_winch'), 'Починить')).toBe(false);
    expect(winForces('ch9_cable_station')).toEqual(['nest']);
    talk('ch9_engineer_lev', 'Запустим канатку вместе?', 'К лебёдке.', 'До встречи.');
    skills.repair = 75;
    skills.electronics = 80;
    talk('ch9_cs_winch', 'Починить лебёдку.');
    talk('ch9_cs_panel', 'Перепрошить управление.', 'Ехать к верхнему шлюзу.');
    expect(getFlag('ch9_way')).toBe('cable');
    expect(getFlag('ch9_lev_helps')).toBe(true);
    expect(items('ch9_lev_pistol')).toBe(1);
    finish();
    // Лев и его расчёты (электроника 80) — уже два условия
    expect(items('ch9_lev_notes')).toBe(1);
    expect(getFlag('ch9_split_possible')).toBe(true);
    expect(items('ch10_split_program')).toBe(1);
  });

  it('армия: два отряда и две фракции от 40', () => {
    begin(g, { ch8_allies: 2 }, { settlers: 45, rust: 40 });
    talk('ch9_cc_fire', 'Берём ворота вместе.');
    expect(getFlag('ch9_way')).toBe('army');
    expect(getFlag('ch9_council_bound')).toBe(true);
    expect(items('ch9_council_banner')).toBe(1);
    finish();
  });

  it('стойка nabat: Стражи хора вместо «Лавины», голоса гостей меньше', () => {
    begin(g, { ch8_voice_stance: 'nabat', ch7_nabat_pact: true, ch3_captives_freed: true });
    expect(rosterFor(getGame(), 'ch9_council_camp')).not.toContain('ch3_captive_tamara');
    goTo('ch9_pass');
    expect(getFlag('ch9_nabat_escort')).toBe(true);
    expect(has(peek('ch9_regent'), 'Я оператор')).toBe(false);
    talk('ch9_ps_cairn', 'Вести их к воротам.');
    expect(winForces('ch9_pass')).toEqual(['sally']);
    expect(getFlag('ch9_way')).toBe('hold');
    talk('ch9_regent', 'Вот ключ-частота.', 'Уйти.');
    expect(getFlag('ch9_key_voice')).toBe(true);
    finish();
  });

  it('узлы молчат: трибунал не даёт тупика', () => {
    begin(g, { ch4_sleepers: 'core_taken', ch5_storm: 'stopped' });
    talk('ch9_ps_cairn', 'Встать на перевале', 'К бою.');
    winForces('ch9_pass');
    const v = startDialogue('ch9_regent');
    const w = pick(v, 'Что дальше?');
    expect(disabled(w, 'Посчитай ещё раз')).toBe(true);
    expect(has(w, '«Затон» молчит')).toBe(false);
    pick(w, 'Тогда я пройду без согласия.');
    endDialogue();
    expect(winForces('ch9_choir_gate')).toEqual(['tribunal']);
    talk('ch9_regent', 'Что дальше?', g === 'f' ? 'Я устояла.' : 'Я устоял.');
    expect(getFlag('ch9_nodes_consent')).toBe(true);
  });
});

describe('глава 9: развилки по полу', () => {
  it('героиня: голос совпадает, доверие +1, порог 80', () => {
    begin('f');
    const v = startDialogue('ch9_regent');
    expect(getFlag('ch9_g_voice_match')).toBe(true);
    expect(getFlag('ch9_regent_trust')).toBe(1);
    expect(v.choices.find((c) => c.text.includes('Я оператор'))?.check?.value).toBe(80);
  });

  it('герой: порог 90, голос не совпадает; ученик Льва — по имени из Затона без проверки', () => {
    begin('m', { ch4_g_called_lev: true });
    const v = startDialogue('ch9_regent');
    expect(getFlag('ch9_g_voice_match')).toBeUndefined();
    expect(v.choices.find((c) => c.text.includes('Я оператор'))?.check?.value).toBe(90);
    endDialogue();
    talk('ch9_engineer_lev', 'До встречи.');
    expect(getFlag('ch9_g_apprentice')).toBe(true);
    expect(getFlag('ch9_lev_helps')).toBe(true);
  });

  it('герой без имени: интеллект 7 или электроника 70; героине ученичества не предлагают', () => {
    begin('m');
    expect(disabled(peek('ch9_engineer_lev'), 'Научите меня')).toBe(true);
    attrs.int = 7;
    talk('ch9_engineer_lev', 'Научите меня', 'До встречи.');
    expect(getFlag('ch9_g_apprentice')).toBe(true);
    begin('f');
    attrs.int = 9;
    expect(has(peek('ch9_engineer_lev'), 'Научите меня')).toBe(false);
  });

  it('герой с кодом Колывана отводит первую волну', () => {
    begin('m', { ch7_officer_code: true });
    talk('ch9_ps_cairn', 'Встать на перевале', 'назвать офицерский код');
    expect(winForces('ch9_pass')).toEqual(['wave2', 'avalanche']);
  });
});

describe('глава 9: последствия прошлых глав', () => {
  it('завод работает — лишняя волна; дроны союзны — волной меньше и помощь у «Лавины»', () => {
    begin('m', { ch7_foundry: 'active' });
    talk('ch9_ps_cairn', 'Встать на перевале', 'К бою.');
    expect(winForces('ch9_pass')).toEqual(['wave1', 'wave2', 'wave3', 'avalanche']);
    begin('m', { ch7_foundry: 'turned', ch7_drones_allied: true });
    talk('ch9_ps_cairn', 'Встать на перевале', 'К бою.');
    setFlag('ch9_wave1_down', true);
    expect(activeAllies('ch9_pass').map((a) => a.units[0])).toEqual(['ally_drone']);
    expect(winForces('ch9_pass')).toEqual(['avalanche']);
  });

  it('ключ у «Набата» усиливает врагов перевала', () => {
    begin('m', { ch6_key_given: true });
    expect(forceMods('ch9_pass')?.damage).toBeCloseTo(1.1);
  });

  it('гости приходят по своим флагам и у каждого есть узел', () => {
    begin('f', {
      ch8_rusty_forgiven: true, ch8_nata: 'awake', ch6_order_fate: 'schism', ch3_rust_ally: true, ch3_captives_freed: true,
      ch5_drifters_ally: true, ch2_listeners_fate: 'allied', ch7_rada_ally: true,
    });
    const guests = rosterFor(getGame(), 'ch9_council_camp');
    expect(guests).toEqual(expect.arrayContaining(['elder_marta', 'radio_vik', 'mentor_rusty', 'ch8_nata', 'guard_bogdan', 'scribe_ilya', 'ch4_doctor_sabina', 'ch3_mother_vera', 'ch3_captive_tamara', 'ch5_chief_sayan', 'ch2_mother_static', 'ch7_sapper_rada']));
    for (const k of ['marta', 'vik', 'rusty', 'nata', 'bogdan', 'ilya', 'sabina', 'vera', 'tamara', 'sayan', 'static', 'rada']) {
      expect(peek(`ch9_guest_${k}`).choices.length, k).toBeGreaterThan(0);
    }
    setFlag('ch9_done', true);
    for (const [k, q] of [['marta', 'Что мне им сказать'], ['vik', 'Когда всё кончится'], ['nata', 'Мама.'], ['rada', 'мины кончатся']] as const) {
      const v = startDialogue(`ch9_guest_${k}`);
      pick(v, q);
      endDialogue();
      expect(getFlag(`ch10_farewell_${k}`), k).toBe(true);
    }
    talk('ch9_cc_fire', 'Записать для последнего эфира', 'Отойти от огня.');
    expect(items('ch10_broadcast_script')).toBe(1);
  });

  it('без условий армия закрыта', () => {
    begin('m', { ch8_allies: 1 }, { settlers: 60, rust: 60 });
    expect(has(peek('ch9_cc_fire'), 'Берём ворота вместе.')).toBe(false);
  });
});

describe('глава 9: побочные квесты', () => {
  it('первые операторы: по протоколу и к костру', () => {
    begin('m', { ch4_wake_protocol: true });
    talk('ch9_cg_niche', 'по протоколу Сабины', 'Зачем вы подписали', 'Приходите и расскажите');
    expect(questStatus('ch9_side_first_operators')).toBe('active');
    talk('ch9_cc_fire', 'Привести к огню', 'Отойти от огня.');
    expect(questStatus('ch9_side_first_operators')).toBe('completed');
    expect(getFlag('ch9_operator_witness')).toBe(true);
  });

  it('первые операторы: Сабина или оставить спать', () => {
    begin('f');
    expect(disabled(peek('ch9_cg_niche'), 'Разбудить самостоятельно')).toBe(true);
    talk('ch9_guest_sabina', 'капсула с живым человеком', 'Не мешаю.');
    expect(has(peek('ch9_cg_niche'), 'Позвать Сабину.')).toBe(true);
    talk('ch9_cg_niche', 'Оставить его спать.');
    expect(questStatus('ch9_side_first_operators')).toBe('completed');
  });

  it('эхо: пять записей — клинок; при отказе Голосу просят разбудить', () => {
    begin('m', { ch8_voice_stance: 'reject' });
    skills.electronics = 60;
    for (const n of [1, 2, 3, 4]) talk(`ch9_echo_${n}`, 'Записать сигнал');
    expect(items('ch9_echo_record')).toBe(4);
    skills.electronics = 0;
    const v = startDialogue('ch9_echo_5');
    expect(v.lines.join(' ')).toContain('Разбуди нас');
    pick(v, 'Войти в свет');
    endDialogue();
    expect(items('ch9_echo_record')).toBe(0);
    expect(items('ch9_choir_blade')).toBe(1);
    expect(questStatus('ch9_side_echoes')).toBe('completed');
  });

  it('отшельник: разведка отбита, броня за 3000', () => {
    begin('f');
    talk('ch9_hermit', 'Скоро здесь пойдут машины.', 'Помогу.');
    expect(winForces('ch9_pass', 'hermit_raid')).toEqual(['hermit_raid']);
    talk('ch9_hermit', 'Больше они не придут.', 'Взять термоброню.', 'Бывай.');
    expect(questStatus('ch9_side_hermit')).toBe('completed');
    expect(items('ch9_thermal_armor')).toBe(1);
    expect(getRep('drifters')).toBe(5);
  });
});
