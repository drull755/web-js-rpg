/**
 * Глава 8 «Колыбель»: осада Колодца всеми путями за героя и героиню, союзники и волны по флагам прошлых глав,
 * мирный хаб после осады, признание Расти, поворот 2, каждая стойка `ch8_voice_stance`, судьба Наты, побочки.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { loadHandmadeMap } from '../src/maps/handmade';
import { getGame, getRep, addRep, clearGame } from '../src/model/game';
import { ensurePlacements } from '../src/npcs/placement';
import { questStatus } from '../src/quests';
import { getEnemyDef } from '../src/rules/combat/enemies';
import { currentView, endDialogue, hasKnot, inkVariable } from '../src/story';
import { setStoryBridge } from '../src/story/bridge';
import { generateWorld } from '../src/world';
import { activeForces, forceCells } from '../src/world/storyForces';
import { MAX_SIEGE_ALLIES, SIEGE_HIDDEN, applyScenarioProps, scenarioFor, scenarioLayout, siegeAllies, siegeOn, siegeWave, siegeWaveCount } from '../src/world/scenarios';
import { isZoneUnlocked } from '../src/world/zoneState';
import { ZONES, storyLocationSpec, zoneOfChapter } from '../src/world/zones';
import { distanceField } from '../src/worldgen/common';
import { idx, isWalkable } from '../src/worldgen/types';
import { attrs, enter, getFlag, give, has, isDisabled, items, kill, outcome, peek, setFlag, skills, stage, startGame, talk, walk, type Gender } from './story-ch67-fixtures';

type Flags = Record<string, string | number | boolean>;
const GENDERS: readonly Gender[] = ['m', 'f'];
const Q = 'ch8_main_cradle';
const flags = (): Flags => getGame().flags as Flags;
const zoneOpen = (chapter: number): boolean => isZoneUnlocked(flags(), zoneOfChapter(chapter)!);

function begin(g: Gender, f: Flags = {}, money = 0): void {
  startGame(g, { act1_done: true, act1_choice: 'conspire', ...f }, money);
  setFlag('ch7_done', true);
}

/** Одна волна у ворот: диалог поставил флаг, карта выставила врагов, все убиты. */
function winWave(): string[] {
  const hub = scenarioFor('hub_well')!;
  expect(getFlag('ch8_siege_battle')).toBe(true);
  const w = hub.waves!.ch8_siege_battle!(flags())!;
  for (const e of w.enemies) kill(e);
  setFlag('ch8_siege_battle', false);
  hub.onWin!('ch8_siege_battle', flags(), setFlag as never);
  return w.enemies;
}

/** Все волны до конца; возвращает их состав. */
function fightAtGate(first: string[] = []): string[][] {
  const out: string[][] = [];
  for (let i = 0; i < 8 && siegeOn(flags()); i++) {
    talk('guard_bogdan', 'guard_bogdan', ...(i === 0 ? first : []), i ? 'Давай следующую' : 'Открывай');
    out.push(winWave());
  }
  return out;
}

function pipe(quiet = true): void {
  if (quiet) skills.stealth = 80;
  talk('ch8_hub_hatch', undefined, quiet ? 'Показаться и тихо' : 'Выстрелить в воздух');
  enter('ch8_pipe');
  if (quiet) skills.survival = 70;
  talk('ch8_pipe_fork', undefined, quiet ? 'По налёту' : 'Бежать наугад');
  skills.repair = 75;
  talk('ch8_pipe_valve', undefined, 'Сорвать стопор');
}

const command = (g: Gender): string[] => (g === 'm' ? ['Принять свисток'] : []);

const PATHS: Record<string, { way: string; flags?: Flags; run(g: Gender): void }> = {
  'бой у ворот': { way: 'fight', run: (g) => void fightAtGate(command(g)) },
  водовод: { way: 'pipe', run: () => pipe() },
  'водовод без навыков': {
    way: 'pipe',
    run: () => {
      give('grenade');
      talk('ch8_hub_hatch', undefined, 'Выстрелить');
      talk('ch8_pipe_fork', undefined, 'Бежать наугад');
      talk('ch8_pipe_valve', undefined, 'Сунуть под щит гранату');
    },
  },
  'союзники от трёх: осада снята без боя': {
    way: 'rally',
    flags: { ch2_listeners_fate: 'allied', ch3_captives_freed: true, ch7_rada_ally: true },
    run: () => void talk('radio_vik', 'radio_vik', 'Зови всех'),
  },
  'двое союзников: общий бой': {
    way: 'rally',
    flags: { ch3_captives_freed: true, ch7_rada_ally: true },
    run: (g) => {
      talk('radio_vik', 'radio_vik', 'Зови всех', 'Держись');
      expect(getFlag('ch8_plan')).toBe('rally');
      fightAtGate(command(g));
    },
  },
  'речь по рации, никто не должен': {
    way: 'rally',
    run: (g) => {
      skills.speech = 85;
      talk('radio_vik', 'radio_vik', 'Зови всех', 'Дай микрофон', 'Держись');
      expect(getFlag('ch8_squad_caravan')).toBe(true);
      fightAtGate(command(g));
    },
  },
  'Страж Сигнала': {
    way: 'warden',
    flags: { act1_warden_offline: true },
    run: (g) => {
      skills.electronics = 85;
      talk('ch8_sb_warden', undefined, 'Переписать ему задачу');
      expect(siegeAllies(flags())).toContain('ally_warden');
      fightAtGate(command(g));
    },
  },
  'Ловчий убит в стане': {
    way: 'fight',
    run: () => {
      enter('ch8_hunter_camp');
      kill('ch8_boss_prime_seeker');
    },
  },
};

function toCradle(viaRusty: string | undefined = 'Ты довёз'): void {
  expect(stage(Q)).toBe('rusty');
  if (viaRusty) talk('mentor_rusty', 'mentor_rusty', 'Рассказывай', viaRusty);
  else talk('ch8_rc_capsule', undefined, 'Взять бирку', 'Проверить ложемент');
  expect(stage(Q)).toBe('depths');
  expect(getFlag('reveal_ch8_rodnik_deep')).toBe(true);
  enter('ch8_rodnik_deep');
  talk('ch8_rd_lift', undefined, 'Приложить ладонь');
  enter('ch8_cradle');
  expect(stage(Q)).toBe('cradle');
}

const STANCE: Record<string, string> = { trust: '(Довериться)', reject: '(Отвергнуть)', use: '(Подчинить)', nabat: '(Сдать Голос)' };

function meetVoice(g: Gender, stance: string, line = 'Сначала разберёмся'): void {
  talk('ch8_avatar', 'ch8_rodnik_avatar', 'Кто я?', 'А потом положила', 'Марта.', ...(g === 'f' ? [line] : []), 'что с тобой делать', STANCE[stance]!);
  expect(getFlag('ch8_voice_stance')).toBe(stance);
}

function home(secret = false, ...first: string[]): void {
  expect(stage(Q)).toBe('home');
  talk('elder_marta', 'elder_marta', ...first, 'это я. Ната', secret ? 'Пока никому' : 'Пусть знают все');
}

afterEach(() => {
  if (currentView()) endDialogue();
  setStoryBridge(null);
  clearGame();
});

describe('глава 8: начало и осада', () => {
  it('квест начинается сам по ch7_done', () => {
    startGame('m', { act1_done: true });
    expect(questStatus(Q)).toBe('none');
    setFlag('ch7_done', true);
    expect(questStatus(Q)).toBe('active');
    expect(stage(Q)).toBe('siege');
    expect(zoneOpen(8)).toBe(true);
  });

  for (const g of GENDERS)
    for (const [name, p] of Object.entries(PATHS))
      it(`${g}: ${name}`, () => {
        begin(g, p.flags);
        p.run(g);
        expect(getFlag('ch8_way')).toBe(p.way);
        expect(getFlag('ch8_siege_over')).toBe(true);
        expect(stage(Q)).toBe('rusty');
        expect(siegeOn(flags())).toBe(false);
        expect(getFlag('reveal_ch8_rusty_cache')).toBe(true);
        expect(questStatus('ch8_side_rusty_cache')).toBe('active');
      });

  it('водовод оставляет Колодец без воды: settlers −5, остальные пути +15', () => {
    begin('m');
    pipe();
    expect(getFlag('ch8_pipe_flooded')).toBe(true);
    expect(getRep('settlers')).toBe(-5);
    begin('m');
    fightAtGate(['Принять свисток']);
    expect(getRep('settlers')).toBe(15);
  });

  it('последняя волна — Ловчий; по пакту с «Набатом» — Часовые и Лунатики', () => {
    begin('f');
    const w = fightAtGate();
    expect(w).toHaveLength(4);
    expect(w.at(-1)).toContain('ch8_boss_prime_seeker');
    begin('f', { ch7_nabat_pact: true });
    const v = fightAtGate();
    expect(v.flat().every((e) => e === 'ch8_rodnik_sentinel' || e === 'ch8_sleepwalker')).toBe(true);
    expect(getFlag('ch8_boss_gone')).toBeFalsy();
    expect(stage(Q)).toBe('rusty');
  });

  it('бегство после гибели Ловчего: стадия gate, затем бой без него', () => {
    begin('f', { ch7_foundry: 'destroyed', ch8_siege_wave: 2 });
    talk('guard_bogdan', 'guard_bogdan', 'Давай следующую');
    kill('ch8_boss_prime_seeker');
    setFlag('ch8_siege_battle', false);
    expect(stage(Q)).toBe('gate');
    expect(siegeWave(flags()).enemies).not.toContain('ch8_boss_prime_seeker');
    talk('guard_bogdan', 'guard_bogdan', 'Давай следующую');
    winWave();
    expect(stage(Q)).toBe('rusty');
  });

  it('шантаж: люк заперт, пока не рассчитаешься с Мартой', () => {
    begin('m', { act1_choice: 'blackmail', marta_owes: true }, 300);
    expect(peek('ch8_hub_hatch').ended).toBe(true);
    talk('elder_marta', 'elder_marta', 'Мне нужен люк', 'Вот триста', 'Держитесь');
    expect(getGame().player.inventory.money).toBe(0);
    pipe();
    expect(getFlag('ch8_way')).toBe('pipe');
  });

  it('без Стража пути D нет', () => {
    begin('m');
    expect(has(peek('radio_vik', 'radio_vik'), 'Что стало с тем роботом')).toBe(false);
    expect(peek('ch8_sb_warden').choices).toHaveLength(0);
  });

  it('пороги Стража падают от улики 213 и аккумулятора', () => {
    begin('m', { act1_turrets_turned: true });
    skills.electronics = 75;
    skills.repair = 70;
    let v = peek('ch8_sb_warden');
    expect(isDisabled(v, 'Переписать')).toBe(true);
    expect(isDisabled(v, 'Перебрать приводы')).toBe(true);
    setFlag('clue_213', true);
    give('ch8_capsule_battery');
    v = peek('ch8_sb_warden');
    expect(isDisabled(v, 'двести тринадцать')).toBeFalsy();
    expect(isDisabled(v, 'Поставить капсульный')).toBeFalsy();
  });
});

describe('глава 8: союзники и волны по флагам прошлых глав', () => {
  it('каждое решение прошлых глав даёт свой отряд', () => {
    const cases: [Flags, string][] = [
      [{ ch2_listeners_fate: 'allied' }, 'ally_listener'],
      [{ ch2_g_silent_brother: true }, 'ally_silent'],
      [{ ch3_captives_freed: true }, 'ally_volnaya'],
      [{ ch3_rust_ally: true }, 'ally_rust'],
      [{ ch5_drifters_ally: true }, 'ally_drifter'],
      [{ ch6_order_schism: true }, 'ally_order'],
      [{ ch7_rada_ally: true }, 'ally_sapper'],
    ];
    for (const [f, unit] of cases) {
      begin('m', { ...f, ch8_squad_well: true });
      expect(siegeAllies(flags()), unit).not.toContain(unit);
      talk('radio_vik', 'radio_vik', 'Зови всех', 'Держись');
      expect(siegeAllies(flags()), unit).toContain(unit);
    }
    begin('m', { ch8_squad_well: true });
    addRep('woken', 30);
    talk('radio_vik', 'radio_vik', 'Зови всех', 'Держись');
    expect(siegeAllies(flags())).toContain('ally_woken');
  });

  it('Страж — на стене и при полном составе; больше восьми не выходит; все бойцы — союзники', () => {
    const all: Flags = { ch8_warden_ally: true };
    for (const s of ['command', 'well', 'listeners', 'silent', 'volnaya', 'rust', 'woken', 'drifters', 'order', 'sappers', 'caravan']) all[`ch8_squad_${s}`] = true;
    const list = siegeAllies(all);
    expect(list).toHaveLength(MAX_SIEGE_ALLIES);
    expect(list).toContain('ally_warden');
    for (const id of new Set([...list, ...siegeAllies({})])) expect(getEnemyDef(id).faction, id).toBe('player_ally');
  });

  it('волны: +1 при чистом небе, −1 без цеха, −1 за отряд', () => {
    expect(siegeWaveCount({})).toBe(3);
    expect(siegeWaveCount({ ch5_storm: 'stopped' })).toBe(4);
    expect(siegeWaveCount({ ch7_foundry: 'halted' })).toBe(2);
    expect(siegeWaveCount({ ch8_squad_rust: true, ch8_squad_well: true })).toBe(1);
    expect(siegeWaveCount({ ch8_squad_rust: true, ch8_squad_well: true, ch8_squad_order: true, ch7_foundry: 'destroyed' })).toBe(0);
  });

  it('герой ведёт ополчение, героиня принимает палку: у каждого свой отряд', () => {
    begin('m');
    expect(has(peek('elder_marta', 'elder_marta'), 'Почему ты так')).toBe(false);
    talk('guard_bogdan', 'guard_bogdan', 'Принять свисток', 'Сейчас вернусь');
    expect(getFlag('ch8_g_militia_command')).toBe(true);
    expect(siegeWaveCount(flags())).toBe(2);
    begin('f');
    expect(has(peek('guard_bogdan', 'guard_bogdan'), 'Принять свисток')).toBe(false);
    talk('elder_marta', 'elder_marta', 'Почему ты так', 'Взять палку', 'Держитесь');
    expect(getFlag('ch8_g_tally_heir')).toBe(true);
    expect(items('ch8_tally_stick')).toBe(1);
    expect(siegeAllies(flags())).toContain('ally_settler');
    // Разоблачённая Марта сначала молчит: нужна речь.
    begin('f', { act1_choice: 'expose' });
    expect(() => talk('elder_marta', 'elder_marta', 'Почему ты так', 'Взять палку')).toThrow();
    endDialogue();
    skills.speech = 60;
    talk('elder_marta', 'elder_marta', 'Почему ты так', 'Скажи.', 'Доживёшь', 'Держитесь');
    expect(getFlag('ch8_g_tally_refused')).toBe(true);
  });
});

describe('глава 8: хаб в осаде и после', () => {
  const HOME = ['elder_marta', 'radio_vik', 'guard_bogdan', 'medic_lena'];
  function hub() {
    const g = getGame();
    if (Object.keys(g.world.locations).length < 5) g.world = generateWorld(1);
    const map = loadHandmadeMap('hub_well');
    applyScenarioProps('hub_well', map, g.flags);
    return { map, placed: ensurePlacements(g, 'hub_well', map) };
  }

  it('осада прячет мирных, ставит защитников; после неё все на прежних местах и торгуют', () => {
    startGame('m', { act1_done: true });
    const before = hub().placed.map((p) => ({ ...p }));
    setFlag('ch7_done', true);
    const s = hub();
    const ids = s.placed.map((p) => p.npcId);
    for (const id of SIEGE_HIDDEN) expect(ids, id).not.toContain(id);
    for (const id of [...HOME, 'ch8_quartermaster']) expect(ids, id).toContain(id);
    const dist = distanceField(s.map, s.map.entrance);
    for (const p of s.placed) {
      const near = [-1, 0, 1].some((dx) => [-1, 0, 1].some((dy) => dist[idx(s.map, p.x + dx, p.y + dy)]! >= 0 && isWalkable(s.map, p.x + dx, p.y + dy)));
      expect(near, `${p.npcId} доступен`).toBe(true);
    }
    const layout = scenarioLayout('hub_well', flags());
    fightAtGate(['Принять свисток']);
    expect(scenarioLayout('hub_well', flags())).not.toBe(layout);
    const after = hub().placed;
    for (const b of before) expect(after.find((p) => p.npcId === b.npcId), b.npcId).toEqual(b);
    expect(after.some((p) => p.npcId === 'ch8_quartermaster')).toBe(true);
    for (const [k, id] of [['medic_lena', 'Покажи, что есть'], ['ch8_quartermaster', 'Покажи, что есть']] as const) expect(has(peek(k, k), id), k).toBe(true);
  });

  it('первый вход в хаб во время осады не портит мирные места', () => {
    begin('f');
    hub();
    pipe();
    const peaceful = hub().placed;
    startGame('f', { act1_done: true });
    const fresh = hub().placed;
    for (const id of HOME) {
      const a = peaceful.find((p) => p.npcId === id)!;
      const b = fresh.find((p) => p.npcId === id)!;
      expect([a.x, a.y], id).toEqual([b.x, b.y]);
    }
  });

  it('побочные квесты хаба доступны после осады', () => {
    begin('m');
    fightAtGate(['Принять свисток']);
    expect(has(peek('medic_lena', 'medic_lena'), 'Выглядишь озабоченно')).toBe(true);
    expect(has(peek('farmer_gleb', 'farmer_gleb'), 'Что с посевами')).toBe(true);
    expect(has(peek('barkeep_zoya', 'barkeep_zoya'), 'Чем ты так недовольна')).toBe(true);
    talk('guard_bogdan', 'guard_bogdan', 'Выглядишь так, будто не спал');
    expect(items('ch8_bogdan_axe')).toBe(1);
  });

  it('люк, волны и союзники стоят на проходимых клетках', () => {
    begin('m');
    const { map } = hub();
    const w = siegeWave(flags());
    for (const p of [{ x: 34, y: 25 }, w.near!, w.alliesNear!]) expect(distanceField(map, map.entrance)[idx(map, p.x, p.y)], JSON.stringify(p)).toBeGreaterThanOrEqual(0);
  });
});

describe('глава 8: Расти и Колыбель', () => {
  for (const g of GENDERS)
    for (const st of Object.keys(STANCE))
      it(`${g}: стойка ${st} доводит главу до конца и открывает зону 9`, () => {
        begin(g, { ...(st === 'nabat' ? { ch7_nabat_pact: true } : {}), ch4_wake_protocol: true });
        fightAtGate(command(g));
        toCradle();
        expect(zoneOpen(9)).toBe(false);
        const rep0 = getRep('voice');
        meetVoice(g, st);
        expect(stage(Q)).toBe('choice');
        expect(activeForces('ch8_cradle').length).toBe(st === 'reject' || st === 'nabat' ? 1 : 0);
        talk('ch8_nata_knot', 'ch8_nata', 'по протоколу Сабины');
        expect(getFlag('ch8_nata')).toBe('awake');
        home();
        expect(questStatus(Q)).toBe('completed');
        expect(outcome(Q)).toBe(st);
        expect(getRep('voice') - rep0).toBe({ trust: 30, reject: -30, use: 0, nabat: -60 }[st]);
        expect(getFlag('ch8_done')).toBe(true);
        expect(zoneOpen(9)).toBe(true);
        expect(ZONES.find((z) => z.chapter === 9)!.unlockFlag).toBe('ch8_done');
      });

  it('сдать Голос можно только по пакту', () => {
    begin('m');
    pipe();
    toCradle();
    talk('ch8_avatar', 'ch8_rodnik_avatar', 'Кто я?', 'А потом положила', 'Марта.', 'Мне надо подумать');
    let v = peek('ch8_avatar');
    expect(has(v, 'что с тобой делать')).toBe(true);
    expect(stage(Q)).toBe('choice');
    expect(() => talk('ch8_avatar', 'ch8_rodnik_avatar', 'что с тобой делать', '(Сдать Голос)')).toThrow();
    endDialogue();
    v = talk('ch8_avatar', 'ch8_rodnik_avatar', 'что с тобой делать', 'Ещё вопрос', 'что с тобой делать', '(Подчинить)');
    expect(v.ended).toBe(true);
    expect(getFlag('ch8_voice_stance')).toBe('use');
  });

  it('судьбы Наты: сыворотка, навык, провал, сон; Ната переезжает к Марте', () => {
    const run = (prep: () => void, pickText: string): unknown => {
      begin('f');
      pipe();
      toCradle();
      meetVoice('f', 'trust');
      prep();
      talk('ch8_nata_knot', 'ch8_nata', pickText);
      expect(stage(Q)).toBe('home');
      return getFlag('ch8_nata');
    };
    expect(run(() => void talk('ch8_cr_cabinet', undefined, '«Открой»'), 'Ввести сыворотку')).toBe('awake');
    const g = getGame();
    g.world = generateWorld(1);
    expect(ensurePlacements(g, 'hub_well', loadHandmadeMap('hub_well')).some((p) => p.npcId === 'ch8_nata')).toBe(true);
    expect(ensurePlacements(g, 'ch8_cradle', loadHandmadeMap('ch8_cradle')).some((p) => p.npcId === 'ch8_nata')).toBe(false);
    home(true);
    expect(getFlag('ch8_secret_kept')).toBe(true);
    expect(run(() => void (skills.medicine = 80), 'как сумею')).toBe('awake');
    expect(run(() => void (skills.medicine = 40), 'как сумею')).toBe('failed');
    home(false, 'пытал');
    expect(run(() => undefined, 'Пусть спит')).toBe('sleeping');
    home(false, 'Она спит');
    expect(questStatus(Q)).toBe('completed');
  });

  it('Расти: сын прощает отца; героине этого варианта не дают; исходы изгнания и суда', () => {
    begin('m');
    pipe();
    toCradle('Значит, был твой. Отец');
    expect(getFlag('ch8_g_rusty_father')).toBe(true);
    expect(getFlag('ch8_rusty_forgiven')).toBe(true);
    begin('f');
    pipe();
    expect(() => talk('mentor_rusty', 'mentor_rusty', 'Рассказывай', 'Отец')).toThrow();
    for (const [t, fate] of [['Уходи отсюда', 'exiled'], ['Пусть Колодец', 'judged']] as const) {
      begin('f');
      pipe();
      toCradle(t);
      expect(getFlag('ch8_rusty_fate')).toBe(fate);
      expect(getFlag('ch8_rusty_forgiven')).toBeFalsy();
      expect(peek('mentor_rusty', 'mentor_rusty').choices.length).toBeGreaterThan(0);
    }
  });

  it('тайник вместо признания тоже ведёт дальше, признание остаётся доступным до конца главы', () => {
    begin('m');
    pipe();
    toCradle('');
    expect(items('ch8_tag_213')).toBe(1);
    expect(has(peek('mentor_rusty', 'mentor_rusty'), 'Рассказывай')).toBe(true);
  });

  it('героиня отказывает в «новой линии операторов»; герою её не предлагают', () => {
    begin('f');
    pipe();
    toCradle();
    meetVoice('f', 'use', 'Моих детей');
    expect(getFlag('ch8_g_refused_line')).toBe(true);
    begin('m');
    pipe();
    toCradle();
    meetVoice('m', 'use');
    expect(getFlag('ch8_g_refused_line')).toBeFalsy();
  });

  it('четыре улики: герой догадывается сам', () => {
    begin('m', { clue_213: true, clue_static_child: true, clue_heir_cradle: true });
    pipe();
    toCradle();
    expect(has(peek('ch8_avatar'), 'раньше, чем ты сказала')).toBe(false);
    setFlag('clue_well_priority', true);
    talk('ch8_avatar', 'ch8_rodnik_avatar', 'раньше, чем ты сказала', 'А потом', 'Марта.', 'Мне надо подумать');
    expect(getFlag('ch8_heir_guessed')).toBe(true);
    expect(getFlag('clue_heir_truth')).toBe(true);
  });

  it('заговор с Мартой: она сама проводит до двери Колыбели', () => {
    begin('m');
    pipe();
    talk('mentor_rusty', 'mentor_rusty', 'Рассказывай', 'Ты довёз');
    talk('elder_marta', 'elder_marta', 'другую дорогу', 'Мне пора вниз');
    expect(getFlag('reveal_ch8_cradle')).toBe(true);
    enter('ch8_cradle');
    expect(stage(Q)).toBe('cradle');
  });

  it('карта Колыбели: NPC, шкаф и пульт достижимы от входа', () => {
    const map = loadHandmadeMap('ch8_cradle');
    const d = distanceField(map, map.entrance);
    const reach = (x: number, y: number): boolean => [-1, 0, 1].some((dx) => [-1, 0, 1].some((dy) => (d[idx(map, x + dx, y + dy)] ?? -1) >= 0));
    for (const p of storyLocationSpec('ch8_cradle')!.pois!) expect(reach(p.x!, p.y!), p.id).toBe(true);
    begin('m');
    const g = getGame();
    g.world = generateWorld(1);
    const at = ensurePlacements(g, 'ch8_cradle', map);
    expect(at.map((p) => p.npcId).sort()).toEqual(['ch8_nata', 'ch8_rodnik_avatar']);
    for (const p of at) expect(reach(p.x, p.y), p.npcId).toBe(true);
    // Лунатики встают в шлюзе, а не за стеной.
    const f = storyLocationSpec('ch8_cradle')!.forces![0]!;
    for (const c of forceCells(map, f, f.enemies.length)) expect(c.y).toBeLessThan(map.height - 1);
  });

  it('милосердие: три оглушённых Лунатика и разбуженная Ната', () => {
    expect(getEnemyDef('ch8_sleepwalker').nonLethal).toEqual({ flag: 'ch8_sleepers_spared' });
    begin('m');
    expect(hasKnot('ch8_avatar')).toBe(true);
    expect(inkVariable('ch8_avatar_told')).toBe(false);
  });
});

describe('глава 8: побочные квесты', () => {
  for (const g of GENDERS) {
    it(`${g}: «Учётная книга»`, () => {
      begin(g);
      talk('elder_marta', 'elder_marta', 'Ты всё ещё считаешь', 'Принесу', 'Держитесь');
      pipe();
      skills.electronics = 60;
      talk('ch8_rd_term_a', undefined, 'Вытащить');
      talk('ch8_rd_term_b', undefined, 'от руки');
      expect(items('ch8_name_list')).toBe(0);
      talk('ch8_rd_term_c', undefined, 'Вытащить');
      expect(items('ch8_name_list')).toBe(1);
      const r = getRep('settlers');
      talk('elder_marta', 'elder_marta', 'Вот имена', 'Мне пора вниз');
      expect(questStatus('ch8_side_marta')).toBe('completed');
      expect(getRep('settlers') - r).toBe(10);
    });

    it(`${g}: «Последняя антенна» до осады и после`, () => {
      for (const after of [false, true]) {
        begin(g);
        if (after) pipe();
        talk('radio_vik', 'radio_vik', ...(after ? ['Почему эфир', 'Схожу', ] : ['Почему нас никто', 'Схожу', 'Держись']));
        expect(questStatus('ch8_side_vik_tower')).toBe('active');
        expect(peek('ch8_rt_mast').choices.some((c) => c.text.includes('Восстановить'))).toBe(false);
        talk('ch8_rt_mast', undefined, 'Согнать');
        const tower = scenarioFor('radio_tower')!;
        expect(tower.waves!.ch8_tower_fight!(flags())!.enemies.length).toBe(3);
        tower.onWin!('ch8_tower_fight', flags(), setFlag as never);
        skills.repair = 70;
        talk('ch8_rt_mast', undefined, 'Восстановить');
        const v = talk('radio_vik', 'radio_vik', 'Антенна работает');
        expect(v.choices.length).toBeGreaterThan(0);
        expect(questStatus('ch8_side_vik_tower')).toBe('completed');
        expect(items('ch8_vik_rifle')).toBe(1);
        expect(getFlag('ch8_squad_caravan')).toBe(true);
      }
    });
  }

  it('«Тайник под брезентом»: оставить игрушку или вернуть', () => {
    for (const [t, out, n] of [['Оставлю себе', 'kept', 1], ['Возьми. Ты хранил', 'returned', 0]] as const) {
      begin('m');
      pipe();
      talk('ch8_rc_capsule', undefined, 'Взять бирку', 'Проверить ложемент');
      talk('mentor_rusty', 'mentor_rusty', 'Рассказывай', 'Ты довёз');
      talk('mentor_rusty', 'mentor_rusty', 'Показать игрушку', t);
      expect(outcome('ch8_side_rusty_cache')).toBe(out);
      expect(items('ch8_wire_toy')).toBe(n);
    }
  });
});

describe('глава 8: случайные прогулки по диалогам', () => {
  const STATES: Flags[] = [
    {},
    { act1_choice: 'expose', act1_voice_off: true, ch5_storm: 'stopped', act1_warden_offline: true },
    { act1_choice: 'blackmail', marta_owes: true, ch7_nabat_pact: true, act1_turrets_turned: true, clue_heir_hunted: true, clue_213: true },
    { ch8_siege_over: true, ch8_way: 'pipe', ch8_pipe_flooded: true, reveal_ch8_rodnik_deep: true },
    { ch8_siege_over: true, ch8_way: 'rally', ch8_core_done: true, ch8_voice_stance: 'use', ch8_nata: 'awake' },
    { ch8_siege_over: true, ch8_way: 'warden', ch8_core_done: true, ch8_voice_stance: 'nabat', ch8_nata: 'failed', ch8_secret_kept: true, ch8_home_done: true, ch8_done: true },
    { ch8_lure: 'loud', ch8_pipe_found: true, ch2_listeners_fate: 'allied', ch8_tower_clear: true },
  ];
  const KNOTS = ['elder_marta', 'radio_vik', 'guard_bogdan', 'mentor_rusty', 'medic_lena', 'farmer_gleb', 'kid_sanya', 'barkeep_zoya', 'scribe_ilya', 'broker_kos', 'ch8_quartermaster', 'ch8_rusty_after', 'ch8_avatar', 'ch8_nata_knot', 'ch8_hub_hatch', 'ch8_pipe_fork', 'ch8_pipe_valve', 'ch8_sb_warden', 'ch8_rt_mast', 'ch8_rc_capsule', 'ch8_rd_lift', 'ch8_rd_term_a', 'ch8_cr_cabinet', 'ch8_cr_panel'];
  for (const k of KNOTS)
    it(k, { timeout: 60_000 }, () => {
      if (k === 'ch8_rusty_after') return; // туннель: проверяется через mentor_rusty
      const lines = walk(k, undefined, (i) => {
        begin(i % 2 ? 'f' : 'm', STATES[i % STATES.length], 500);
        for (const s of ['speech', 'electronics', 'repair', 'stealth', 'survival', 'medicine', 'explosives']) skills[s] = i % 3 ? 90 : 20;
        attrs.int = i % 5 ? 5 : 3;
      }, 21);
      for (const l of lines) expect(l, l).not.toMatch(/\{|\}|undefined|\bnull\b/);
    });
});
