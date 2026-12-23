/** Глава 3 «Ржавый крюк»: пути к ключу-частоте за героя и героиню, судьба загонов, побочные квесты. */
import { afterEach, describe, expect, it } from 'vitest';
import { clearGame, getGame, getRep } from '../src/model/game';
import { getQuestState, questStatus } from '../src/quests';
import { currentView, endDialogue, startDialogue } from '../src/story';
import { setStoryBridge } from '../src/story/bridge';
import { activeForces, forceMods } from '../src/world/storyForces';
import { isZoneUnlocked } from '../src/world/zoneState';
import { zoneOfChapter } from '../src/world/zones';
import { attrs, disabled, GENDERS, getFlag, goTo, has, items, peek, rosterFor, setFlag, skills, startLate, talk, winForces, type Gender } from './story-late-fixtures';

const Q = 'ch3_main_hook';
const stage = (): string | undefined => getQuestState(Q)?.stage;

function begin(g: Gender, flags: Record<string, string | number | boolean> = {}): void {
  startLate(g, { act1_done: true, ch1_done: true, act1_choice: 'expose', ...flags });
  setFlag('ch2_done', true);
  expect(questStatus(Q)).toBe('active');
  expect(stage()).toBe('gate');
}

/** Пошлина → Вера → книга Гуся: стадия key. */
function toKey(g: Gender, flags: Record<string, string | number | boolean> = {}): void {
  begin(g, flags);
  talk('ch3_toll_keeper', 'Сто жетонов. Держи.');
  expect(stage()).toBe('vera');
  talk('ch3_mother_vera', 'Мне нужна пластина', 'Пойду.');
  expect(stage()).toBe('truth');
  talk('ch3_dockmaster_gus', 'Восемьдесят жетонов');
  expect(getFlag('clue_rusty_ledger')).toBe(true);
  expect(stage()).toBe('key');
}

function done(way: string): void {
  expect(getFlag('ch3_way')).toBe(way);
  expect(items('ch3_choir_key')).toBe(1);
  expect(getFlag('ch3_pens_fate')).toBeTruthy();
  expect(questStatus(Q)).toBe('completed');
  expect(getQuestState(Q)?.outcome).toBe(way);
  expect(getFlag('ch3_done')).toBe(true);
  expect(isZoneUnlocked(getGame().flags, zoneOfChapter(4)!)).toBe(true);
}

/** Штурм Плотины: свита и Крановщик. */
function storm(retinue: boolean): void {
  goTo('ch3_dam_hall');
  expect(winForces('ch3_dam_hall').sort()).toEqual(retinue ? ['crane', 'retinue'] : ['crane']);
  expect(getFlag('ch3_vera_fate')).toBe('exiled');
}

afterEach(() => {
  if (currentView()) endDialogue();
  setStoryBridge(null);
  clearGame();
});

describe.each(GENDERS)('глава 3, путь за %s', (g) => {
  it('бунт: оружие за деньги, Тамара, Крановщик', () => {
    toKey(g);
    talk('ch3_captive_tamara', 'Что нужно, чтобы вы поднялись?', 'Держись.');
    talk('ch3_pn_gate', 'Сто пятьдесят');
    talk('ch3_captive_tamara', 'Оружие внутри.');
    expect(getFlag('ch3_captives_freed')).toBe(true);
    expect(getFlag('ch3_rust_hostile')).toBe(true);
    storm(true);
    done('uprising');
    expect(getFlag('ch3_pens_fate')).toBe('freed');
    expect(getRep('rust')).toBeLessThanOrEqual(-40);
  });

  it('бой без бунта: рубильник на Плотине, потом решение у Тамары', () => {
    toKey(g);
    talk('ch3_dh_gate', 'Дёрнуть рубильник');
    storm(true);
    expect(stage()).toBe('after');
    talk('ch3_captive_tamara', 'Теперь мне решать, что с вами будет.', 'Вы свободны. Все.');
    done('uprising');
  });

  it('Крановщик побеждён раньше, чем прочитана книга: квест догоняет', () => {
    begin(g);
    talk('ch3_toll_keeper', 'Сто жетонов. Держи.');
    talk('ch3_mother_vera', 'Пойду.');
    talk('ch3_dh_gate', 'Дёрнуть рубильник');
    winForces('ch3_dam_hall');
    // Книга уже не нужна: пластина снята с Крановщика.
    expect(stage()).toBe('after');
    expect(items('ch3_choir_key')).toBe(1);
  });

  it('кража: сейф, копия, изгнан Гусь; загоны можно открыть ночью', () => {
    toKey(g);
    skills.stealth = 65;
    skills.lockpick = 70;
    skills.electronics = 55;
    talk('ch3_dh_safe', 'Дождаться', 'Вскрыть.', 'Снять копию');
    expect(getFlag('ch3_key_copied')).toBe(true);
    expect(getFlag('ch3_gus_fate')).toBe('exiled');
    talk('ch3_captive_tamara', 'Теперь мне решать, что с вами будет.', 'Открыть ворота ночью');
    done('theft');
  });

  it('кража ключом Павла; загоны отбиты боем у ворот', () => {
    toKey(g);
    skills.speech = 60;
    talk('ch3_engineer_pavel', 'Мне нужен ключ от сейфа.', 'Пойду.');
    talk('ch3_dh_safe', 'Дождаться', 'Открыть ключом Павла.', 'Забрать оригинал.');
    talk('ch3_pn_gate', 'Значит, решим с тобой.');
    expect(winForces('ch3_pens')).toEqual(['wardens']);
    talk('ch3_captive_tamara', 'Теперь мне решать, что с вами будет.', 'Вы свободны. Все.');
    done('theft');
  });

  it('Торг: порог 70, Кос сдвигает на 15; загоны остаются', () => {
    toKey(g);
    talk('ch3_mother_vera', 'Купить жетон Торга', 'Пойду.');
    const at = (n: number): boolean => {
      skills.speech = n;
      return !disabled(peekAuction(), 'Ключ открывает узлы');
    };
    expect(at(69)).toBe(false);
    expect(at(70)).toBe(true);
    setFlag('act1_kos_favor', true);
    expect(at(55)).toBe(true);
    setFlag('act1_kos_favor', false);
    skills.speech = 70;
    if (g === 'f') talk('ch3_mother_vera', 'к Торгу', 'Ключ открывает узлы', 'У меня уже была одна старуха');
    else talk('ch3_mother_vera', 'к Торгу', 'Ключ открывает узлы');
    expect(getFlag('ch3_rust_ally')).toBe(true);
    talk('ch3_mother_vera', 'Это не моё дело.');
    expect(getFlag('ch3_pens_fate')).toBe('remain');
    done('deal');
  });

  it('инженер: починить; загоны выкупить', () => {
    toKey(g);
    skills.repair = 70;
    talk('ch3_dh_dispenser', 'Починить механику');
    expect(stage()).toBe('after');
    talk('ch3_mother_vera', 'Выкупаю всех.');
    expect(getFlag('ch3_pens_fate')).toBe('bought');
    done('engineer');
  });

  it('инженер: перепрошить — порог 75 падает от улик, загоны распущены', () => {
    toKey(g, { clue_choir_map: true, act1_core_seen: true });
    skills.speech = 50;
    talk('ch3_engineer_pavel', 'Его можно перепрошить.', 'Пойду.');
    skills.electronics = 44;
    expect(disabled(peek('ch3_dh_dispenser'), 'Перепрошить')).toBe(true);
    skills.electronics = 45;
    talk('ch3_dh_dispenser', 'Перепрошить');
    expect(getFlag('ch3_quota_broken')).toBe(true);
    expect(getFlag('ch3_pens_fate')).toBe('released');
    done('engineer');
  });

  it('подлог: печать Дорна, письмо, Гусь изгнан', () => {
    toKey(g, { ch2_seal_stolen: true });
    skills.speech = 65;
    talk('ch3_hm_ledger_box', 'Написать от имени Гуся');
    talk('ch3_mother_vera', 'Посмотри, кому пишет');
    expect(getFlag('ch3_gus_framed')).toBe(true);
    talk('ch3_captive_tamara', 'Теперь мне решать, что с вами будет.', 'Я ничего не могу сделать.');
    done('frame');
  });

  it('вход: Жаворонок, бой у Шлагбаума, канава без навыков', () => {
    begin(g, { ch2_lark_friend: true });
    talk('ch3_toll_keeper', 'Я от Жаворонка.');
    expect(stage()).toBe('vera');
    clearGame();
    begin(g, { act1_kos_threatened: true });
    expect(has(peek('ch3_toll_keeper'), 'Сто жетонов')).toBe(false);
    talk('ch3_toll_keeper', 'Подними шлагбаум.');
    expect(winForces('ch3_toll_gate')).toEqual(['toll']);
    expect(stage()).toBe('vera');
    clearGame();
    begin(g);
    talk('ch3_ss_drain', 'Проскользнуть');
    expect(stage()).toBe('vera');
  });

  it('выкуп до ключа: бунта нет, Тамара подсказывает сейф, кража завершает квест', () => {
    toKey(g);
    getGame().player.inventory.money = 5000;
    talk('ch3_mother_vera', 'Поговорим о загонах.', 'Выкупаю всех.');
    expect(getFlag('ch3_pens_fate')).toBe('bought');
    expect(startDialogue('ch3_captive_tamara').lines.join(' ')).toContain('сейф');
    skills.lockpick = 70;
    talk('ch3_dh_safe', 'Дождаться', 'Вскрыть.', 'Забрать оригинал.');
    done('theft');
    expect(startDialogue('ch3_captive_tamara').lines.join(' ')).not.toContain('сейф');
  });

  it('вход после ссоры у Шлагбаума: штраф вышибале', () => {
    begin(g);
    talk('ch3_toll_keeper', 'Подними шлагбаум.');
    expect(activeForces('ch3_toll_gate').map((f) => f.id)).toEqual(['toll']);
    talk('ch3_mother_vera', 'Триста жетонов.');
    expect(activeForces('ch3_toll_gate')).toEqual([]);
    expect(getFlag('ch3_rust_hostile')).toBe(false);
    expect(stage()).toBe('vera');
  });

  it('гонка, баржа и счёт Коса', () => {
    toKey(g, { act1_kos_favor: true });
    skills.repair = 55;
    talk('ch3_hm_race', 'Подкрутить', 'Двести');
    expect(getQuestState('ch3_side_crane_race')?.outcome).toBe('won');
    talk('ch3_dockmaster_gus', 'Что за баржа', 'Пойду.');
    talk('ch3_gb_log');
    expect(questStatus('ch3_side_ghost_barge')).toBe('completed');
    expect(items('ch3_harpoon')).toBe(1);
    expect(rosterFor(getGame(), 'ch3_hook_market')).toContain('broker_kos');
    talk('ch3_kos', 'Ты говорил про услугу.', 'Бывай.');
    talk('ch3_captive_tamara', 'Мне нужна Рита.', 'Сунуть ловчему', 'Держись.');
    expect(getQuestState('ch3_side_kos_due')?.outcome).toBe('rita');
  });

  it('Кос мстит: засада или мир', () => {
    begin(g, { act1_kos_threatened: true });
    talk('ch3_kos', 'Чего ты хочешь?', 'Бывай.');
    expect(activeForces('ch3_scrap_sea').map((f) => f.id)).toEqual(['kos_thugs']);
    winForces('ch3_scrap_sea');
    expect(getQuestState('ch3_side_kos_due')?.outcome).toBe('ambush');
    clearGame();
    begin(g, { act1_kos_threatened: true });
    skills.speech = 65;
    talk('ch3_kos', 'Чего ты хочешь?', 'Мириться дешевле.', 'Бывай.');
    expect(getQuestState('ch3_side_kos_due')?.outcome).toBe('settled');
    expect(activeForces('ch3_scrap_sea')).toEqual([]);
  });
});

/** Окно Торга без выбора. */
function peekAuction() {
  return talk('ch3_mother_vera', 'к Торгу');
}

describe('глава 3: эпизоды по полу', () => {
  it('героиня: бунт изнутри — без проноса оружия, без свиты, враги бьют слабее', () => {
    toKey('f');
    talk('ch3_captive_tamara', 'А если я окажусь', 'Держись.');
    talk('ch3_dockmaster_gus', 'Запиши меня в партию.');
    expect(getFlag('ch3_g_captive_disguise')).toBe(true);
    expect(activeForces('ch3_pens')).toEqual([]);
    talk('ch3_captive_tamara', 'Подождать пересменки');
    expect(forceMods('ch3_dam_hall')?.damage).toBeLessThan(1);
    storm(false);
    done('uprising');
  });

  it('героиня: наследница Матери и первая баржа', () => {
    for (const stop of [true, false]) {
      toKey('f');
      skills.speech = 70;
      talk('ch3_mother_vera', 'Купить жетон Торга', 'Пойду.');
      talk('ch3_mother_vera', 'к Торгу', 'Ключ открывает узлы', 'Согласна.', stop ? 'Баржа не пойдёт.' : 'Пусть идёт.');
      expect(getFlag('ch3_g_vera_daughter')).toBe(true);
      expect(getFlag(stop ? 'ch3_barge_stopped' : 'ch3_barge_sent')).toBe(true);
      clearGame();
    }
  });

  it('герой: ринг — три боя, вышибалы больше не трогают', () => {
    toKey('m');
    attrs.end = 7;
    attrs.agi = 6;
    talk('ch3_hm_pit', 'Выйти на ринг.', 'Держать удар', 'Не стоять на месте.', 'Измотать');
    expect(getFlag('ch3_g_pit_champion')).toBe(true);
    talk('ch3_mother_vera', 'Это не моё дело.');
    done('pit');
    setFlag('ch3_rust_hostile', true);
    setFlag('ch3_pens_open', false);
    expect(activeForces('ch3_pens')).toEqual([]);
  });

  it('герою не предлагают ни загон, ни наследство; героине — ринг', () => {
    toKey('m');
    expect(has(peek('ch3_captive_tamara'), 'с этой стороны сетки')).toBe(false);
    skills.speech = 70;
    talk('ch3_mother_vera', 'Купить жетон Торга', 'Пойду.');
    expect(has(talk('ch3_mother_vera', 'к Торгу', 'Ключ открывает узлы'), 'Согласна')).toBe(false);
    clearGame();
    toKey('f');
    expect(peek('ch3_hm_pit').choices).toHaveLength(0);
  });
});
