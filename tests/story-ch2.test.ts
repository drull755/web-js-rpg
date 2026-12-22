/** Глава 2 «Мёртвый эфир»: шесть путей в Телецентр за героя и героиню, четыре судьбы записи, побочные квесты. */
import { afterEach, describe, expect, it } from 'vitest';
import { clearGame, getGame, getRep } from '../src/model/game';
import { addItem } from '../src/model/inventory';
import { getQuestState, notify, questStatus } from '../src/quests';
import { currentView, endDialogue } from '../src/story';
import { setStoryBridge } from '../src/story/bridge';
import { activeForces } from '../src/world/storyForces';
import { isZoneUnlocked } from '../src/world/zoneState';
import { zoneOfChapter } from '../src/world/zones';
import { attrs, disabled, GENDERS, getFlag, goTo, has, items, peek, rosterFor, setFlag, skills, startLate, talk, type Gender } from './story-late-fixtures';

const Q = 'ch2_main_broadcast';
const stage = (): string | undefined => getQuestState(Q)?.stage;
const give = (id: string, n = 1): void => void addItem(getGame().player.inventory, id, n);

/** Конец акта 1 → Вик → стан Слушающих. */
function begin(g: Gender, flags: Record<string, string | number | boolean> = {}): void {
  startLate(g, { act1_choice: 'expose', ...flags });
  setFlag('act1_done', true);
  setFlag('ch1_done', true);
  expect(questStatus(Q)).toBe('active');
  talk('radio_vik');
  notify({ type: 'talk', npcId: 'radio_vik' });
  expect(getFlag('clue_213')).toBe(true);
  expect(stage()).toBe('call');
  goTo('ch2_listeners_camp');
  expect(stage()).toBe('door');
}

/** Героиню Мать Помеха встречает предложением имени: отложить его. */
function meetMother(g: Gender): void {
  if (g === 'f') talk('ch2_mother_static', 'Мне нужно подумать.', 'Не буду мешать.');
}

type Fate = 'broadcast' | 'kept' | 'listeners' | 'order';

/** Питание, запись, ответ Голосу и судьба плёнки. */
function finish(way: string, fate: Fate = 'kept', answer = 'Что тебе нужно?'): void {
  expect(getFlag('ch2_way')).toBe(way);
  expect(stage()).toBe('power');
  give('battery', 3);
  talk('ch2_bc_switchboard', 'Подключить три батарейки');
  expect(items('battery')).toBe(0);
  expect(stage()).toBe('watch');
  const last = { broadcast: 'Дай запись в эфир', kept: 'Оставить плёнку', listeners: 'Забрать и решить потом', order: 'Забрать и решить потом' }[fate];
  talk('ch2_bc_announcer', 'Спасибо, что не ушёл', 'Покажи последний выпуск.', 'Досмотреть до конца.', answer, last);
  expect(getFlag('clue_nabat_name')).toBe(true);
  if (fate === 'listeners' && getGame().player.character.gender === 'f' && !getFlag('ch2_g_heir_offer')) meetMother('f');
  if (fate === 'listeners') talk('ch2_mother_static', 'Плёнка из Телецентра');
  if (fate === 'order') talk('ch2_keeper_dorn', 'Запись последнего выпуска', 'Рассказать, что исполнитель');
  expect(getFlag('ch2_record')).toBe(fate);
  expect(questStatus(Q)).toBe('completed');
  expect(getQuestState(Q)?.outcome).toBe(fate);
  expect(getFlag('ch2_done')).toBe(true);
  expect(isZoneUnlocked(getGame().flags, zoneOfChapter(3)!)).toBe(true);
  expect(questStatus('ch3_main_hook')).toBe('active');
}

afterEach(() => {
  if (currentView()) endDialogue();
  setStoryBridge(null);
  clearGame();
});

describe.each(GENDERS)('глава 2, путь за %s', (g) => {
  it('бой: Глушитель у главной двери', () => {
    begin(g);
    goTo('ch2_broadcast_center');
    const voice = getRep('voice');
    setFlag('ch2_jammer_down', true);
    expect(getRep('voice')).toBe(voice + 5);
    finish('assault', 'broadcast', 'Ты убила мир.');
    expect(getFlag('ch2_voice_answer')).toBe('refuse');
    expect(getFlag('ch2_listeners_fate')).toBe('split');
    expect(getFlag('clue_last_broadcast')).toBe(true);
  });

  it('Глушитель убит до стана: стадия call не застревает', () => {
    startLate(g);
    setFlag('act1_done', true);
    talk('radio_vik');
    notify({ type: 'talk', npcId: 'radio_vik' });
    setFlag('ch2_jammer_down', true);
    finish('assault');
  });

  it('коллектор без навыков: деньги, карта, антирад, отмычки', () => {
    begin(g);
    talk('ch2_scav_lark', 'Продай мне карту', 'Сто двадцать так', 'Бывай.');
    expect(getFlag('reveal_ch2_cable_tunnel')).toBe(true);
    talk('ch2_ct_grate', 'Сорок жетонов');
    give('antirad', 2);
    give('lockpicks', 3);
    talk('ch2_ct_hatch', 'Принять два антирада', 'Сломать об него три отмычки');
    expect(items('antirad')).toBe(0);
    finish('tunnel');
  });

  it('коллектор навыками: скрытность, выживание, взлом; карта за торг', () => {
    begin(g);
    skills.barter = 55;
    skills.stealth = 55;
    skills.survival = 50;
    skills.lockpick = 60;
    talk('ch2_scav_lark', 'Продай мне карту', 'Мы оба знаем', 'Бывай.');
    talk('ch2_ct_grate', 'Пройти между вдохами');
    talk('ch2_ct_hatch', 'Пройти поверху', 'Вскрыть замок.');
    finish('tunnel', 'listeners');
    expect(getFlag('ch2_listeners_fate')).toBe('allied');
  });

  it('Орден: генераторы за катушки, медь остаётся, квест Жаворонка провален', () => {
    begin(g);
    talk('ch2_scav_lark', 'Есть работа?', 'Бывай.');
    expect(questStatus('ch2_side_mast_salvage')).toBe('active');
    goTo('ch2_relay_field');
    expect(activeForces('ch2_relay_field').map((f) => f.id)).toEqual(['nest']);
    talk('ch2_keeper_dorn', 'Могу дать ток на дверь', 'Не буду мешать.');
    give('ch2_copper_coil', 3);
    talk('ch2_rf_generators', 'Заменить сгоревшие обмотки');
    expect(getFlag('ch2_order_has_copy')).toBe(true);
    expect(questStatus('ch2_side_mast_salvage')).toBe('failed');
    const order = getRep('order');
    finish('order', 'order');
    expect(getRep('order')).toBe(order + 15);
  });

  it('Орден: должник платит залог или спорит по уставу', () => {
    begin(g, { ilya_scorned: true });
    skills.speech = 60;
    skills.electronics = 55;
    talk('ch2_keeper_dorn', 'Могу дать ток на дверь', 'Обещание дано под давлением', 'Не буду мешать.');
    talk('ch2_rf_generators', 'Поднять все три разом');
    finish('order');
  });

  it('обман: печать Дорна и курьер', () => {
    begin(g);
    skills.stealth = 60;
    skills.speech = 50;
    talk('ch2_rf_tent', 'Взять печать', 'Выйти.');
    expect(getFlag('ch2_seal_stolen')).toBe(true);
    meetMother(g);
    talk('ch2_mother_static', 'Я курьер Ордена.');
    finish('deceit', 'order');
    expect(getFlag('ch2_listeners_fate')).toBe('hostile');
  });

  it('вера: порог 65 (у героини 50), улика 213 снижает, разоблачение повышает', () => {
    begin(g); // expose +10, clue_213 −10
    meetMother(g);
    const need = g === 'f' ? 50 : 65;
    skills.speech = need - 1;
    expect(disabled(peek('ch2_mother_static'), 'Голос зовёт именно меня')).toBe(true);
    skills.speech = need;
    expect(disabled(peek('ch2_mother_static'), 'Голос зовёт именно меня')).toBe(false);
  });

  it('старые друзья: Марта посылает к Вику и роняет корзину, Расти уходит от ответа', () => {
    begin(g, { act1_choice: 'conspire', 'tut:skip': true });
    setFlag('ch2_jammer_down', true);
    finish('assault');
    expect(has(peek('mentor_rusty'), 'двести тринадцать')).toBe(true);
    talk('elder_marta', 'двести тринадцать', 'Пойду.');
    expect(getFlag('marta_flinch')).toBe(true);
  });

  it('Ися: правда девочке или Матери', () => {
    begin(g);
    talk('ch2_static_child', 'Откуда ты слышишь', 'Пока, Ися.');
    talk('ch2_ct_cradle', 'Снять бирку.');
    expect(getQuestState('ch2_side_static_child')?.stage).toBe('tell');
    skills.medicine = 50;
    talk('ch2_static_child', 'Дай осмотрю', 'Не знаю. Но я узнаю.');
    expect(getQuestState('ch2_side_static_child')?.outcome).toBe('truth');
    expect(getFlag('clue_static_child')).toBe(true);
  });

  it('Ися без навыков: сказать Матери', () => {
    begin(g);
    talk('ch2_static_child', 'Откуда ты слышишь', 'Пока, Ися.');
    talk('ch2_ct_cradle', 'Снять бирку.');
    meetMother(g);
    talk('ch2_mother_static', 'откуда пришла Ися', 'Значит, она дитя Голоса.');
    expect(getQuestState('ch2_side_static_child')?.outcome).toBe('voice');
  });

  it('медь с мачт: отдать Жаворонку или сдать её', () => {
    begin(g);
    talk('ch2_scav_lark', 'Есть работа?', 'Бывай.');
    talk('ch2_rf_copper', 'Срезать кусачками');
    talk('ch2_scav_lark', 'Медь у меня.', 'Бывай.');
    expect(getQuestState('ch2_side_mast_salvage')?.outcome).toBe('copper');
    expect(getFlag('ch2_lark_friend')).toBe(true);
    expect(getFlag('ch2_lark_map')).toBe(true);
    clearGame();
    begin(g);
    talk('ch2_scav_lark', 'Есть работа?', 'Бывай.');
    talk('ch2_keeper_dorn', 'Ваши мачты собирается', 'Она за станом', 'Не буду мешать.');
    expect(getQuestState('ch2_side_mast_salvage')?.outcome).toBe('betrayed');
    expect(getFlag('ch2_lark_friend')).toBe(false);
  });

  it('отшельник: пять пучков из двух луж, потом переезд в Колодец', () => {
    begin(g);
    talk('ch2_ash_hermit', 'Принесу тебе лишайник.', 'Бывай, дед.');
    talk('ch2_ar_puddle', 'Собрать лишайник.');
    talk('ch2_rf_puddle', 'Собрать лишайник.');
    expect(items('ch2_ash_lichen')).toBeGreaterThanOrEqual(5);
    notify({ type: 'talk', npcId: 'ch2_ash_hermit' });
    expect(questStatus('ch2_side_ash_hermit')).toBe('completed');
    expect(items('ch2_rad_brew')).toBeGreaterThanOrEqual(2);
    skills.medicine = 60;
    talk('ch2_ash_hermit', 'У тебя лёгкие хрипят.');
    expect(getFlag('ch2_hermit_moved')).toBe(true);
  });

  it('жители: Жаворонок переходит в стан, отщепенцы на тракте только после боя у вышки', () => {
    begin(g);
    expect(rosterFor(getGame(), 'ch2_listeners_camp')).not.toContain('ch2_scav_lark');
    setFlag('ch2_lark_met', true);
    expect(rosterFor(getGame(), 'ch2_listeners_camp')).toContain('ch2_scav_lark');
    expect(activeForces('ch2_ash_road')).toEqual([]);
    setFlag('act1_tower_hostile', true);
    expect(activeForces('ch2_ash_road').map((f) => f.id)).toEqual(['zealots']);
  });
});

describe('глава 2: эпизоды по полу', () => {
  it('героиня: имя Дочери эфира — ключ сразу, Слушающие союзники при любой записи', () => {
    begin('f');
    skills.speech = 50;
    talk('ch2_mother_static', 'Я принимаю имя.');
    expect(getFlag('ch2_g_daughter_of_ether')).toBe(true);
    talk('ch2_bc_door', 'Вставить ключ эфира.');
    finish('listeners', 'broadcast');
    expect(getFlag('ch2_listeners_fate')).toBe('allied');
  });

  it('героиня: отказ с уважением оставляет разговор о двери', () => {
    begin('f');
    skills.speech = 65;
    talk('ch2_mother_static', 'Я не ваша дочь.');
    expect(getFlag('ch2_g_heir_offer')).toBe(true);
    expect(getFlag('ch2_g_daughter_of_ether')).toBeFalsy();
    if (!items('ch2_ether_key')) talk('ch2_mother_static', 'Голос зовёт именно меня');
    talk('ch2_bc_door', 'Вставить ключ эфира.');
    finish('listeners');
  });

  it('герой: вера — Вестник, а не наследник', () => {
    begin('m');
    skills.speech = 65;
    talk('ch2_mother_static', 'Голос зовёт именно меня');
    expect(getFlag('ch2_g_heir_offer')).toBeUndefined();
    expect(getFlag('ch2_mother_trust')).toBe(true);
    talk('ch2_bc_door', 'Вставить ключ эфира.');
    finish('listeners');
  });

  it('герой: обет немоты; слово вслух его ломает', () => {
    begin('m');
    attrs.end = 6;
    talk('ch2_lc_vow', 'Молча встать в круг.', 'Молчать.', 'Молчать.', 'Выстоять.');
    expect(getFlag('ch2_g_silent_brother')).toBe(true);
    finish('vow');
    clearGame();
    begin('m');
    talk('ch2_lc_vow', 'Молча встать в круг.', '«Спасибо»');
    expect(getFlag('ch2_vow_failed')).toBe(true);
    expect(peek('ch2_lc_vow').choices).toHaveLength(0);
    expect(stage()).toBe('door');
  });

  it('героиню в круг молчания не берут', () => {
    begin('f');
    expect(peek('ch2_lc_vow').choices).toHaveLength(0);
  });
});
