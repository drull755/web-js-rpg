/**
 * Акт 1 (M6): основной сюжет — Голос, вышка, бункер «Родник», поворот с Мартой.
 * Прохождение каждого пути через настоящий рантайм ink и движок квестов: выборы, флаги, квесты, репутация.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { newCharacter } from '../src/model/character';
import { clearGame, getFlag, getGame, getRep, newGame, setCurrentLocation } from '../src/model/game';
import { countItem, emptyInventory } from '../src/model/inventory';
import { compileInk } from '../src/story/compile';
import { setStoryBridge } from '../src/story/bridge';
import { choose, currentView, endDialogue, inkVariable, startDialogue, type DialogueView } from '../src/story';
import { getQuestState, manualQuestDefs, notify, questStatus } from '../src/quests';
import type { QuestDef } from '../src/quests/types';

// ── Файлы ink с диска (в Node, без @types/node) ─────────────────────

interface NodeFs {
  readFileSync(p: string, enc: 'utf8'): string;
  readdirSync(p: string): string[];
}
const fsName = 'node:fs';
const fs = (await import(/* @vite-ignore */ fsName)) as NodeFs;
const STORY_DIR = new URL('../content/story/', import.meta.url).pathname;
const ACT1_DIR = STORY_DIR + 'act1/';
const act1Files = fs.readdirSync(ACT1_DIR).filter((f) => f.endsWith('.ink'));
const act1Source = act1Files.map((f) => fs.readFileSync(ACT1_DIR + f, 'utf8')).join('\n');

const MAIN_QUESTS = ['main_01_signal', 'main_02_bunker', 'main_03_truth'];
const mainDefs = (): QuestDef[] => manualQuestDefs().filter((d) => MAIN_QUESTS.includes(d.id));

// ── Помощники ───────────────────────────────────────────────────────

let skills: Record<string, number> = {};
let attrs: Record<string, number> = {};

function startGame(money = 0): void {
  const inventory = emptyInventory();
  inventory.money = money;
  newGame({ character: newCharacter('Тест'), inventory }, 1);
  skills = {};
  attrs = {};
  setStoryBridge({ skill: (id) => skills[id] ?? 0, attr: (id) => attrs[id] ?? 5 });
}

const money = (): number => getGame().player.inventory.money;
const items = (id: string): number => countItem(getGame().player.inventory, id);

function choiceTexts(v: DialogueView): string[] {
  return v.choices.map((c) => c.text);
}

function pick(v: DialogueView, text: string): DialogueView {
  const c = v.choices.find((ch) => ch.text.includes(text));
  if (!c) throw new Error(`Нет варианта «${text}» среди: ${choiceTexts(v).join(' | ')}`);
  return choose(c.index);
}

/** Разговор: узел и выборы по подстроке; в конце окно закрывается. Возвращает последний вид. */
function talk(knot: string, ...picks: string[]): DialogueView {
  let v = startDialogue(knot, knot.startsWith('act1_') ? undefined : knot);
  for (const p of picks) v = pick(v, p);
  const last = v;
  endDialogue();
  return last;
}

function has(v: DialogueView, text: string): boolean {
  return v.choices.some((c) => c.text.includes(text));
}

function disabled(v: DialogueView, text: string): boolean | undefined {
  return v.choices.find((c) => c.text.includes(text))?.disabled;
}

// Пути, собранные из шагов (каждый шаг — один разговор).
function takeSignalQuest(): void {
  talk('radio_vik', 'Тебе нужна помощь?', 'Схожу на вышку.', 'Бывай.');
}

function fixTowerBySneak(): void {
  skills.stealth = 50;
  talk('act1_tower_antenna', 'Обойти лагерь', 'Поставить катушку Вика', 'Осмотреть железный ящик', 'Спуститься.');
}

function traceSignal(): void {
  talk('radio_vik', 'Антенна на месте.', 'Бывай.');
}

function reachBunkerQuest(): void {
  takeSignalQuest();
  fixTowerBySneak();
  traceSignal();
}

function openBunkerWithHack(): void {
  skills.electronics = 60;
  talk('act1_bunker_door', 'Вскрыть панель');
}

function seeCore(): void {
  talk('act1_bunker_core', 'Уйти.');
}

function reachConfront(): void {
  reachBunkerQuest();
  openBunkerWithHack();
  seeCore();
}

beforeEach(() => startGame());

afterEach(() => {
  if (currentView()) endDialogue();
  setStoryBridge(null);
  clearGame();
});

// ── Компиляция и ссылки ─────────────────────────────────────────────

describe('акт 1: ink и ссылки', () => {
  it('main.ink подключает все файлы act1 и собирается без предупреждений', () => {
    const res = compileInk(fs.readFileSync(STORY_DIR + 'main.ink', 'utf8'), 'main.ink', {
      resolve: (n) => STORY_DIR + n,
      read: (p) => fs.readFileSync(p, 'utf8'),
    });
    expect(res.warnings).toEqual([]);
    const included = res.includes.filter((p) => p.includes('/act1/')).map((p) => p.slice(p.lastIndexOf('/') + 1)).sort();
    expect(included).toEqual([...act1Files].sort());
  });

  it('узлы четырёх NPC хаба и объектов локаций существуют', () => {
    for (const knot of ['elder_marta', 'radio_vik', 'scribe_ilya', 'broker_kos']) expect(act1Source).toContain(`=== ${knot} ===`);
    const pois = mainDefs().flatMap((d) => Object.values(d.locations ?? {}).flatMap((l) => (l.pois ?? []).map((p) => p.id)));
    expect(pois.sort()).toEqual(['act1_archive_plan', 'act1_bunker_core', 'act1_bunker_door', 'act1_bunker_note', 'act1_bunker_security', 'act1_tower_antenna']);
    for (const id of pois) expect(act1Source, id).toContain(`=== ${id} ===`);
  });

  it('у сюжетных квестов цепочка и все флаги целей ставит ink', () => {
    const defs = mainDefs();
    expect(defs.map((d) => d.id).sort()).toEqual(MAIN_QUESTS);
    const starts = defs.flatMap((d) => (d.onComplete ?? []).filter((e) => e.type === 'startQuest').map((e) => (e.type === 'startQuest' ? e.quest : '')));
    expect(starts).toEqual(expect.arrayContaining(['main_02_bunker', 'main_03_truth']));
    for (const d of defs)
      for (const s of d.stages)
        for (const o of s.objectives) {
          if (o.type !== 'flag') continue;
          const setByInk = act1Source.includes(`set_flag("${o.flag}"`) || act1Source.includes(`VAR ${o.flag} `);
          expect(setByInk, `${d.id}/${s.id}/${o.id}: флаг ${o.flag}`).toBe(true);
        }
  });

  it('ink открывает все четыре сюжетные локации флагами reveal_*', () => {
    const quests = JSON.stringify(mainDefs());
    for (const id of ['radio_tower', 'signal_bunker', 'order_archive', 'rust_market']) {
      const flag = `reveal_${id}`;
      expect(act1Source.includes(`set_flag("${flag}"`) || quests.includes(`"${flag}"`), flag).toBe(true);
    }
  });

  it('проверки навыков в акте 1 — с порогами 40–70', () => {
    const values = [...act1Source.matchAll(/#check: ([a-z]+) (\d+)/g)].map((m) => ({ id: m[1]!, v: Number(m[2]) }));
    expect(values.length).toBeGreaterThan(10);
    for (const { id, v } of values) if (!['str', 'agi', 'end', 'per', 'int', 'cha'].includes(id)) expect(v, id).toBeGreaterThanOrEqual(40);
    for (const { id, v } of values) if (!['str', 'agi', 'end', 'per', 'int', 'cha'].includes(id)) expect(v, id).toBeLessThanOrEqual(70);
  });
});

// ── main_01_signal ──────────────────────────────────────────────────

describe('main_01_signal: вышка', () => {
  it('первый разговор с Виком и выдача квеста', () => {
    const v = startDialogue('radio_vik', 'radio_vik');
    expect(v.speaker).toBe('Вик');
    expect(v.lines.join(' ')).toContain('Я Вик');
    expect(has(v, 'Что за сигнал')).toBe(true);
    expect(has(v, 'всегда звучит одинаково')).toBe(false);
    let w = pick(v, 'Что за сигнал');
    expect(w.lines.join(' ')).toContain('чистая вода');
    w = pick(w, 'Тебе нужна помощь?');
    w = pick(w, 'Схожу на вышку.');
    endDialogue();
    expect(questStatus('main_01_signal')).toBe('active');
    expect(getFlag('reveal_radio_tower')).toBe(true);
    expect(items('antenna_coil')).toBe(1);
  });

  it('скрытность: прокрасться, поставить катушку, найти журнал, взять пеленг', () => {
    takeSignalQuest();
    fixTowerBySneak();
    expect(getFlag('act1_tower_sneak')).toBe(true);
    expect(getFlag('act1_antenna_fixed')).toBe(true);
    expect(items('antenna_coil')).toBe(0);
    expect(items('maintenance_log')).toBe(1);
    expect(inkVariable('clue_tower_log')).toBe(true);
    expect(getQuestState('main_01_signal')?.stage).toBe('report');
    expect(getFlag('poiDone:radio_tower:act1_tower_antenna')).toBe(true);
    traceSignal();
    expect(questStatus('main_01_signal')).toBe('completed');
    expect(questStatus('main_02_bunker')).toBe('active');
    expect(getFlag('reveal_signal_bunker')).toBe(true);
    expect(inkVariable('vik_heard_full')).toBe(true);
    expect(getRep('settlers')).toBe(5);
  });

  it('разговор: договориться с падальщиками (Красноречие 50), без навыка вариант закрыт', () => {
    takeSignalQuest();
    let v = startDialogue('act1_tower_antenna');
    expect(disabled(v, 'договориться')).toBe(true);
    endDialogue();
    skills.speech = 50;
    skills.repair = 40;
    v = talk('act1_tower_antenna', 'договориться', 'Поставить катушку Вика');
    expect(getFlag('act1_tower_talked')).toBe(true);
    expect(getFlag('act1_antenna_fixed')).toBe(true);
    expect(has(v, 'Осмотреть железный ящик')).toBe(true);
  });

  it('жетоны: откупиться тридцатью', () => {
    startGame(40);
    takeSignalQuest();
    talk('act1_tower_antenna', 'тридцать жетонов', 'Поставить катушку');
    expect(money()).toBe(10);
    expect(getFlag('act1_antenna_fixed')).toBe(true);
  });

  it('бой: провал скрытности → драка, три убитых у вышки → путь наверх, контакт из щитка (Ремонт 60)', () => {
    takeSignalQuest();
    skills.stealth = 10;
    talk('act1_tower_antenna', 'Обойти лагерь');
    expect(getFlag('act1_tower_hostile')).toBe(true);
    expect(getQuestState('main_01_signal')?.stage).toBe('approach');
    setCurrentLocation('radio_tower');
    for (let i = 0; i < 3; i++) notify({ type: 'kill', enemyDefId: 'raider_thug' });
    expect(getQuestState('main_01_signal')?.stage).toBe('fix');
    expect(getFlag('act1_tower_clear')).toBe(true);
    skills.repair = 60;
    const v = startDialogue('act1_tower_antenna');
    expect(has(v, 'Обойти лагерь')).toBe(false);
    pick(v, 'Собрать контакт');
    endDialogue();
    expect(getFlag('act1_antenna_fixed')).toBe(true);
    expect(items('antenna_coil')).toBe(1);
  });
});

// ── main_02_bunker ──────────────────────────────────────────────────

describe('main_02_bunker: три пути к ключ-карте', () => {
  beforeEach(() => reachBunkerQuest());

  function openWithCard(): void {
    talk('act1_bunker_door', 'Вставить ключ-карту');
  }

  it('Орден: Красноречие 55 — карта без условий', () => {
    skills.speech = 55;
    talk('scribe_ilya', 'Что Орден знает о Голосе?', 'Мне нужна ключ-карта', 'Голос угрожает и Ордену', 'Не буду мешать.');
    expect(getFlag('reveal_order_archive')).toBe(true);
    expect(items('bunker_keycard')).toBe(1);
    expect(getQuestState('main_02_bunker')?.stage).toBe('door');
    openWithCard();
    expect(questStatus('main_02_bunker')).toBe('completed');
    expect(getFlag('main_02_bunker_outcome')).toBe('order');
    expect(getRep('order')).toBe(5);
    expect(questStatus('main_03_truth')).toBe('active');
  });

  it('Орден: обещание отдать память станции, потом сдача данных', () => {
    talk('scribe_ilya', 'Мне нужна ключ-карта', 'Чего хочет Орден', 'Договорились');
    expect(inkVariable('act1_promised_order')).toBe(true);
    openWithCard();
    talk('act1_bunker_core', 'Скопировать память', 'Уйти.');
    expect(getFlag('act1_order_data')).toBe(true);
    talk('scribe_ilya', 'память станции');
    expect(getFlag('act1_order_got_data')).toBe(true);
    expect(getRep('order')).toBe(20);
  });

  it('Орден: доверие (репутация 20) — карта сразу', () => {
    getGame().factions.order = 20;
    talk('scribe_ilya', 'Мне нужна ключ-карта');
    expect(items('bunker_keycard')).toBe(1);
    expect(getFlag('act1_card_order')).toBe(true);
  });

  it('Ржавые: купить за 150 и узнать про батареи', () => {
    getGame().player.inventory.money = 200;
    talk('broker_kos', 'Кто у вас покупает аккумуляторы?', 'Заплатить двадцать', 'Мне нужна ключ-карта', 'Беру за 150');
    expect(inkVariable('clue_kos_batteries')).toBe(true);
    expect(money()).toBe(30);
    expect(items('bunker_keycard')).toBe(1);
    openWithCard();
    expect(getFlag('main_02_bunker_outcome')).toBe('rust');
    expect(getRep('rust')).toBe(5);
  });

  it('Ржавые: торг (Бартер 50) снижает цену до 90', () => {
    getGame().player.inventory.money = 100;
    skills.barter = 50;
    const v = talk('broker_kos', 'Мне нужна ключ-карта', 'Давай честно', 'Беру за 90');
    expect(money()).toBe(10);
    expect(items('bunker_keycard')).toBe(1);
    expect(has(v, 'Бывай')).toBe(true);
  });

  it('Ржавые: угроза (Сила 7) — карта даром, репутация падает', () => {
    attrs.str = 7;
    talk('broker_kos', 'Мне нужна ключ-карта', 'разнесу твой прилавок');
    expect(items('bunker_keycard')).toBe(1);
    expect(getRep('rust')).toBe(-20);
    expect(getFlag('act1_kos_threatened')).toBe(true);
  });

  it('Техника: взлом панели (Электроника 60) — без карты', () => {
    openBunkerWithHack();
    expect(getFlag('act1_bunker_open')).toBe(true);
    expect(questStatus('main_02_bunker')).toBe('completed');
    expect(getFlag('main_02_bunker_outcome')).toBe('hack');
    expect(questStatus('main_03_truth')).toBe('active');
    expect(getFlag('poiDone:signal_bunker:act1_bunker_door')).toBe(true);
  });

  it('Техника: лом и механика (Ремонт 55)', () => {
    skills.repair = 55;
    talk('act1_bunker_door', 'Отжать привод ломом');
    expect(getFlag('main_02_bunker_outcome')).toBe('hack');
  });

  it('проваленный взлом сжигает панель и включает тревогу: дальше только картой', () => {
    skills.electronics = 30;
    const v = talk('act1_bunker_door', 'Вскрыть панель');
    expect(getFlag('act1_door_burned')).toBe(true);
    expect(getFlag('act1_bunker_alarm')).toBe(true);
    expect(has(v, 'Вскрыть панель')).toBe(false);
    expect(questStatus('main_02_bunker')).toBe('active');
  });
});

// ── main_03_truth: поворот ──────────────────────────────────────────

describe('main_03_truth: Голос — приманка, Марта — оператор', () => {
  it('терминал раскрывает приманку и переводит квест к разговору с Мартой', () => {
    reachBunkerQuest();
    openBunkerWithHack();
    const v = startDialogue('act1_bunker_core');
    expect(v.lines.join(' ')).toContain('КОЛОДЕЦ-1');
    endDialogue();
    expect(getFlag('act1_core_seen')).toBe(true);
    expect(getQuestState('main_03_truth')?.stage).toBe('confront');
  });

  it('разоблачение: репутация Поселенцев растёт, Голоса падает, акт завершён', () => {
    reachConfront();
    const v = talk('elder_marta', 'поговорить о «Роднике»', 'Рассказать о капсулах', 'Разоблачить');
    expect(v.lines.join(' ')).toContain('Акт 2 в разработке');
    expect(questStatus('main_03_truth')).toBe('completed');
    expect(getFlag('act1_choice')).toBe('expose');
    expect(getFlag('marta_deposed')).toBe(true);
    expect(getFlag('act1_done')).toBe(true);
    expect(getRep('settlers')).toBe(20);
    expect(getRep('voice')).toBe(-30);
  });

  it('шантаж без улик требует Красноречия 50; с журналом с вышки — доступен сразу', () => {
    reachConfront();
    let v = startDialogue('elder_marta', 'elder_marta');
    v = pick(v, 'поговорить о «Роднике»');
    expect(has(v, 'журнал с вышки')).toBe(true);
    v = pick(v, 'Рассказать о капсулах');
    expect(disabled(v, 'Шантаж')).toBe(true);
    endDialogue();
    // можно уйти подумать и вернуться к решению позже
    v = talk('elder_marta', 'Решение есть', 'Мне нужно подумать');
    expect(questStatus('main_03_truth')).toBe('active');
  });

  it('шантаж с рычагом: деньги и флаг marta_owes', () => {
    reachConfront();
    talk('elder_marta', 'поговорить о «Роднике»', 'журнал с вышки', 'Шантаж');
    expect(getFlag('act1_choice')).toBe('blackmail');
    expect(getFlag('marta_owes')).toBe(true);
    expect(money()).toBe(50 + 150);
    expect(getRep('settlers')).toBe(0);
    expect(getRep('voice')).toBe(5);
    expect(getFlag('act1_done')).toBe(true);
  });

  it('сговор: Голос включается обратно, Голос и Ржавые довольны, Орден — нет', () => {
    reachConfront();
    skills.electronics = 60;
    talk('act1_bunker_core', 'Выключить передатчик', 'Уйти.');
    expect(getFlag('act1_voice_off')).toBe(true);
    talk('elder_marta', 'поговорить о «Роднике»', 'Рассказать о капсулах', 'Сговор');
    expect(getFlag('act1_choice')).toBe('conspire');
    expect(getFlag('act1_voice_off')).toBe(false);
    expect(getFlag('act1_conspirator')).toBe(true);
    expect(getRep('voice')).toBe(-10 + 30);
    expect(getRep('rust')).toBe(10);
    expect(getRep('order')).toBe(-10);
  });

  it('после акта: эпилог у Вика и Марты', () => {
    reachConfront();
    talk('elder_marta', 'поговорить о «Роднике»', 'Рассказать о капсулах', 'Разоблачить');
    const vik = startDialogue('radio_vik', 'radio_vik');
    expect(vik.lines.join(' ')).toContain('Акт 2 в разработке');
    endDialogue();
    const marta = startDialogue('elder_marta', 'elder_marta');
    expect(marta.lines.join(' ')).toContain('просто старуха');
    endDialogue();
  });

  it('невыполненное обещание Ордену: Илья записывает в должники', () => {
    reachBunkerQuest();
    talk('scribe_ilya', 'Мне нужна ключ-карта', 'Чего хочет Орден', 'Договорились');
    talk('act1_bunker_door', 'Вставить ключ-карту');
    seeCore();
    talk('elder_marta', 'поговорить о «Роднике»', 'Рассказать о капсулах', 'Разоблачить');
    const before = getRep('order');
    const v = startDialogue('scribe_ilya', 'scribe_ilya');
    expect(v.lines.join(' ')).toContain('должник');
    endDialogue();
    expect(getRep('order')).toBe(before - 10);
  });
});

// ── Подсказки до поворота ───────────────────────────────────────────

describe('подсказки: Марта знает конец сообщения', () => {
  it('цитата Марты + полное сообщение у Вика открывают реплику «врач»', () => {
    talk('elder_marta', 'Что ты думаешь о Голосе?', 'Пойду.');
    expect(inkVariable('clue_marta_quote')).toBe(true);
    let v = startDialogue('radio_vik', 'radio_vik');
    expect(has(v, 'про врача')).toBe(false);
    endDialogue();
    reachBunkerQuest();
    v = talk('radio_vik', 'про врача');
    expect(inkVariable('clue_vik_marta')).toBe(true);
    expect(has(v, 'про врача')).toBe(false);
  });

  it('ожоги видны только при Восприятии 6', () => {
    let v = startDialogue('elder_marta', 'elder_marta');
    expect(has(v, 'ожогах')).toBe(false);
    endDialogue();
    attrs.per = 6;
    v = talk('elder_marta', 'ожогах');
    expect(inkVariable('clue_marta_hands')).toBe(true);
  });

  it('две улики дают вариант «Выложить всё» и рычаг для шантажа', () => {
    talk('elder_marta', 'Что ты думаешь о Голосе?', 'Пойду.');
    talk('radio_vik', 'Что за сигнал', 'всегда звучит одинаково', 'Бывай.');
    reachConfront();
    let v = startDialogue('elder_marta', 'elder_marta');
    v = pick(v, 'поговорить о «Роднике»');
    v = pick(v, 'Выложить всё');
    expect(v.lines.join(' ')).toContain('Слово „врач“');
    expect(disabled(v, 'Шантаж')).toBeFalsy();
    endDialogue();
  });

  it('взятка Марты: деньги и флаг, квест не трогается', () => {
    reachBunkerQuest();
    talk('elder_marta', 'Сигнал идёт из бункера', 'Взять жетоны');
    expect(money()).toBe(50 + 50);
    expect(getFlag('act1_marta_bribe')).toBe(true);
    expect(questStatus('main_02_bunker')).toBe('active');
  });

  it('Илья при Интеллекте 7 догадывается о трубе в Колодец', () => {
    attrs.int = 7;
    takeSignalQuest();
    talk('scribe_ilya', 'Что Орден знает о Голосе?', 'Труба «на юг»');
    expect(inkVariable('clue_archive_pipe')).toBe(true);
  });
});
