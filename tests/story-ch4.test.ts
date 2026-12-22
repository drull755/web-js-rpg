/** Глава 4 «Затон»: все пути, судьбы спящих, развилка по полу, побочные квесты, открытие зоны 5. */
import { afterEach, describe, expect, it } from 'vitest';
import { clearGame, getFlag, getGame, getRep, setFlag, setWorldGenerator } from '../src/model/game';
import { questStatus } from '../src/quests';
import { currentView, endDialogue, setStorySource } from '../src/story';
import { setStoryBridge } from '../src/story/bridge';
import { compileInk } from '../src/story/compile';
import { generateWorld } from '../src/world';
import { activeForces } from '../src/world/storyForces';
import { isZoneUnlocked, installZones, syncZones, uninstallZones } from '../src/world/zoneState';
import { getZone, zoneOpenFlag } from '../src/world/zones';
import { attrs, enter, give, has, isDisabled, items, outcome, peek, residents, skills, stage, startGame, talk, type Gender } from './story-ch67-fixtures';
import { GENDERS, walkBoth, zoneKnots } from './story-ch45-fixtures';

interface NodeFs {
  readFileSync(p: string, enc: 'utf8'): string;
}
const fsName = 'node:fs';
const fs = (await import(/* @vite-ignore */ fsName)) as NodeFs;
const STORY_DIR = new URL('../content/story/', import.meta.url).pathname;

const Q = 'ch4_main_backwater';
const SABINA = 'ch4_doctor_sabina';
const NODE = 'ch4_node_zaton';
const YAKOV = 'ch4_ferryman_yakov';
const REED = 'ch4_pirate_reed';
type Flags = Record<string, string | number | boolean>;
const DONE: Flags = { act1_done: true, ch2_done: true, ch3_done: true };

/** До стадии `inside`: посёлок и Сабина. */
function reachInside(g: Gender, flags: Flags = {}, money = 0): void {
  startGame(g, {}, money);
  for (const [k, v] of Object.entries({ ...flags, ...DONE })) setFlag(k, v);
  expect(questStatus(Q)).toBe('active');
  enter('ch4_woken_village');
  talk(SABINA, SABINA, 'До встречи');
  expect(stage(Q)).toBe('inside');
}
const reveal = (): void => {
  talk('ch4_zs_choir_console', undefined, 'Отойти');
  expect(getFlag('clue_choir_minds')).toBe(true);
};
/** Пульт: решение по спящим; глава закрыта, зона 5 открыта. */
function finish(choice: string, result: string): void {
  expect(stage(Q)).toBe('fate');
  talk('ch4_zs_choir_console', undefined, 'Решить судьбу', choice);
  ended(result);
}
function ended(result: string): void {
  expect(getFlag('ch4_sleepers')).toBe(result);
  expect(outcome(Q)).toBe(result);
  expect(questStatus(Q)).toBe('completed');
  expect(getFlag('ch4_done')).toBe(true);
  expect(isZoneUnlocked(getGame().flags, getZone('zone_ch5')!)).toBe(true);
}

afterEach(() => {
  if (currentView()) endDialogue();
  setStoryBridge(null);
  uninstallZones();
  setWorldGenerator(null);
  clearGame();
});

describe.each(GENDERS)('глава 4, пол %s', (g) => {
  it('A. бой: шлюз, Матка мертва, 60 капсул потеряно', () => {
    reachInside(g);
    talk('ch4_zs_airlock', undefined, 'с боем');
    expect(stage(Q)).toBe('choir');
    reveal();
    expect(stage(Q)).toBe('flood');
    expect(activeForces('ch4_zaton_station').map((f) => f.id)).toContain('brood');
    setFlag('ch4_brood_dead', true);
    finish('Никого не будить', 'preserved');
    expect(getFlag('ch4_way')).toBe('purge');
    expect(getFlag('ch4_capsules_lost')).toBe(60);
    expect(getRep('voice')).toBe(15);
    expect(getRep('woken')).toBe(-10);
  });

  it('A. оглушённые утопленники спасают капсулы: 6 из них — потеряно 30', () => {
    reachInside(g, { ch4_drowned_spared: 6 });
    talk('ch4_zs_airlock', undefined, 'с боем');
    reveal();
    setFlag('ch4_brood_dead', true);
    finish('кто сам просится', 'partial');
    expect(getFlag('ch4_capsules_lost')).toBe(30);
    expect(getRep('woken')).toBe(10);
  });

  it('B. шахты: нырок, утопленники, аварийный сброс', () => {
    reachInside(g);
    Object.assign(skills, { survival: 100, stealth: 100, repair: 55 });
    talk('ch4_dv_shaft', undefined, 'нырнуть', 'не поднимая волны', 'Разобрать привод');
    expect(getFlag('ch4_way')).toBe('vents');
    expect(getFlag('ch4_pumps_fixed')).toBe(true);
    reveal();
    finish('Никого не будить', 'preserved');
    expect(getFlag('ch4_capsules_lost')).toBeUndefined();
  });

  it('B. без навыков шахты тоже проходятся, но больно', () => {
    reachInside(g);
    getGame().player.character.hp = 60;
    talk('ch4_dv_shaft', undefined, 'нырнуть', 'Поднырнуть', 'по четверть оборота');
    expect(getFlag('ch4_pumps_fixed')).toBe(true);
    expect(getGame().player.character.hp).toBe(10);
  });

  it('C. узел: скидки за улики, утопленники уходят, вода остановлена', () => {
    reachInside(g, { clue_choir_map: true, clue_213: true });
    skills['speech'] = 49;
    const honest = g === 'f' ? 'Я не Ната' : 'Я не Лев';
    expect(isDisabled(talk(NODE, NODE, honest), 'новым смотрителем')).toBe(true);
    skills['speech'] = 50;
    talk(NODE, NODE, 'новым смотрителем', 'Мне пора');
    expect(getFlag('ch4_way')).toBe('node_talk');
    expect(getFlag('clue_heir_cradle')).toBe(true);
    expect(getRep('voice')).toBe(10);
    expect(stage(Q)).toBe('choir');
    reveal();
    expect(stage(Q)).toBe('fate');
    finish('Никого не будить', 'preserved');
  });

  it('D. Сабина: партии по 20, протокол, пробуждение всех', () => {
    reachInside(g, { act1_sleepers_alive: true });
    talk(SABINA, SABINA, 'можно разбудить', 'Собирайтесь', 'До встречи');
    talk('ch4_zs_airlock', undefined, 'Впустить Сабину');
    Object.assign(skills, { medicine: 100, repair: 100 });
    talk('ch4_zs_choir_console', undefined, 'первую партию', 'Отойти');
    expect(getFlag('ch4_wake_protocol')).toBe(true);
    expect(items('ch4_wake_notes')).toBe(1);
    talk('ch4_zs_pumps', undefined, 'Перебрать насосы');
    finish('Разбудить всех.', 'woken');
    expect(getFlag('ch4_way')).toBe('wake');
    expect(getFlag('ch4_capsules_lost')).toBeUndefined();
    expect(getRep('woken')).toBe(45);
    expect(getRep('voice')).toBe(-20);
  });

  it('D. без Медицины протокол всё равно записан, но 20 капсул погасло', () => {
    reachInside(g, { ch4_wake_agreed: true });
    talk('ch4_zs_airlock', undefined, 'Впустить Сабину');
    talk('ch4_zs_choir_console', undefined, 'первую партию', 'Отойти');
    expect(getFlag('ch4_wake_protocol')).toBe(true);
    expect(getFlag('ch4_capsules_lost')).toBe(20);
  });

  it('E. насосы Ржавых: отдать людей', () => {
    reachInside(g, { ch3_rust_ally: true });
    talk(YAKOV, YAKOV, 'Передай весть Вере', 'Бывай');
    talk('ch4_zs_airlock', undefined, 'знак барже');
    talk('ch4_zs_pumps', undefined, 'Подключить дизели', 'на тридцать человек');
    expect(getFlag('ch4_way')).toBe('rust_pumps');
    expect(getFlag('ch4_workers_given')).toBe(true);
    expect([getRep('woken'), getRep('rust')]).toEqual([-20, 15]);
    reveal();
    finish('кто сам просится', 'partial');
  });

  it('E. насосы Камыша за 400 жетонов, людей не отдать', () => {
    reachInside(g, {}, 600);
    talk(REED, REED, 'Нужны дизельные насосы', 'Уйти');
    expect(getGame().player.inventory.money).toBe(200);
    talk('ch4_zs_airlock', undefined, 'знак барже');
    skills['speech'] = 70;
    talk('ch4_zs_pumps', undefined, 'Подключить дизели', 'Людей не дам');
    expect(getFlag('ch4_workers_given')).toBeUndefined();
    reveal();
    finish('Разбудить всех без протокола', 'woken');
    expect(getFlag('ch4_capsules_lost')).toBe(20);
  });

  it('сердечник: спящие гибнут, Яков отвозит его Ордену за 600', () => {
    reachInside(g);
    for (const f of ['ch4_way_vents', 'ch4_pumps_fixed']) setFlag(f, true);
    setFlag('ch4_way', 'vents');
    reveal();
    skills['electronics'] = 70;
    talk('ch4_zs_core', undefined, 'Вынуть сердечник', 'Подтвердить');
    ended('core_taken');
    expect([getRep('order'), getRep('voice'), getRep('woken')]).toEqual([20, -30, -40]);
    talk(YAKOV, YAKOV, 'посылку Дорну', 'Отдать сердечник');
    expect(getGame().player.inventory.money).toBe(600);
    expect(items('ch4_zaton_core')).toBe(0);
  });

  it('квест закрывается, даже если станцию прошли раньше разговора с Сабиной', () => {
    startGame(g, DONE);
    talk('ch4_zs_airlock', undefined, 'с боем');
    setFlag('ch4_brood_dead', true);
    talk('ch4_zs_choir_console', undefined, 'Решить судьбу', 'Никого не будить');
    enter('ch4_woken_village');
    talk(SABINA, SABINA, 'До встречи');
    ended('preserved');
  });

  it('побочка «Плоскодонка»: ремонт или канистры, переправа открыта', () => {
    startGame(g, DONE);
    talk(YAKOV, YAKOV, 'Лодка у тебя на ходу', 'Бывай');
    if (g === 'm') {
      skills['repair'] = 100;
      talk(YAKOV, YAKOV, 'гляну мотор', 'Бывай');
    } else {
      give('ch4_fuel_can', 3);
      talk(YAKOV, YAKOV, 'Бывай');
      expect(items('ch4_fuel_can')).toBe(0);
    }
    expect(outcome('ch4_side_ferry')).toBe('running');
    expect(getFlag('ch4_ferry_open')).toBe(true);
    talk(YAKOV, YAKOV, 'обещал историю', 'Бывай');
    expect(getFlag('clue_heir_cradle')).toBe(true);
  });

  it.each([
    ['bought', ['Выкупить пленных', 'Уйти']],
    ['hired', ['Перевозчиком ты заработаешь', 'Уйти']],
    ['beaten', []],
  ] as [string, string[]][])('побочка «Король камышей»: %s', (way, picks) => {
    reachInside(g, {}, 300);
    skills['speech'] = 70;
    talk(SABINA, SABINA, 'У вас все на месте', 'До встречи');
    if (way === 'beaten') {
      talk(REED, REED, 'Открывай клетку');
      expect(activeForces('ch4_reed_maze').map((f) => f.id)).toEqual(['band']);
      setFlag('ch4_pirates_beaten', true);
      expect(activeForces('ch4_reed_maze')).toEqual([]);
      talk(REED, REED, 'Бывай');
    } else talk(REED, REED, ...picks);
    expect(getFlag('ch4_captives')).toBe(way);
    expect(getRep('woken')).toBe(10);
    talk(SABINA, SABINA, 'Шестеро вернулись', 'До встречи');
    expect(outcome('ch4_side_reed_king')).toBe(way);
  });

  it('побочка «Колыбельная»: 4 страницы, водолазный костюм; допеть можно и после решения', () => {
    for (const fate of [undefined, 'preserved', 'woken']) {
      reachInside(g);
      talk(NODE, NODE, g === 'f' ? 'Я не Ната' : 'Я не Лев', 'начинаешь сначала', 'Мне пора');
      give('ch4_lullaby_page', 4);
      expect(stage('ch4_side_lullaby')).toBe('sing');
      if (fate) setFlag('ch4_sleepers', fate);
      const v = talk(NODE, NODE, 'все четыре страницы');
      expect(v.lines.length).toBeGreaterThan(0);
      expect(outcome('ch4_side_lullaby')).toBe('sung');
      expect(items('ch4_diving_suit')).toBe(1);
      expect(items('ch4_lullaby_page')).toBe(0);
    }
  });
});

describe('глава 4: развилка по полу', () => {
  it('героиня назвалась Натой: узел уступает без проверки уговора, колыбельная по одной странице', () => {
    reachInside('f');
    skills['speech'] = 55;
    give('ch4_lullaby_page', 1);
    talk(NODE, NODE, 'Я вернулась, мама', 'Мне пора');
    expect(getFlag('ch4_g_played_nata')).toBe(true);
    expect(getFlag('clue_heir_cradle')).toBe(true);
    expect(getFlag('ch4_node_yielded')).toBe(true);
    expect(items('ch4_diving_suit')).toBe(1);
  });

  it('герой назвался Львом: сброс в шахтах отпущен; провал делает узел недоверчивым', () => {
    reachInside('m');
    skills['speech'] = 100;
    talk(NODE, NODE, 'Назваться Львом', 'Мне пора');
    expect(getFlag('ch4_g_called_lev')).toBe(true);
    skills['survival'] = 100;
    talk('ch4_dv_shaft', undefined, 'нырнуть', 'Поднырнуть', 'Колесо уже отпущено');
    expect(getFlag('ch4_pumps_fixed')).toBe(true);
    reachInside('m');
    talk(NODE, NODE, 'Назваться Львом', 'Мне пора');
    expect(getFlag('ch4_lev_exposed')).toBe(true);
    skills['speech'] = 79;
    expect(isDisabled(peek(NODE, NODE), 'новым смотрителем')).toBe(true);
    skills['speech'] = 80;
    expect(isDisabled(peek(NODE, NODE), 'новым смотрителем')).toBeFalsy();
  });

  it('чужая развилка не видна', () => {
    reachInside('m');
    expect(has(peek(NODE, NODE), 'мама')).toBe(false);
    reachInside('f');
    expect(has(peek(NODE, NODE), 'Львом')).toBe(false);
  });
});

describe('глава 4: мир и последствия', () => {
  it('Гусь прячется у Якова только после изгнания и называет код насосной', () => {
    startGame('m', DONE);
    expect(residents('ch4_ferry_landing')).toEqual([YAKOV]);
    setFlag('ch3_gus_fate', 'exiled');
    expect(residents('ch4_ferry_landing')).toEqual(['ch3_dockmaster_gus', YAKOV]);
    talk('ch4_guest_gus', 'ch3_dockmaster_gus', 'Сиди тихо');
    expect(getFlag('ch4_gus_code')).toBe(true);
  });

  it('если Голос выключен, на станции лишняя стая — пока узел не уступил', () => {
    startGame('m', { ...DONE, act1_voice_off: true });
    expect(activeForces('ch4_zaton_station').map((f) => f.id)).toEqual(['brood', 'hoarse']);
    setFlag('ch4_node_yielded', true);
    expect(activeForces('ch4_zaton_station').map((f) => f.id)).toEqual(['brood']);
  });

  it('mercy_score считает оглушённых утопленников', () => {
    startGame('m');
    const src = ['externals.ink', 'common.ink'].map((f) => fs.readFileSync(STORY_DIR + f, 'utf8')).join('\n');
    setStorySource(compileInk(`${src}\n=== probe ===\nсчёт {mercy_score()}\n-> END\n`, 'probe').json);
    const score = (): string => peek('probe').lines.join(' ');
    expect(score()).toContain('счёт 0');
    setFlag('ch4_drowned_spared', 2);
    expect(score()).toContain('счёт 0');
    setFlag('ch4_drowned_spared', 3);
    expect(score()).toContain('счёт 1');
    setStorySource(null);
  });

  it('ch3_done открывает зону 4, ch4_done — зону 5 на настоящей карте', () => {
    startGame('m');
    const game = getGame();
    game.world = generateWorld(1);
    installZones();
    syncZones(game);
    expect(game.flags[zoneOpenFlag('zone_ch4')]).toBeFalsy();
    setFlag('ch3_done', true);
    expect(game.flags[zoneOpenFlag('zone_ch4')]).toBe(true);
    expect(game.world.locations['ch4_ferry_landing']!.discovered).toBe(true);
    setFlag('ch4_done', true);
    expect(game.flags[zoneOpenFlag('zone_ch5')]).toBe(true);
    expect(game.world.locations['ch5_windbreak']!.discovered).toBe(true);
  });

  it('старые друзья говорят о «Хоре» и Нате', () => {
    startGame('m', { ...DONE, act1_choice: 'expose', clue_choir_minds: true, ch4_node_met: true, clue_heir_cradle: true });
    expect(talk('radio_vik', 'radio_vik', 'Это люди в капсулах').lines.join(' ')).toContain('двести человек');
    expect(talk('elder_marta', 'elder_marta', 'про Нату').lines.join(' ')).toContain('Она с рождения пела');
  });
});

describe('глава 4: каждый узел на двух языках', () => {
  const FATES = ['woken', 'preserved', 'partial', 'core_taken'];
  function setup(i: number): void {
    startGame(i % 2 ? 'f' : 'm', DONE, i % 3 ? 900 : 0);
    const k = i % 4 === 0 ? 0 : 100;
    for (const s of ['speech', 'repair', 'medicine', 'survival', 'stealth', 'electronics']) skills[s] = k;
    for (const a of ['int', 'str', 'per']) attrs[a] = k ? 9 : 4;
    if (i % 3 === 1) for (const it of ['ch4_staff_pass', 'ch4_zaton_core']) give(it);
    if (i % 3 === 1) give('ch4_pump_valve', 2);
    if (i % 5 > 1) give('ch4_lullaby_page', 4);
    if (i % 2) setFlag('ch3_rust_ally', true);
    if (i % 3) setFlag('ch3_gus_fate', 'exiled');
    if (i % 5 === 2) setFlag('ch4_wake_agreed', true);
    if (i % 5 === 3) setFlag('ch4_pump_deal', i % 2 ? 'rust' : 'reed');
    if (i % 4 > 1) setFlag('ch4_way', 'wake');
    if (i % 4 === 3) setFlag(i % 3 ? 'ch4_brood_dead' : 'ch4_pumps_fixed', true);
    if (i % 5 === 4) setFlag('clue_choir_minds', true);
    if (i % 7 === 6) setFlag('ch4_captives', ['bought', 'hired', 'beaten'][i % 3]!);
    if (i % 7 === 5) setFlag('ch4_pirates_beaten', true);
    if (i > 20) setFlag('ch4_sleepers', FATES[i % 4]!);
  }
  it.each(zoneKnots('zone_ch4'))('%s', (knot, npc) => {
    walkBoth(knot, npc, setup, 32);
  }, 60000);
});
