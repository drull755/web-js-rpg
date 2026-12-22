import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { newCharacter } from '../src/model/character';
import { clearGame, getFlag, getGame, newGame, setFlag } from '../src/model/game';
import { countItem, emptyInventory } from '../src/model/inventory';
import { compileInk, InkCompileError } from '../src/story/compile';
import { getStoryBridge, setStoryBridge } from '../src/story/bridge';
import {
  choose,
  currentView,
  endDialogue,
  inkVariable,
  loadInkState,
  resetStory,
  saveInkState,
  setStorySource,
  startDialogue,
  storyEvents,
  type DialogueView,
} from '../src/story';
import { checkLabel, parseTags } from '../src/story/tags';
import mainStory from '../content/story/main.ink';
import { skillCheckXp } from '../src/model/leveling';

// ── Файлы ink с диска (в Node, без @types/node) ─────────────────────

interface NodeFs {
  readFileSync(p: string, enc: 'utf8'): string;
  readdirSync(p: string): string[];
}
const fsName = 'node:fs';
const fs = (await import(/* @vite-ignore */ fsName)) as NodeFs;
const STORY_DIR = new URL('../content/story/', import.meta.url).pathname;

function compileFile(name: string) {
  return compileInk(fs.readFileSync(STORY_DIR + name, 'utf8'), name, {
    resolve: (n) => STORY_DIR + n,
    read: (p) => fs.readFileSync(p, 'utf8'),
  });
}

// ── Помощники ───────────────────────────────────────────────────────

function startGame(money = 50): void {
  const character = newCharacter('Тест');
  const inventory = emptyInventory();
  inventory.money = money;
  newGame({ character, inventory }, 1);
  // Вопрос Расти об обучении (M7) проверяет tests/tutorial.test.ts; здесь — обычное меню.
  setFlag('tut:skip', true);
}

/** Подменить навыки и атрибуты: остальное — настоящий мост к игре. */
function withStats(skills: Record<string, number>, attrs: Record<string, number> = {}): void {
  setStoryBridge({ skill: (id) => skills[id] ?? 0, attr: (id) => attrs[id] ?? 5 });
}

function pick(v: DialogueView, text: string): DialogueView {
  const c = v.choices.find((ch) => ch.text.includes(text));
  if (!c) throw new Error(`Нет варианта «${text}» среди: ${v.choices.map((ch) => ch.text).join(' | ')}`);
  return choose(c.index);
}

function findChoice(v: DialogueView, text: string) {
  return v.choices.find((ch) => ch.text.includes(text));
}

beforeEach(() => {
  setStoryBridge(null);
  startGame();
});

afterEach(() => {
  if (currentView()) endDialogue();
  setStoryBridge(null);
  clearGame();
});

// ── Компиляция ──────────────────────────────────────────────────────

describe('компиляция ink', () => {
  it('main.ink собирается со всеми INCLUDE без ошибок и предупреждений', () => {
    const res = compileFile('main.ink');
    expect(res.warnings).toEqual([]);
    const rel = (p: string) => p.slice(p.indexOf('/story/') + '/story/'.length);
    const included = res.includes.map(rel).sort();
    const sub = (dir: string) => fs.readdirSync(STORY_DIR + dir + '/').filter((f) => f.endsWith('.ink')).map((f) => `${dir}/${f}`);
    // Подкаталоги истории: side, act1, chN (en — зеркала, подключаются отдельно).
    const storyDirs = fs.readdirSync(STORY_DIR).filter((d) => !d.includes('.') && d !== 'en');
    const onDisk = [...fs.readdirSync(STORY_DIR).filter((f) => f.endsWith('.ink') && f !== 'main.ink'), ...storyDirs.flatMap(sub)].sort();
    expect(included).toEqual(onDisk);
    expect(JSON.parse(res.json)).toHaveProperty('inkVersion');
  });

  it('импорт .ink через Vite-плагин даёт ту же историю', () => {
    expect(mainStory).toHaveProperty('inkVersion');
    expect(mainStory).toHaveProperty('root');
  });

  it('ошибка компиляции — InkCompileError с файлом и строкой', () => {
    const bad = '=== k ===\nПривет.\n-> nowhere\n';
    expect(() => compileInk(bad, 'bad.ink')).toThrow(InkCompileError);
    try {
      compileInk(bad, 'bad.ink');
    } catch (e) {
      expect((e as Error).message).toMatch(/bad\.ink/);
      expect((e as Error).message).toMatch(/line 3/);
      expect((e as Error).message).toMatch(/nowhere/);
    }
  });
});

// ── Теги ────────────────────────────────────────────────────────────

describe('теги', () => {
  it('разбирает speaker, portrait, check, lock, exit', () => {
    expect(parseTags(['speaker: Ржавый', 'portrait: mentor_rusty'])).toMatchObject({ speaker: 'Ржавый', portrait: 'mentor_rusty' });
    expect(parseTags(['check: speech 60', 'lock'])).toMatchObject({ check: { id: 'speech', value: 60 }, lock: true, exit: false });
    expect(parseTags(['exit', 'mood: angry'])).toMatchObject({ exit: true, other: ['mood: angry'] });
  });

  it('неизвестный навык в check — ошибка', () => {
    expect(() => parseTags(['check: charm 60'])).toThrow(/check/);
  });

  it('подписи проверок навыков и атрибутов', () => {
    expect(checkLabel('speech', 60)).toBe('[Красноречие 60]');
    expect(checkLabel('cha', 7)).toBe('[Харизма 7]');
    expect(checkLabel('stealth', 45)).toBe('[Скрытность 45]');
  });
});

// ── Наставник Ржавый ────────────────────────────────────────────────

describe('Старик Расти', () => {
  it('знакомство: имя, портрет, строки, подсказка и флаг rusty_met', () => {
    const v = startDialogue('mentor_rusty', 'mentor_rusty');
    expect(v.speaker).toBe('Старик Расти');
    expect(v.portrait).toBe('mentor_rusty');
    expect(v.lines.join(' ')).toMatch(/Очнулся/);
    expect(getFlag('rusty_met')).toBe(true);
    const hint = pick(v, 'С чего мне начать');
    expect(hint.lines.join(' ')).toMatch(/ящиков/);
    expect(findChoice(hint, 'С чего мне начать')).toBeUndefined();
  });

  it('квест q_water_pump: старт и ключ от гаража', () => {
    let v = startDialogue('mentor_rusty', 'mentor_rusty');
    v = pick(v, 'Чем я могу помочь');
    v = pick(v, 'Я схожу');
    expect(countItem(getGame().player.inventory, 'garage_key')).toBe(1);
    expect(getStoryBridge().questStatus('q_water_pump')).toBe('active');
    expect(findChoice(v, 'Чем я могу помочь')).toBeUndefined();
    expect(findChoice(v, 'Напомни про насос')).toBeDefined();
  });

  it('проверка Красноречия 60: не хватает — вариант неактивен и красный', () => {
    withStats({ speech: 35 });
    const v = startDialogue('mentor_rusty');
    const c = findChoice(v, 'недоговариваешь');
    expect(c?.check).toEqual({ skill: 'speech', value: 60, ok: false, label: '[Красноречие 60]' });
    expect(c?.disabled).toBe(true);
    expect(() => choose(c?.index ?? -1)).toThrow(/недоступен/);
  });

  it('проверка Красноречия 60: хватает — улика clue_rusty_radio и опыт', () => {
    withStats({ speech: 75 });
    const xp0 = getGame().player.character.xp;
    const v = startDialogue('mentor_rusty');
    const c = findChoice(v, 'недоговариваешь');
    expect(c?.check?.ok).toBe(true);
    expect(c?.disabled).toBeUndefined();
    const after = choose(c?.index ?? -1);
    expect(after.lines.join(' ')).toMatch(/приёмником/);
    expect(getFlag('clue_rusty_radio')).toBe(true);
    // 25 из ink (add_xp) + опыт за пройденную проверку навыка (leveling.skillCheckXp, один раз за реплику).
    expect(getGame().player.character.xp).toBe(xp0 + 25 + skillCheckXp(60));
  });

  it('уникальная реплика при низком Интеллекте', () => {
    withStats({}, { int: 2 });
    expect(findChoice(startDialogue('mentor_rusty'), 'папа')).toBeDefined();
    endDialogue();
    withStats({}, { int: 6 });
    expect(findChoice(startDialogue('mentor_rusty'), 'папа')).toBeUndefined();
  });

  it('«Пойду я» помечен как exit и заканчивает разговор', () => {
    const v = startDialogue('mentor_rusty');
    const exit = v.choices.find((c) => c.exit);
    expect(exit?.text).toMatch(/Пойду/);
    expect(choose(exit?.index ?? -1).ended).toBe(true);
  });
});

// ── Сойка ───────────────────────────────────────────────────────────

describe('Джей', () => {
  it('приветствие → торговля после закрытия окна', () => {
    const events: string[] = [];
    const offs = [
      storyEvents.on('dialogueEnded', (r) => events.push(`end:${r.npcId}:${r.knot}`)),
      storyEvents.on('tradeRequested', (r) => events.push(`trade:${r.npcId}`)),
    ];
    let v = startDialogue('trader_jay', 'trader_jay');
    expect(v.speaker).toBe('Джей');
    v = pick(v, 'Покажи');
    expect(v.ended).toBe(true);
    expect(events).toEqual([]);
    endDialogue();
    expect(events).toEqual(['end:trader_jay:trader_jay', 'trade:trader_jay']);
    offs.forEach((off) => off());
  });

  it('сделка по насосу: только при активном квесте, флаг pump_rust_deal и запчасти', () => {
    expect(findChoice(startDialogue('trader_jay'), 'запчасти')).toBeUndefined();
    endDialogue();
    let v = pick(pick(startDialogue('mentor_rusty'), 'Чем я могу помочь'), 'Я схожу');
    endDialogue();
    v = pick(startDialogue('trader_jay'), 'запчасти');
    v = pick(v, 'По рукам');
    expect(getFlag('pump_rust_deal')).toBe(true);
    expect(countItem(getGame().player.inventory, 'pump_parts')).toBe(1);
    expect(findChoice(v, 'запчасти')).toBeUndefined();
  });
});

// ── Рейдер у ворот ──────────────────────────────────────────────────

describe('Рейдер у ворот', () => {
  it('взятка: −20 жетонов, gate_outcome = bribe, репутация Ржавых растёт', () => {
    let v = startDialogue('raider_gate', 'raider_gate');
    v = pick(v, 'Заплатить');
    expect(v.ended).toBe(true);
    expect(getGame().player.inventory.money).toBe(30);
    expect(getFlag('gate_outcome')).toBe('bribe');
    expect(getGame().factions['rust']).toBe(2);
  });

  it('без денег вариант взятки скрыт', () => {
    getGame().player.inventory.money = 5;
    const v = startDialogue('raider_gate');
    expect(findChoice(v, 'Заплатить')).toBeUndefined();
    expect(findChoice(v, 'нет столько')).toBeDefined();
  });

  it('Харизма 7 — пропускает', () => {
    withStats({}, { cha: 8 });
    const v = startDialogue('raider_gate');
    const c = findChoice(v, 'свои');
    expect(c?.check).toMatchObject({ skill: 'cha', value: 7, ok: true, label: '[Харизма 7]' });
    expect(choose(c?.index ?? -1).ended).toBe(true);
    expect(getFlag('gate_outcome')).toBe('passed');
  });

  it('Красноречие 50 не хватает — вариант неактивен', () => {
    withStats({ speech: 20 });
    const c = findChoice(startDialogue('raider_gate'), 'мастерских');
    expect(c?.disabled).toBe(true);
    expect(c?.check?.label).toBe('[Красноречие 50]');
  });

  it('Скрытность без #lock: провал ведёт в драку и start_combat', () => {
    withStats({ stealth: 10 });
    const events: string[] = [];
    const offs = [
      storyEvents.on('dialogueEnded', () => events.push('end')),
      storyEvents.on('combatRequested', (r) => events.push(`combat:${r.npcId}`)),
    ];
    let v = startDialogue('raider_gate', 'raider_gate');
    const c = findChoice(v, 'проскользнуть');
    expect(c?.check?.ok).toBe(false);
    expect(c?.disabled).toBeUndefined();
    v = choose(c?.index ?? -1);
    expect(v.lines.join(' ')).toMatch(/крыса/);
    expect(getFlag('gate_outcome')).toBe('fight');
    endDialogue();
    expect(events).toEqual(['end', 'combat:raider_gate']);
    offs.forEach((off) => off());
  });

  it('Скрытность 45 хватает — проскользнул', () => {
    withStats({ stealth: 60 });
    pick(startDialogue('raider_gate'), 'проскользнуть');
    expect(getFlag('gate_outcome')).toBe('passed');
  });
});

// ── Жители ──────────────────────────────────────────────────────────

describe('generic_villager', () => {
  it('реплики по npc_id, npc_id не становится флагом', () => {
    let v = startDialogue('generic_villager', 'villager_bors');
    expect(v.speaker).toBeUndefined(); // имя берёт окно из NpcDef
    expect(v.lines.join(' ')).toMatch(/Чиню/);
    v = pick(v, 'Что нового');
    expect(v.lines.join(' ')).toMatch(/шестерни/);
    expect(v.choices.find((c) => c.exit)?.text).toMatch(/Бывай/);
    endDialogue();
    expect(getFlag('npc_id')).toBeUndefined();

    expect(startDialogue('generic_villager', 'villager_tonya').lines.join(' ')).toMatch(/Кактусы/);
    endDialogue();
    expect(startDialogue('generic_villager', 'someone_else').lines.join(' ')).toMatch(/Житель/);
    endDialogue();
    expect(startDialogue('generic_villager').lines.join(' ')).toMatch(/Житель/);
  });
});

// ── Сохранение и флаги ──────────────────────────────────────────────

describe('состояние ink', () => {
  it('сохранение и загрузка: счётчики посещений и переменные переживают перезапуск', () => {
    let v = startDialogue('mentor_rusty');
    v = pick(v, 'Где я');
    endDialogue();
    const saved = saveInkState();
    expect(getGame().inkState).toBe(saved);

    resetStory();
    expect(inkVariable('rusty_met')).toBe(true); // флаг игры перенёсся в чистую историю
    setFlag('rusty_met', undefined);
    resetStory();
    expect(inkVariable('rusty_met')).toBe(false);

    loadInkState(saved);
    expect(inkVariable('rusty_met')).toBe(true);
    v = startDialogue('mentor_rusty');
    expect(v.lines.join(' ')).not.toMatch(/Очнулся/);
    expect(findChoice(v, 'Где я')).toBeUndefined();
  });

  it('новая игра сбрасывает историю, загрузка игры поднимает её inkState', () => {
    startDialogue('mentor_rusty');
    endDialogue();
    const old = getGame();
    expect(inkVariable('rusty_met')).toBe(true);
    startGame();
    expect(inkVariable('rusty_met')).toBe(false);
    newGame(old.player, 1); // ещё одна свежая игра
    expect(inkVariable('rusty_met')).toBe(false);
    loadInkState(old.inkState);
    expect(inkVariable('rusty_met')).toBe(true);
  });

  it('флаги ↔ переменные ink: копия при старте, запись обратно, внешние изменения', () => {
    setFlag('jay_met', true);
    const v = startDialogue('trader_jay');
    expect(v.lines.join(' ')).toMatch(/Снова ты/);
    endDialogue();

    setFlag('jay_discount', true);
    expect(inkVariable('jay_discount')).toBe(true);

    withStats({ barter: 80 });
    setFlag('jay_discount', false);
    const v2 = startDialogue('trader_jay');
    pick(v2, 'скидка');
    expect(getFlag('jay_discount')).toBe(true);
  });

  it('get_flag / set_flag и подмена истории', () => {
    const { json } = compileInk(
      [
        'EXTERNAL get_flag(name)',
        'EXTERNAL set_flag(name, value)',
        'EXTERNAL give_item(id, n)',
        '=== t ===',
        '# speaker: Тест',
        'Флаг: {get_flag("door")}.',
        '~ set_flag("door", "open")',
        '~ give_item("water", 2)',
        '* [Дальше] Готово.',
        '- -> END',
      ].join('\n'),
      't.ink',
    );
    setStorySource(json);
    try {
      const v = startDialogue('t');
      expect(v.lines).toEqual(['Флаг: 0.']);
      expect(getFlag('door')).toBe('open');
      expect(countItem(getGame().player.inventory, 'water')).toBe(2);
      expect(choose(0)).toMatchObject({ lines: ['Готово.'], ended: true });
    } finally {
      setStorySource(mainStory);
    }
  });
});
