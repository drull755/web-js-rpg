/** Глава 7 «Набат»: пять путей к литейной за героя и героиню, эпизоды по полу, побочные квесты, босс и локации. */
import { afterEach, describe, expect, it } from 'vitest';
import { clearGame, getFlag, getGame, getRep, setFlag } from '../src/model/game';
import { loadHandmade } from '../src/maps/handmade';
import { questStatus } from '../src/quests';
import { currentView, endDialogue, startDialogue } from '../src/story';
import { setStoryBridge } from '../src/story/bridge';
import { activeForces } from '../src/world/storyForces';
import { storyEnemyEffects, storySpawns } from '../src/world/storySpawns';
import { zoneSpawnTable } from '../src/worldgen/spawn';
import { isZoneUnlocked } from '../src/world/zoneState';
import { ZONES } from '../src/world/zones';
import { enter, give, has, isDisabled, items, kill, outcome, peek, pick, residents, skills, stage, startGame, talk, type Gender } from './story-ch67-fixtures';

const Q = 'ch7_main_alarm';
const RADA = 'ch7_sapper_rada';
const KOL = 'ch7_sergeant_kolyvan';
const GENDERS: Gender[] = ['m', 'f'];
const BASE = { act1_done: true, ch2_done: true, ch3_done: true, ch4_done: true, ch5_done: true, ch6_done: true, clue_nabat_alive: true };
type Flags = Record<string, string | number | boolean>;

/** До стадии `foundry`: лагерь, Рада, Шахта «Юг», разговор с «Набатом». */
function reachFoundry(gender: Gender, flags: Flags = {}): void {
  startGame(gender, { ...flags, ...BASE });
  expect(questStatus(Q)).toBe('active');
  enter('ch7_sapper_camp');
  talk(RADA, RADA, 'Пойду');
  expect(stage(Q)).toBe('voice');
  enter('ch7_silo_south');
  talk('ch7_ss_terminal', undefined, 'Разговор окончен');
  expect(stage(Q)).toBe('foundry');
}

function finish(way: string, foundry: string, result = foundry): void {
  expect(getFlag('ch7_way')).toBe(way);
  expect(getFlag('ch7_foundry')).toBe(foundry);
  expect(getFlag('ch7_choir_route')).toBe(true);
  expect(outcome(Q)).toBe(result);
  expect(getFlag('ch7_done')).toBe(true);
  expect(isZoneUnlocked(getGame().flags, ZONES.find((z) => z.id === 'zone_ch8')!)).toBe(true);
}

afterEach(() => {
  if (currentView()) endDialogue();
  setStoryBridge(null);
  clearGame();
});

describe.each(GENDERS)('глава 7, пол %s', (g) => {
  it.each(['ch7_fd_conveyor', 'ch7_ss_terminal'])('A. бой: Молот уничтожен, маршрут — из %s', (where) => {
    reachFoundry(g);
    talk('ch7_fd_gate', undefined, 'Войти с боем');
    expect(getFlag('ch7_hammer_awake')).toBe(true);
    kill('ch7_boss_hammer');
    expect(stage(Q)).toBe('wreck');
    if (where === 'ch7_fd_conveyor') talk(where, undefined, 'Взять перфокарты');
    else talk(where, undefined, 'Открыть журнал снабжения', 'Разговор окончен');
    finish('destroy', 'destroyed');
  });

  it('B. взрыв реактора: счётчик Рады, пауки, два кумулятивных заряда', () => {
    reachFoundry(g);
    expect(peek('ch7_fd_reactor').ended).toBe(true);
    talk(RADA, RADA, 'Помочь с минами', 'Берусь', 'Пойду');
    talk('ch7_mf_passage', undefined, 'Поставить счётчик');
    expect(activeForces('ch7_minefield').map((f) => f.id)).toEqual(['spiders']);
    setFlag('ch7_mf_spiders_done', true);
    talk('ch7_mf_passage', undefined);
    expect(getFlag('ch7_minefield_passed')).toBe(true);
    talk(RADA, RADA, 'Проход чист', 'Пойду');
    expect(outcome('ch7_side_mines')).toBe('clear');
    expect(items('ch7_mine_detector')).toBe(1);
    skills.stealth = 70;
    skills.repair = 70;
    give('ch7_shaped_charge', 2);
    talk('ch7_fd_reactor', undefined, 'Пройти между', 'Врезать два');
    expect(items('ch7_shaped_charge')).toBe(0);
    finish('sabotage', 'destroyed');
    expect(getFlag('ch7_rada_ally')).toBe(true);
  });

  it('B. мины руками, заряды по уму', () => {
    reachFoundry(g);
    skills.explosives = 80;
    skills.stealth = 70;
    talk('ch7_mf_passage', undefined, ...Array<string>(5).fill('Снять мину'));
    expect(getFlag('ch7_minefield_passed')).toBe(true);
    talk('ch7_fd_reactor', undefined, 'Пройти между', 'Заложить заряды');
    finish('sabotage', 'destroyed');
  });

  it('C. Колыван: улики и жетоны снижают порог, литейная стоит', () => {
    reachFoundry(g, { ch6_order_schism: true });
    talk('ch7_ss_terminal', undefined, 'приказ № 1', 'Разговор окончен');
    expect(getFlag('clue_silence_ordered')).toBe(true);
    talk(KOL, KOL, 'Кто здесь служил', 'Отдыхай');
    talk('ch7_br_lockers', undefined, 'Забрать');
    talk('ch7_br_yard', undefined, 'Снять жетоны');
    expect(items('ch7_dog_tag')).toBe(8);
    skills.speech = 40;
    let v = startDialogue(KOL, KOL);
    v = pick(v, 'Вот жетоны');
    expect(v.choices.find((c) => c.text.includes('Скажи ей «стоп»'))?.check).toMatchObject({ skill: 'speech', value: 40, ok: true });
    pick(v, 'Скажи ей «стоп»');
    endDialogue();
    expect(outcome('ch7_side_dog_tags')).toBe('named');
    expect(getFlag('ch7_kolyvan_peace')).toBe(true);
    expect(items('ch7_foundry_codes')).toBe(1);
    finish('kolyvan', 'halted');
    expect(residents('ch7_barracks')).not.toContain(KOL);
  });

  it('C. медицина: медблок отключён мягко', () => {
    reachFoundry(g);
    expect(isDisabled(peek(KOL, KOL), 'Скажи ей «стоп»')).toBe(true);
    skills.medicine = 75;
    talk(KOL, KOL, 'Отключить медблок');
    finish('kolyvan', 'halted');
  });

  it('D. перехват дронов: скидки за гл. 6 и чипы, ключ возвращён', () => {
    reachFoundry(g, { ch6_nabat_cut: true, ch6_key_given: true });
    give('ch7_nabat_chip', 5);
    skills.electronics = 80;
    let v = startDialogue('ch7_fd_conveyor');
    expect(v.choices.find((c) => c.text.includes('Переписать'))?.check?.value).toBe(60);
    v = pick(v, 'Найти ключ-частоту');
    expect(getFlag('ch7_key_recovered')).toBe(true);
    pick(v, 'Переписать');
    endDialogue();
    expect(items('ch3_choir_key')).toBe(1);
    expect(getFlag('ch7_drones_allied')).toBe(true);
    finish('turn', 'turned');
  });

  it.each([true, false])('E. союз с «Набатом» (ключ отдан раньше: %s)', (given) => {
    reachFoundry(g, given ? { ch6_key_given: true } : {});
    if (!given) {
      expect(has(talk('ch7_ss_terminal', undefined, 'Чего вы хотите'), 'согла')).toBe(false);
      give('ch3_choir_key');
    }
    const voice = getRep('voice');
    talk('ch7_ss_terminal', undefined, 'Чего вы хотите', given ? 'Пусть будет порядок' : 'Отдать ключ-частоту');
    expect(getFlag('ch6_key_given')).toBe(true);
    expect(items('ch3_choir_key')).toBe(0);
    expect(getFlag('ch7_nabat_pact')).toBe(true);
    expect(getRep('voice')).toBe(voice - 40);
    finish('pact', 'active');
  });
});

describe('глава 7: эпизоды по полу', () => {
  it('героиня читает письмо как Галя — без проверок', () => {
    reachFoundry('f');
    talk('ch7_br_letter', undefined, 'Взять письмо');
    talk(KOL, KOL, 'Сесть рядом', 'как Галя');
    expect(getFlag('ch7_g_galya')).toBe(true);
    finish('kolyvan', 'halted');
    expect(items('ch7_last_letter')).toBe(1);
  });

  it('героиня говорит правду: порог на 10 ниже', () => {
    reachFoundry('f');
    talk('ch7_br_letter', undefined, 'Взять письмо');
    const v = talk(KOL, KOL, 'Сесть рядом', 'Сказать правду');
    expect(v.choices.find((c) => c.text.includes('Скажи ей «стоп»'))?.check?.value).toBe(70);
    expect(has(v, 'присягу')).toBe(false);
    expect(getFlag('ch7_g_galya')).toBeFalsy();
  });

  it('герой присягает Колывану: офицерский допуск', () => {
    reachFoundry('m');
    skills.speech = 70;
    talk(KOL, KOL, 'Принимай присягу');
    expect(getFlag('ch7_g_recruit')).toBe(true);
    expect(getFlag('ch7_officer_code')).toBe(true);
    finish('kolyvan', 'halted');
  });

  it('«Набат» говорит с героем и героиней по-разному', () => {
    startGame('m', BASE);
    expect(peek('ch7_ss_terminal').lines.join(' ')).toContain('ГОДЕН К СЛУЖБЕ');
    startGame('f', BASE);
    expect(peek('ch7_ss_terminal').lines.join(' ')).toContain('ЛИНИИ ОПЕРАТОРОВ');
  });
});

describe('глава 7: побочные квесты и улики', () => {
  it('письмо доходит до Марты один раз', () => {
    reachFoundry('m');
    talk('ch7_br_letter', undefined, 'Взять письмо');
    const rep = getRep('settlers');
    talk('elder_marta', 'elder_marta', 'Отдать письмо Марте');
    expect(outcome('ch7_side_last_letter')).toBe('delivered');
    expect(getRep('settlers')).toBe(rep + 5);
    expect(has(peek('elder_marta', 'elder_marta'), 'Отдать письмо Марте')).toBe(false);
  });

  it('Колыван умер раньше: жетоны висят на Стене памяти', () => {
    reachFoundry('m');
    talk(KOL, KOL, 'Кто здесь служил', 'Отдыхай');
    skills.medicine = 75;
    talk(KOL, KOL, 'Отключить медблок');
    give('ch7_dog_tag', 8);
    talk('ch7_br_wall', undefined, 'Повесить');
    expect(outcome('ch7_side_dog_tags')).toBe('buried');
  });

  it('архив даёт улики о приказе, наследнике и раздельных контурах', () => {
    reachFoundry('f');
    talk('ch7_ss_terminal', undefined, 'приказ № 1', 'обо мне', 'Разговор окончен');
    skills.electronics = 75;
    talk('ch7_ss_scheme', undefined, 'Разобрать схему');
    for (const f of ['clue_silence_ordered', 'clue_heir_hunted', 'clue_split_hint']) expect(getFlag(f), f).toBe(true);
  });

  it('Феофан в шахте только после бегства; приказ № 1 его останавливает, фанатики уходят', () => {
    reachFoundry('m');
    expect(residents('ch7_silo_south')).not.toContain('ch6_high_keeper_feofan');
    setFlag('ch6_feofan_fate', 'fled');
    expect(residents('ch7_silo_south')).toContain('ch6_high_keeper_feofan');
    give('ch7_order_one');
    talk('ch7_feofan', 'ch6_high_keeper_feofan', 'Прочти');
    const spawns = [{ enemyDefId: 'ch7_letter_zealot', pos: { x: 1, y: 1 }, groupId: 'a' }];
    expect(storyEnemyEffects({ id: 'ch7_silo_south' }, spawns).leave).toEqual([0]);
  });
});

describe('глава 7: Молот и машины', () => {
  const map = loadHandmade('ch6_scriptorium').map;
  const foundry = { id: 'ch7_foundry' } as never;

  it('Молот выходит после штурма ворот; разбитый пульт лишает его пауков; без боя его нет', () => {
    reachFoundry('m');
    expect(storySpawns(foundry, map, [])).toEqual([]);
    talk('ch7_fd_gate', undefined, 'Войти с боем');
    const boss = storySpawns(foundry, map, []);
    expect(boss.map((s) => s.enemyDefId)).toEqual(['ch7_boss_hammer']);
    expect(storyEnemyEffects(foundry, boss).boss).toBeUndefined();
    talk('ch7_fd_conveyor', undefined, 'Разбить пульт', 'Отойти');
    expect(storyEnemyEffects(foundry, boss).boss).toEqual({ index: 0, noSummon: true });
    skills.medicine = 75;
    talk(KOL, KOL, 'Отключить медблок');
    expect(storyEnemyEffects(foundry, boss).remove).toEqual([0]);
  });

  it('при пакте машины «Набата» в зоне не нападают; ошибка с Орденом стоит лишней огневой точки', () => {
    const ids = (flags: Flags): string[] => zoneSpawnTable({ zoneId: 'zone_ch7', flags } as never)!.entries.flatMap((e) => JSON.stringify(e).match(/ch7_[a-z_]+/g) ?? []).filter((x) => x !== 'ch7_nabat_pact');
    expect(ids({})).toContain('ch7_nabat_trooper');
    expect(ids({ ch7_nabat_pact: true }).filter((x) => /trooper|spider|gun_nest/.test(x))).toEqual([]);
    startGame('m', { ch2_record: 'order' });
    expect(activeForces('ch7_checkpoint').map((f) => f.id)).toEqual(['nest']);
  });
});
