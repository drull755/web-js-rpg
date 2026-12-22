/** Глава 5 «Пыльная стена»: пять путей, судьба бури, развилка по полу, побочные квесты, погода, зона 6. */
import { afterEach, describe, expect, it } from 'vitest';
import { clearGame, getFlag, getGame, getRep, setCurrentLocation, setFlag } from '../src/model/game';
import { questStatus } from '../src/quests';
import { getWeather, setWeather } from '../src/rules/weather';
import { currentView, endDialogue } from '../src/story';
import { setStoryBridge } from '../src/story/bridge';
import { generateWorld } from '../src/world';
import { activeForces } from '../src/world/storyForces';
import { installZones, isZoneUnlocked, syncZones, uninstallZones } from '../src/world/zoneState';
import { getZone, zoneOpenFlag } from '../src/world/zones';
import { attrs, enter, give, has, isDisabled, items, outcome, peek, skills, stage, startGame, talk, type Gender } from './story-ch67-fixtures';
import { GENDERS, walkBoth, zoneKnots } from './story-ch45-fixtures';

const Q = 'ch5_main_dustwall';
const SAYAN = 'ch5_chief_sayan';
const ILGA = 'ch5_windreader_ilga';
const MIKHEY = 'ch5_brother_mikhey';
const ATMOS = 'ch5_station_atmos';
type Flags = Record<string, string | number | boolean>;
const DONE: Flags = { act1_done: true, ch2_done: true, ch3_done: true, ch4_done: true };

function reachCross(g: Gender, flags: Flags = {}, money = 0): void {
  startGame(g, {}, money);
  for (const [k, v] of Object.entries({ ...flags, ...DONE })) setFlag(k, v);
  expect(questStatus(Q)).toBe('active');
  enter('ch5_drifter_camp');
  talk(SAYAN, SAYAN, 'Ровного ветра');
  expect(stage(Q)).toBe('cross');
}
function reachEye(way: string): void {
  expect(getFlag('ch5_way')).toBe(way);
  expect(getFlag(`ch5_way_${way}`)).toBe(true);
  expect(stage(Q)).toBe('eye');
  expect(getFlag('reveal_ch5_storm_eye')).toBe(true);
  enter('ch5_storm_eye');
  talk(ATMOS, ATMOS, 'Я подумаю');
  expect(getFlag('clue_well_priority')).toBe(true);
  expect(stage(Q)).toBe('storm');
}
function ended(result: string): void {
  expect(getFlag('ch5_storm')).toBe(result);
  expect(outcome(Q)).toBe(result);
  expect(getFlag('ch5_done')).toBe(true);
  expect(isZoneUnlocked(getGame().flags, getZone('zone_ch6')!)).toBe(true);
}
function console_(choice: string, result: string): void {
  talk('ch5_se_console', undefined, choice);
  ended(result);
}

afterEach(() => {
  if (currentView()) endDialogue();
  setStoryBridge(null);
  uninstallZones();
  setWeather(null);
  clearGame();
});

describe.each(GENDERS)('глава 5, пол %s', (g) => {
  it('A. бой: Пасть мертва, дорога открыта, Саян уважает; буря остаётся', () => {
    reachCross(g);
    expect(activeForces('ch5_glass_dunes').map((f) => f.id)).toEqual(['maw']);
    setFlag('ch5_maw_dead', true);
    reachEye('assault');
    console_('Оставить бурю', 'kept');
    expect(getRep('voice')).toBe(10);
    talk(SAYAN, SAYAN, 'Пасть мертва', 'Ровного ветра');
    expect(getRep('drifters')).toBe(15);
  });

  it('A. дойти до купола, не убивая Пасть, тоже можно', () => {
    reachCross(g);
    enter('ch5_storm_eye');
    talk(ATMOS, ATMOS, 'Я подумаю');
    expect(getFlag('ch5_way')).toBe('assault');
    expect(stage(Q)).toBe('storm');
  });

  it('B. по песне: без неё стена разворачивает; провал — песок в глазах и засада, но дорога пройдена', () => {
    reachCross(g);
    expect(peek('ch5_wb_edge').ended).toBe(true);
    skills['speech'] = 60;
    talk(ILGA, ILGA, 'Научи меня песне', 'Я пойду');
    expect(items('ch5_wind_charm')).toBe(1);
    talk('ch5_wb_edge', undefined, 'Идти', 'Второй час', 'Третий час');
    expect(getFlag('ch5_walk_ambush')).toBe(true);
    expect(activeForces('ch5_windbreak').map((f) => f.id)).toEqual(['lost']);
    expect(JSON.stringify(getGame().player.character)).toContain('sand_eyes');
    reachEye('stormwalk');
    skills['electronics'] = 70;
    console_('Выключить Заслон', 'stopped');
    expect([getRep('drifters'), getRep('settlers'), getRep('voice')]).toEqual([10, 10, -25]);
  });

  it('B. чистый проход: ни засады, ни песка', () => {
    reachCross(g, { ch5_song: true });
    skills['survival'] = 100;
    talk('ch5_wb_edge', undefined, 'Идти', 'Второй час', 'Третий час');
    expect(getFlag('ch5_walk_ambush')).toBeUndefined();
    reachEye('stormwalk');
  });

  it('C. слово Саяну: 75, с дружбой Ржавых 85', () => {
    reachCross(g, { ch3_rust_ally: true });
    skills['speech'] = 84;
    expect(isDisabled(peek(SAYAN, SAYAN), 'Возьми меня словом')).toBe(true);
    skills['speech'] = 85;
    talk(SAYAN, SAYAN, 'Возьми меня словом', 'Ровного ветра');
    expect(getRep('drifters')).toBe(25);
    expect(getFlag('ch5_drifters_ally')).toBe(true);
    reachEye('drifters');
    skills['electronics'] = 85;
    console_('Сжать стену до кольца', 'narrowed');
    expect([getRep('drifters'), getRep('voice')]).toEqual([40, 5]);
  });

  it('C. гонка парусов: проигрыш можно повторить, победа даёт место на повозке', () => {
    reachCross(g);
    talk(SAYAN, SAYAN, 'Я хочу в гонку', 'Ровного ветра');
    talk('ch5_dc_track', undefined, 'Начать гонку', 'Оставить как есть', 'за чужим парусом', 'молиться', 'Ещё раз');
    expect(questStatus('ch5_side_sail_race')).toBe('active');
    skills['stealth'] = 100;
    talk('ch5_dc_track', undefined, 'Начать гонку', 'Оставить как есть', 'за чужим парусом', 'слепую сторону');
    expect(outcome('ch5_side_sail_race')).toBe('won');
    expect(getRep('drifters')).toBe(25);
    reachEye('drifters');
  });

  it('D. четыре маяка: пескоботы в сервисе, скидка за коды, станция холоднее', () => {
    reachCross(g);
    skills['electronics'] = 70;
    talk('ch5_bl_dispatch', undefined, 'сервисный режим');
    expect(activeForces('ch5_beacon_line')).toEqual([]);
    skills['electronics'] = 65;
    for (let i = 1; i <= 2; i++) talk(`ch5_bl_beacon${i}`, undefined, 'Перенастроить маяк');
    skills['electronics'] = 0;
    skills['repair'] = 65;
    give('ch5_storm_capacitor', 2);
    for (let i = 3; i <= 4; i++) talk(`ch5_bl_beacon${i}`, undefined, 'штормовой конденсатор');
    expect(getFlag('ch5_corridor')).toBe(true);
    reachEye('beacons');
    skills['speech'] = 84;
    expect(isDisabled(peek(ATMOS, ATMOS), 'Сожми стену сама')).toBe(true);
    skills['speech'] = 85;
    talk(ATMOS, ATMOS, 'Сожми стену сама');
    ended('narrowed');
  });

  it('E. код «Набата»: тетрадь Михея за 80 жетонов, маяк, пинг', () => {
    reachCross(g, {}, 100);
    talk(MIKHEY, MIKHEY, 'Восемьдесят жетонов', 'Береги память');
    expect(getFlag('clue_litera_n')).toBe(true);
    expect(items('ch5_mikhey_notes')).toBe(1);
    skills['electronics'] = 60;
    talk('ch5_bl_beacon2', undefined, 'код зонда');
    expect(getFlag('ch5_nabat_ping')).toBe(true);
    reachEye('nabat_code');
    expect(has(peek('ch5_se_console'), 'Павла')).toBe(false);
    setFlag('ch3_way', 'engineer');
    skills['repair'] = 75;
    console_('по схеме Павла', 'narrowed');
  });

  it('с Ильгой сжать стену проще: 70 вместо 85', () => {
    reachCross(g, { ch5_song: true });
    setFlag('ch5_maw_dead', true);
    reachEye('assault');
    talk(ILGA, ILGA, 'Бурю можно сжать', 'Я пойду');
    skills['electronics'] = 70;
    console_('по тактам Ильги', 'narrowed');
  });

  it('квест закрывается, даже если буря решена до встречи с Саяном', () => {
    startGame(g, DONE);
    enter('ch5_storm_eye');
    talk(ATMOS, ATMOS, 'Я подумаю');
    talk('ch5_se_console', undefined, 'Оставить бурю');
    expect(questStatus(Q)).toBe('active');
    enter('ch5_drifter_camp');
    talk(SAYAN, SAYAN, 'Ровного ветра');
    ended('kept');
  });

  it('побочка «Засыпанный караван»: доступна без навыков, в грузе плащ', () => {
    startGame(g, DONE);
    talk('ch5_trader_rosa', 'ch5_trader_rosa', 'Кого ты высматриваешь', 'Бывай');
    expect(peek('ch5_bc_survivors').ended).toBe(true);
    talk('ch5_bc_drift', undefined, 'по горсти');
    talk('ch5_bc_survivors', undefined, 'на себе');
    talk('ch5_bc_cargo', undefined);
    expect(items('ch5_storm_duster')).toBe(1);
    talk('ch5_trader_rosa', 'ch5_trader_rosa', 'Твой брат жив', 'Бывай');
    expect(outcome('ch5_side_buried_caravan')).toBe('saved');
  });

  it('побочка «Стеклянный звон»: 6 фульгуритов дают песню; зуб Пасти — копьё', () => {
    startGame(g, DONE);
    talk(ILGA, ILGA, 'Тебе чем-нибудь помочь', 'Я пойду');
    for (let i = 1; i <= 3; i++) talk(`ch5_gd_glass${i}`, undefined);
    expect(items('ch5_fulgurite')).toBe(6);
    give('ch5_maw_tooth');
    talk(ILGA, ILGA, 'Вот шесть фульгуритов', 'Из зуба Пасти', 'Я пойду');
    expect(outcome('ch5_side_glass_chime')).toBe('built');
    expect(getFlag('ch5_song')).toBe(true);
    expect(items('ch5_glass_spear')).toBe(1);
  });

  it('поединок: проигрыш не закрывает путь', () => {
    reachCross(g);
    attrs['agi'] = 5;
    const v = talk(SAYAN, SAYAN, 'В круг', 'подсечь', 'подсечь', 'подсечь');
    if (getFlag('ch5_drifters_ally')) return;
    expect(has(v, 'В круг') || has(v, 'подать ему руку')).toBe(true);
  });
});

describe('глава 5: развилка по полу', () => {
  const duel = (...tail: string[]) => talk(SAYAN, SAYAN, 'В круг', 'в разрез', 'в разрез', 'в разрез', ...tail);

  it('герой: братание кровью, drifters +35', () => {
    reachCross('m');
    skills['melee'] = 100;
    duel('подать ему руку', 'Резать ладонь', 'Ровного ветра');
    expect(getFlag('ch5_g_blood_brother')).toBe(true);
    expect(getRep('drifters')).toBe(35);
    reachEye('drifters');
  });

  it('герой добил лишним ударом: союз есть, братства нет', () => {
    reachCross('m');
    skills['melee'] = 100;
    duel('Ударить ещё раз', 'Ровного ветра');
    expect(getFlag('ch5_g_blood_brother')).toBeUndefined();
    expect(getRep('drifters')).toBe(25);
  });

  it('героиня: поединок без братания', () => {
    reachCross('f');
    skills['melee'] = 100;
    duel('подать ему руку', 'Ровного ветра');
    expect(getFlag('ch5_g_blood_brother')).toBeUndefined();
    expect(getFlag('ch5_drifters_ally')).toBe(true);
  });

  it('героиня: сестра ветра, песня без побочки, скидки на переход и маяки', () => {
    reachCross('m');
    expect(has(peek(ILGA, ILGA), 'я слышу')).toBe(false);
    reachCross('f');
    skills['electronics'] = 100;
    talk(ILGA, ILGA, 'я слышу', 'что он передаёт', 'Я пойду');
    expect(getFlag('ch5_g_wind_sister')).toBe(true);
    expect(getFlag('ch5_song')).toBe(true);
    skills['electronics'] = 65;
    expect(isDisabled(peek('ch5_bl_beacon1'), 'Перенастроить маяк')).toBeFalsy();
    skills['electronics'] = 64;
    expect(isDisabled(peek('ch5_bl_beacon1'), 'Перенастроить маяк')).toBe(true);
    expect(peek('ch5_wb_edge').choices[0]!.check).toMatchObject({ value: 60 });
  });
});

describe('глава 5: мир', () => {
  it('буря идёт в зоне, но не в глазе бури и не в засыпанном караване; решение гасит её', () => {
    startGame('m');
    const game = getGame();
    game.world = generateWorld(1);
    installZones();
    syncZones(game);
    setFlag('ch4_done', true);
    const at = (id: string): string | null => {
      setCurrentLocation(undefined);
      setCurrentLocation(id);
      return getWeather();
    };
    for (const id of ['ch5_windbreak', 'ch5_drifter_camp', 'ch5_glass_dunes', 'ch5_beacon_line']) expect(at(id), id).toBe('storm');
    for (const id of ['ch5_storm_eye', 'ch5_buried_caravan', 'ch4_ferry_landing']) expect(at(id), id).toBeNull();
    setFlag('ch5_storm', 'kept');
    expect(at('ch5_glass_dunes')).toBe('storm');
    setFlag('ch5_storm', 'narrowed');
    expect(at('ch5_glass_dunes')).toBeNull();
    setFlag('ch5_storm', 'stopped');
    expect(at('ch5_windbreak')).toBeNull();
    setFlag('ch5_done', true);
    expect(game.flags[zoneOpenFlag('zone_ch6')]).toBe(true);
  });

  it('Марта и Расти о буре', () => {
    startGame('f', { ...DONE, act1_choice: 'expose', clue_well_priority: true });
    expect(talk('elder_marta', 'elder_marta', 'буря обходит').lines.join(' ')).toContain('Бури у нас тихие');
    setFlag('tut:skip', true);
    talk('mentor_rusty', 'mentor_rusty');
    expect(talk('mentor_rusty', 'mentor_rusty', 'над Колодцем всегда тихо').lines.join(' ')).toContain('Малая');
  });
});

describe('глава 5: каждый узел на двух языках', () => {
  const FATES = ['kept', 'stopped', 'narrowed'];
  function setup(i: number): void {
    startGame(i % 2 ? 'f' : 'm', DONE, i % 3 ? 300 : 0);
    const k = i % 4 === 0 ? 0 : 100;
    for (const s of ['speech', 'repair', 'melee', 'survival', 'stealth', 'electronics']) skills[s] = k;
    for (const a of ['int', 'str', 'per', 'agi', 'end']) attrs[a] = k ? 9 : 4;
    if (i % 3 === 1) for (const it of ['ch5_maw_tooth', 'ch5_storm_capacitor', 'ch5_cactus_water']) give(it);
    if (i % 5 > 2) give('ch5_fulgurite', 6);
    if (i % 5 > 2) talk(ILGA, ILGA);
    if (i % 2) setFlag('ch5_song', true);
    if (i % 3 === 2) setFlag('ch3_rust_ally', true);
    if (i % 4 === 1) setFlag('ch5_maw_dead', true);
    if (i % 4 === 2) setFlag('clue_litera_n', true);
    if (i % 5 === 2) setFlag('ch5_beacons_tuned', 3);
    if (i % 4 === 3) setFlag('ch5_drift_open', true);
    if (i % 6 === 5) setFlag('ch5_caravan_saved', true);
    if (i % 3 === 0) setFlag('ch3_way', 'engineer');
    if (i % 7 > 3) setFlag('clue_well_priority', true);
    if (i > 24) {
      setFlag('ch5_way', 'drifters');
      setFlag('ch5_storm', FATES[i % 3]!);
    }
  }
  it.each(zoneKnots('zone_ch5'))('%s', (knot, npc) => {
    walkBoth(knot, npc, setup, 34);
  }, 60000);
});
