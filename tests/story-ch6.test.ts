/** Глава 6 «Город Литеры»: все пути в Закрытый фонд и все вердикты за героя и героиню, побочные квесты, карта. */
import { afterEach, describe, expect, it } from 'vitest';
import { clearGame, getFlag, getGame, getRep, setFlag } from '../src/model/game';
import { loadHandmade } from '../src/maps/handmade';
import { questStatus } from '../src/quests';
import { currentView, endDialogue, inkVariable } from '../src/story';
import { setStoryBridge } from '../src/story/bridge';
import { activeForces } from '../src/world/storyForces';
import { storyEnemyEffects, storySpawns } from '../src/world/storySpawns';
import { locationSpawnsEnemies } from '../src/world/pois';
import { isZoneUnlocked } from '../src/world/zoneState';
import { ZONES, storyLocationSpec } from '../src/world/zones';
import { isWalkable } from '../src/worldgen/types';
import { attrs, enter, give, has, isDisabled, items, kill, outcome, peek, pick, residents, skills, stage, startGame, talk, type Gender } from './story-ch67-fixtures';
import { startDialogue } from '../src/story';

const Q = 'ch6_main_letter';
const FEOFAN = 'ch6_high_keeper_feofan';
const GENDERS: Gender[] = ['m', 'f'];
const BASE = { act1_done: true, ch2_done: true, ch3_done: true, ch4_done: true, ch5_done: true, ch2_voice_answer: 'refuse' };

/** До стадии `stacks`: приглашение, Скрипторий, Феофан, Илья. */
function reachStacks(gender: Gender, flags: Record<string, string | number | boolean> = {}, money = 0): void {
  startGame(gender, {}, money);
  give('ch3_choir_key');
  for (const [k, v] of Object.entries({ ...flags, ...BASE })) setFlag(k, v);
  expect(questStatus(Q)).toBe('active');
  enter('ch6_scriptorium');
  talk(FEOFAN, FEOFAN, 'Мне пора');
  expect(stage(Q)).toBe('request');
  talk('ch6_ilya', 'scribe_ilya', 'Береги себя');
  expect(stage(Q)).toBe('stacks');
}

function finish(result: string): void {
  expect(outcome(Q)).toBe(result);
  expect(questStatus(Q)).toBe('completed');
  expect(getFlag('ch6_order_fate')).toBe(result);
  expect(getFlag('ch6_done')).toBe(true);
  expect(isZoneUnlocked(getGame().flags, ZONES.find((z) => z.id === 'zone_ch7')!)).toBe(true);
}

afterEach(() => {
  if (currentView()) endDialogue();
  setStoryBridge(null);
  clearGame();
});

describe.each(GENDERS)('глава 6, пол %s', (g) => {
  it('A. бой: штурм, Переплётчик, терминал разбит', () => {
    reachStacks(g);
    const order = getRep('order');
    talk('ch6_sc_stacks_door', undefined, 'Прорваться силой');
    expect(getFlag('ch6_way')).toBe('assault');
    expect(getFlag('ch6_feofan_fate')).toBe('fled');
    expect(getRep('order')).toBe(order - 40);
    expect(stage(Q)).toBe('letter');
    expect(peek('ch6_ss_letter').ended).toBe(true);
    expect(getFlag('clue_nabat_alive')).toBeFalsy();
    kill('ch6_boss_binder');
    expect(getFlag('ch6_binder_dead')).toBe(true);
    talk('ch6_ss_letter', undefined, 'Открыть книгу', 'Разбить терминал');
    finish('purged');
    expect(residents('ch6_scriptorium')).toEqual(['ch6_catalog']);
    expect(residents('ch6_readers_den')).toContain('scribe_ilya');
    // героиня — на одну волну больше
    expect(activeForces('ch6_sealed_stacks').map((f) => f.id)).toEqual(g === 'f' ? ['charter'] : []);
  });

  it('B. катакомбы с Читателями, вердикт через Нину', () => {
    reachStacks(g);
    skills.lockpick = g === 'f' ? 50 : 60;
    skills.stealth = g === 'f' ? 60 : 75;
    attrs.per = 7;
    enter('ch6_readers_den');
    talk('ch6_reader_nina', 'ch6_reader_nina', 'Мне нужно в Закрытый фонд', 'Пойду');
    expect(!!getFlag('ch6_g_sisters')).toBe(g === 'f');
    let v = startDialogue('ch6_cc_passage');
    expect(isDisabled(v, 'Вскрыть нижний замок')).toBeFalsy();
    v = pick(v, 'Вскрыть нижний замок');
    if (g === 'm') v = pick(v, 'Высмотреть проволоку');
    v = pick(v, 'Проскользнуть');
    endDialogue();
    expect(getFlag('ch6_way')).toBe('readers');
    expect(getFlag('ch6_readers_ally')).toBe(true);
    expect(getFlag('ch6_stacks_alarm')).toBeFalsy();
    expect(stage(Q)).toBe('letter');
    talk('ch6_ss_letter', undefined, 'Открыть книгу', 'Снять копию', 'Уйти');
    expect(stage(Q)).toBe('verdict');
    talk('ch6_reader_nina', 'ch6_reader_nina', 'Литера — это терминал', 'Печатай');
    finish('readers');
    expect(getFlag('ch6_feofan_fate')).toBe('ruling');
  });

  it('B без навыков: шумно, но проходимо', () => {
    reachStacks(g);
    talk('ch6_reader_nina', 'ch6_reader_nina', 'Мне нужно в Закрытый фонд', 'Пойду');
    let v = startDialogue('ch6_cc_passage');
    expect(isDisabled(v, 'Вскрыть нижний замок')).toBe(true);
    v = pick(v, 'Протиснуться');
    if (g === 'm') v = pick(v, 'Идти напролом');
    pick(v, 'Проскользнуть');
    endDialogue();
    expect(getFlag('ch6_way')).toBe('readers');
    expect(activeForces('ch6_sealed_stacks').map((f) => f.id)).toEqual(['alarm']);
  });

  it('C. суд Капитула: порог падает от улик, во главе Ордена Илья', () => {
    reachStacks(g, { clue_nabat_name: true, clue_litera_n: true, clue_choir_minds: true, clue_storm_shield: true, clue_last_broadcast: true }, 200);
    skills.speech = 48;
    let v = startDialogue('ch6_sc_bell');
    v = pick(v, 'на свечи');
    expect(isDisabled(v, 'Требую открыть фонд')).toBe(true);
    for (const e of ['Военную сеть звали', 'На обложке вашей Литеры', '«Хор» — это люди', 'запись последнего выпуска', 'Бури — это щит']) v = pick(v, e);
    expect(v.choices.find((c) => c.text.includes('Требую'))?.check).toMatchObject({ skill: 'speech', value: 48, ok: true });
    pick(v, 'Требую открыть фонд');
    endDialogue();
    expect(getFlag('ch6_way')).toBe('trial');
    expect(getFlag('ch6_order_schism')).toBe(true);
    expect(getFlag('ch6_feofan_fate')).toBe('deposed');
    expect(getFlag('ch6_ilya_keeper')).toBe(true);
    expect(stage(Q)).toBe('letter');
    talk('ch6_ss_letter', undefined, 'Открыть книгу');
    finish('schism');
  });

  it('D. взлом: служебный лифт, канал перерезан, Орден слеп', () => {
    reachStacks(g);
    skills.speech = 60;
    skills.electronics = 65;
    talk('ch6_catalog', 'ch6_catalog', 'Как попасть к изделию', 'Открой сервисный лифт');
    expect(getFlag('ch6_way')).toBe('hack');
    let v = startDialogue('ch6_ss_letter');
    v = pick(v, 'Открыть книгу');
    expect(v.choices.find((c) => c.text.includes('Перерезать'))?.check?.value).toBe(65);
    v = pick(v, 'Перерезать');
    pick(v, 'Оставить Феофана наедине');
    endDialogue();
    expect(getFlag('ch6_nabat_cut')).toBe(true);
    expect(getFlag('ch6_nabat_fooled')).toBeFalsy();
    finish('blind');
  });

  it('D. поддельный ключ: нужен образец, 75 вместо 90', () => {
    reachStacks(g);
    skills.electronics = 75;
    talk('ch6_catalog', 'ch6_catalog', 'Вскрыть щиток');
    talk('ch6_ss_letter', undefined, 'Открыть книгу', 'Скормить', 'Оставить Феофана наедине');
    expect(getFlag('ch6_nabat_fooled')).toBe(true);
    finish('blind');
  });

  it('E. ключ отдан: Орден — марионетка', () => {
    reachStacks(g);
    const [order, voice] = [getRep('order'), getRep('voice')];
    talk(FEOFAN, FEOFAN, 'Насчёт ключа-частоты', 'Отдать ключ Феофану');
    expect(getFlag('ch6_key_given')).toBe(true);
    expect(items('ch3_choir_key')).toBe(0);
    expect([getRep('order'), getRep('voice')]).toEqual([order + 30, voice - 30]);
    talk('ch6_ss_letter', undefined, 'Открыть книгу', 'Закрыть книгу');
    finish('puppet');
  });

  it('без навыков и денег тупика нет: копия «Литеры» уходит к Нине', () => {
    reachStacks(g);
    talk('ch6_reader_nina', 'ch6_reader_nina', 'Мне нужно в Закрытый фонд', 'Пойду');
    talk('ch6_cc_passage', undefined, 'Протиснуться', ...(g === 'm' ? ['Идти напролом'] : []), 'Проскользнуть');
    talk('ch6_ss_letter', undefined, 'Открыть книгу', 'Снять копию', 'Уйти');
    talk('ch6_reader_nina', 'ch6_reader_nina', 'Литера — это терминал', 'Печатай');
    finish('readers');
  });
});

describe('глава 6: эпизоды по полу', () => {
  it('герой: посвящение в братья открывает фонд, Илья обижен, но свидетельствует', () => {
    reachStacks('m');
    skills.speech = 60;
    attrs.int = 6;
    talk(FEOFAN, FEOFAN, 'хочу служить Литере', 'Принять обет', 'канон наизусть');
    expect(getFlag('ch6_way')).toBe('initiate');
    expect(getFlag('ch6_g_brother')).toBe(true);
    talk('ch6_ilya', 'scribe_ilya', 'Ты на меня не смотришь', 'Береги себя');
    expect(getFlag('ch6_ilya_witness')).toBe(true);
    skills.speech = 65;
    let v = startDialogue('ch6_sc_bell');
    v = pick(v, 'печать — формальность');
    v = pick(v, 'Свидетель — писарь Илья');
    expect(inkVariable('ch6_trial_bonus')).toBe(20);
    endDialogue();
  });

  it('герой: провал на исповеди превращает посвящение в штурм', () => {
    reachStacks('m');
    talk(FEOFAN, FEOFAN, 'хочу служить Литере', 'Принять обет');
    expect(getFlag('ch6_way')).toBe('assault');
    expect(getFlag('ch6_order_hostile')).toBe(true);
    expect(getFlag('ch6_g_brother')).toBeFalsy();
  });

  it('героине посвящение не предлагают, зато устав поворачивается против Феофана', () => {
    reachStacks('f', {}, 200);
    expect(has(peek(FEOFAN, FEOFAN), 'хочу служить Литере')).toBe(false);
    skills.speech = 70;
    let v = startDialogue('ch6_sc_bell');
    v = pick(v, 'на свечи');
    v = pick(v, 'Твоя «Литера» писана');
    pick(v, 'Требую открыть фонд');
    endDialogue();
    expect(getFlag('ch6_g_charter')).toBe(true);
    expect(getFlag('ch6_women_allowed')).toBe(true);
  });
});

describe('глава 6: побочные квесты', () => {
  it.each(GENDERS)('запрещённая книга доходит до Глеба (%s)', (g) => {
    reachStacks(g);
    talk('ch6_reader_nina', 'ch6_reader_nina', 'Чем помочь', 'Вынесу', 'Пойду');
    skills.lockpick = 70;
    talk('ch6_sc_vault', undefined, 'Вскрыть решётку');
    talk('ch6_reader_nina', 'ch6_reader_nina', 'Вот «Учебник агронома»', 'Пойду');
    talk('farmer_gleb', 'farmer_gleb', 'Тебе книга');
    expect(getFlag('ch6_agronomy_book')).toBe(true);
    expect(items('ch6_agronomy_book')).toBe(0);
    expect(outcome('ch6_side_forbidden_book')).toBe('grown');
  });

  it('паспорт «Каталога» возвращён: робот уходит к Читателям', () => {
    reachStacks('m');
    talk('ch6_catalog', 'ch6_catalog', 'Что?', 'Я поищу', 'Ничего не нужно');
    skills.lockpick = 65;
    talk('ch6_bt_safe', undefined, 'Вскрыть сейф');
    expect(stage('ch6_side_catalog')).toBe('give');
    talk('ch6_catalog', 'ch6_catalog', 'Книга № 1');
    expect(outcome('ch6_side_catalog')).toBe('freed');
    expect(residents('ch6_scriptorium')).not.toContain('ch6_catalog');
    expect(residents('ch6_readers_den')).toContain('ch6_catalog');
  });

  it.each([
    ['Ася вытащила', 'surrendered', {}],
    ['тоже чей-то словарь', 'surrendered', { speech: 70 }],
    ['Ночью переставить', 'redirected', { stealth: 70 }],
  ] as const)('Колокольня: «%s» → %s', (line, result, sk) => {
    reachStacks('f');
    talk('ch6_reader_asya', 'ch6_reader_asya', 'Кто стреляет', 'Что ему сказать', 'Бывай');
    Object.assign(skills, sk);
    talk('ch6_heretic_luka', 'ch6_heretic_luka', line);
    expect(getFlag('ch6_luka_outcome')).toBe(result);
    expect(outcome('ch6_side_bell_tower')).toBe(result);
    expect(items('ch6_scribe_rifle')).toBe(1);
  });
});

describe('глава 6: локации', () => {
  it('Скрипторий: ручная карта, жители на местах, объекты на проходимых клетках', () => {
    reachStacks('m');
    const hm = loadHandmade('ch6_scriptorium');
    for (const p of storyLocationSpec('ch6_scriptorium')!.pois!) expect(isWalkable(hm.map, p.x!, p.y!), p.id).toBe(true);
    expect(hm.signs.every((s) => !!s.en)).toBe(true);
    expect(residents('ch6_scriptorium')).toEqual(['ch6_catalog', 'ch6_high_keeper_feofan', 'ch6_steward_pakhom', 'scribe_ilya']);
    const def = getGame().world.locations.ch6_scriptorium!;
    expect(def.handmadeMap).toBe('ch6_scriptorium');
    expect(locationSpawnsEnemies(def, false)).toBe(false);
    setFlag('ch6_order_hostile', true);
    expect(locationSpawnsEnemies(def, false)).toBe(true);
  });

  it('Переплётчик стоит в фонде только после штурма; Михей приходит, если рассказал о букве', () => {
    reachStacks('m');
    const map = loadHandmade('ch6_scriptorium').map;
    const bosses = (): number => storySpawns({ id: 'ch6_sealed_stacks' } as never, map, []).filter((s) => s.enemyDefId === 'ch6_boss_binder').length;
    expect(bosses()).toBe(0);
    setFlag('ch6_way_assault', true);
    expect(bosses()).toBe(1);
    setFlag('ch6_binder_dead', true);
    const all = storySpawns({ id: 'ch6_sealed_stacks' } as never, map, []);
    expect(storyEnemyEffects({ id: 'ch6_sealed_stacks' }, all).remove).toHaveLength(1);
    expect(residents('ch6_readers_den')).not.toContain('ch5_brother_mikhey');
    setFlag('clue_litera_n', true);
  });

  it('у Колодца Илья один раз зовёт в Скрипторий, потом ведёт обычный разговор', () => {
    startGame('m', BASE);
    expect(peek('scribe_ilya', 'scribe_ilya').lines.join(' ')).toContain('Скрипторий');
    expect(peek('scribe_ilya', 'scribe_ilya').choices.length).toBeGreaterThan(0);
  });

  it('Вик отвечает на новость о «Набате»', () => {
    startGame('m', { ...BASE, clue_nabat_alive: true });
    expect(talk('radio_vik.hub', 'radio_vik', 'Военная сеть').lines.join(' ')).toContain('хуже Голоса');
  });
});
