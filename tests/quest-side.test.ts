/** Побочные квесты хаба «Колодец» (M6): ink компилируется, все пути квестов проходятся через движок и диалоги. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { newCharacter } from '../src/model/character';
import { clearGame, createGameState, getFlag, getGame, getRep, setCurrentLocation, setFlag, setGame } from '../src/model/game';
import type { LocationDef } from '../src/model/gameState';
import { findItemDef, getLootTable } from '../src/model/content';
import { addItem, countItem, emptyInventory } from '../src/model/inventory';
import { SKILLS } from '../src/model/types';
import { getQuestState, manualQuestDefs, notify, questLocationRequests, questStatus, startQuest } from '../src/quests';
import { resetRuntimeDefs } from '../src/quests/registry';
import { allEnemyDefs } from '../src/rules/combat/enemies';
import { setStoryBridge } from '../src/story/bridge';
import { compileInk } from '../src/story/compile';
import { choose, currentView, endDialogue, resetStory, startDialogue, storyEvents, type DialogueView } from '../src/story';

interface NodeFs {
  readFileSync(p: string, enc: 'utf8'): string;
}
const fsName = 'node:fs';
const fs = (await import(/* @vite-ignore */ fsName)) as NodeFs;
const STORY_DIR = new URL('../content/story/', import.meta.url).pathname;

const SIDE_IDS = ['side_bogdan_night', 'side_lena_meds', 'side_gleb_crops', 'side_sanya_runaway', 'side_zoya_debt', 'side_zoya_still'];
const HUB_NPCS = ['guard_bogdan', 'medic_lena', 'farmer_gleb', 'kid_sanya', 'barkeep_zoya'];

const sideDefs = () => manualQuestDefs().filter((d) => d.id.startsWith('side_'));

function loc(id: string, danger: number): LocationDef {
  return { id, name: id, wx: 0, wy: 0, kind: 'ruins', width: 64, height: 64, danger, seed: 1, discovered: true, visited: false };
}

function fresh(money = 300): void {
  clearGame();
  resetRuntimeDefs();
  resetStory();
  setStoryBridge(null);
  const inv = emptyInventory();
  inv.money = money;
  const g = createGameState({ character: newCharacter('Тест'), inventory: inv }, 7);
  g.world.locations['start'] = loc('start', 1);
  for (const r of questLocationRequests(sideDefs())) g.world.locations[r.locationId] ??= loc(r.locationId, r.location.danger ?? 1);
  setGame(g);
}

function stats(skills: Record<string, number>, attrs: Record<string, number> = {}): void {
  setStoryBridge({ skill: (id) => skills[id] ?? 0, attr: (id) => attrs[id] ?? 5 });
}

function pick(v: DialogueView, text: string): DialogueView {
  const c = v.choices.find((ch) => ch.text.includes(text));
  if (!c) throw new Error(`Нет варианта «${text}» среди: ${v.choices.map((ch) => ch.text).join(' | ')}`);
  return choose(c.index);
}
const has = (v: DialogueView, text: string) => v.choices.some((ch) => ch.text.includes(text));
const stage = (id: string) => getQuestState(id)?.stage;
const outcome = (id: string) => getQuestState(id)?.outcome;
const inv = () => getGame().player.inventory;

beforeEach(() => fresh());
afterEach(() => {
  if (currentView()) endDialogue();
  setStoryBridge(null);
  clearGame();
});

describe('контент', () => {
  it('ink компилируется без предупреждений, все файлы side/ подключены', () => {
    const res = compileInk(fs.readFileSync(STORY_DIR + 'main.ink', 'utf8'), 'main.ink', {
      resolve: (n) => STORY_DIR + n,
      read: (p) => fs.readFileSync(p, 'utf8'),
    });
    expect(res.warnings).toEqual([]);
    const included = res.includes.filter((p) => p.includes('/side/')).map((p) => p.slice(p.lastIndexOf('/') + 1)).sort();
    expect(included).toEqual(HUB_NPCS.map((n) => `${n}.ink`).sort());
  });

  it('все шесть квестов на месте', () => {
    expect(sideDefs().map((d) => d.id).sort()).toEqual([...SIDE_IDS].sort());
  });

  it('у каждого квеста два и больше способа решения и два и больше исходов', () => {
    for (const d of sideDefs()) {
      expect(Object.keys(d.outcomes ?? {}).length, d.id).toBeGreaterThanOrEqual(2);
      const starts = d.stages.filter((s) => s.mode === 'anyOf' || s.next?.some((n) => n.when));
      expect(starts.length, d.id).toBeGreaterThan(0);
    }
  });

  it('ссылки на предметы, врагов, навыки, NPC и квестовые POI валидны', () => {
    const enemies = new Set(allEnemyDefs().map((e) => e.id));
    for (const d of sideDefs()) {
      expect(HUB_NPCS, d.id).toContain(d.giver);
      const effects = [...(d.onStart ?? []), ...(d.onComplete ?? []), ...Object.values(d.outcomes ?? {}).flatMap((o) => o.effects ?? []), ...d.stages.flatMap((s) => s.onEnter ?? [])];
      for (const e of effects) if (e.type === 'item') expect(findItemDef(e.item), `${d.id}: ${e.item}`).toBeDefined();
      for (const s of d.stages) {
        for (const o of s.objectives) {
          if (o.type === 'fetch') expect(findItemDef(o.item), `${d.id}: ${o.item}`).toBeDefined();
          if (o.type === 'fetch' && o.deliverTo) expect(HUB_NPCS).toContain(o.deliverTo);
          if (o.type === 'talk') expect(HUB_NPCS).toContain(o.npc);
          if (o.type === 'kill' && o.enemyType) expect(enemies.has(o.enemyType), `${d.id}: ${o.enemyType}`).toBe(true);
          if (o.type === 'skill') expect(SKILLS).toContain(o.skill);
          if (o.type === 'goto' || (o.type === 'kill' && o.location)) expect(d.locations?.[o.location as string], `${d.id}: ${o.id}`).toBeDefined();
        }
        for (const n of s.next ?? []) if (n.complete) expect(d.outcomes?.[n.complete], `${d.id}: ${n.complete}`).toBeDefined();
      }
      for (const l of Object.values(d.locations ?? {})) for (const p of l.pois ?? []) if (p.itemId) expect(findItemDef(p.itemId)).toBeDefined();
    }
  });

  it('shop_lena: лут-таблица ссылается на существующие предметы', () => {
    const t = getLootTable('shop_lena');
    expect(t.entries.length).toBeGreaterThan(3);
    for (const e of t.entries) expect(findItemDef(e.item), e.item).toBeDefined();
  });
});

describe('Богдан: ночь у ворот', () => {
  it('бой: трое налётчиков на тропе', () => {
    stats({});
    let v = startDialogue('guard_bogdan', 'guard_bogdan');
    v = pick(v, 'не спал');
    pick(v, 'Сделаю');
    expect(questStatus('side_bogdan_night')).toBe('active');
    setCurrentLocation('side_north_pass');
    for (let i = 0; i < 3; i++) notify({ type: 'kill', enemyDefId: 'raider_knife' });
    expect(questStatus('side_bogdan_night')).toBe('completed');
    expect(outcome('side_bogdan_night')).toBe('raid_repelled');
    expect(getRep('settlers')).toBe(10);
    endDialogue();
    expect(has(startDialogue('guard_bogdan', 'guard_bogdan'), 'Как ворота')).toBe(true);
  });

  it('расследование: следы → изгнать виновного', () => {
    expect(startQuest('side_bogdan_night')).toBe(true);
    notify({ type: 'skillCheck', skill: 'survival', target: 'gate_tracks', ok: true });
    expect(stage('side_bogdan_night')).toBe('culprit');
    expect(getFlag('bogdan_tracks_found')).toBe(true);
    let v = pick(startDialogue('guard_bogdan', 'guard_bogdan'), 'Я нашёл');
    v = pick(v, 'Гнать');
    expect(v.ended).toBe(true);
    expect(outcome('side_bogdan_night')).toBe('culprit_exposed');
    expect(getFlag('gate_traitor_exposed')).toBe(true);
  });

  it('расследование: пощадить виновного', () => {
    startQuest('side_bogdan_night');
    notify({ type: 'skillCheck', skill: 'survival', target: 'gate_tracks', ok: true });
    let v = pick(startDialogue('guard_bogdan', 'guard_bogdan'), 'Я нашёл');
    v = pick(v, 'отработает');
    expect(outcome('side_bogdan_night')).toBe('culprit_spared');
    expect(getRep('settlers')).toBe(-5);
    expect(countItem(inv(), 'ammo_9mm')).toBe(12);
  });

  it('Восприятие у ворот открывает расследование через диалог', () => {
    stats({}, { per: 8 });
    startQuest('side_bogdan_night');
    const v = pick(startDialogue('guard_bogdan', 'guard_bogdan'), 'Осмотреть засов');
    expect(stage('side_bogdan_night')).toBe('culprit');
    expect(has(v, 'Я нашёл') || v.lines.length > 0).toBe(true);
  });

  it('Восприятие 3 ничего не находит', () => {
    stats({}, { per: 3 });
    startQuest('side_bogdan_night');
    pick(startDialogue('guard_bogdan', 'guard_bogdan'), 'Осмотреть засов');
    expect(stage('side_bogdan_night')).toBe('choose');
  });
});

describe('Лена: аптечный запас и торговля', () => {
  it('торговля открывается после закрытия окна', () => {
    const ev: string[] = [];
    const off = storyEvents.on('tradeRequested', (r) => ev.push(r.npcId));
    const v = pick(startDialogue('medic_lena', 'medic_lena'), 'Покажи');
    expect(v.ended).toBe(true);
    endDialogue();
    expect(ev).toEqual(['medic_lena']);
    off();
  });

  it('аптека: ящик найден и отдан Лене', () => {
    pick(startDialogue('medic_lena', 'medic_lena'), 'озабоченно');
    pick(currentView() as DialogueView, 'Принесу');
    expect(questStatus('side_lena_meds')).toBe('active');
    endDialogue();
    addItem(inv(), 'med_supplies', 1);
    notify({ type: 'pickup', itemId: 'med_supplies', count: 1 });
    expect(stage('side_lena_meds')).toBe('deliver');
    notify({ type: 'talk', npcId: 'medic_lena', knot: 'medic_lena' });
    expect(outcome('side_lena_meds')).toBe('found');
    expect(countItem(inv(), 'med_supplies')).toBe(0);
    expect(countItem(inv(), 'stim')).toBe(2);
    expect(getRep('settlers')).toBe(15);
  });

  it('Ржавые: выторговать поставку (Бартер 55, 80 жетонов)', () => {
    stats({ barter: 60 });
    startQuest('side_lena_meds');
    let v = pick(startDialogue('medic_lena', 'medic_lena'), 'Ржавые могут');
    v = pick(v, 'Заплачу 80');
    expect(outcome('side_lena_meds')).toBe('bought');
    expect(inv().money).toBe(220);
    expect(getRep('rust')).toBe(10);
    expect(v.ended).toBe(true);
  });

  it('Ржавые: провал торга ничего не списывает', () => {
    stats({ barter: 10 });
    startQuest('side_lena_meds');
    pick(pick(startDialogue('medic_lena', 'medic_lena'), 'Ржавые могут'), 'Заплачу 80');
    expect(questStatus('side_lena_meds')).toBe('active');
    expect(inv().money).toBe(300);
  });
});

describe('Глеб: гибнущие посевы', () => {
  function toSource(): void {
    startQuest('side_gleb_crops');
    notify({ type: 'enterLocation', locationId: 'side_poison_spring' });
    expect(stage('side_gleb_crops')).toBe('source');
    setCurrentLocation('side_poison_spring');
  }
  const finish = (name: string) => {
    notify({ type: 'talk', npcId: 'farmer_gleb', knot: 'farmer_gleb' });
    expect(outcome('side_gleb_crops')).toBe(name);
  };

  it('Наука: фильтр', () => {
    toSource();
    notify({ type: 'skillCheck', skill: 'medicine', target: 'spring_source', ok: true });
    expect(stage('side_gleb_crops')).toBe('report_filter');
    finish('filter');
    expect(getFlag('gleb_filter')).toBe(true);
    expect(countItem(inv(), 'antirad')).toBe(1);
  });

  it('Выживание: отвести жилу', () => {
    toSource();
    notify({ type: 'skillCheck', skill: 'survival', target: 'spring_source', ok: true });
    finish('channel');
  });

  it('бой: два жука', () => {
    toSource();
    notify({ type: 'kill', enemyDefId: 'acid_beetle' });
    notify({ type: 'kill', enemyDefId: 'acid_beetle' });
    finish('cleared');
  });

  it('диалог: выдача и итоги', () => {
    pick(startDialogue('farmer_gleb', 'farmer_gleb'), 'Что с посевами');
    pick(currentView() as DialogueView, 'Схожу');
    expect(questStatus('side_gleb_crops')).toBe('active');
  });
});

describe('Саня: побег за Голосом', () => {
  it('отговорить красноречием', () => {
    stats({ speech: 70 });
    let v = pick(pick(startDialogue('kid_sanya', 'kid_sanya'), 'Что ты слушаешь'), 'Подумай про Колодец');
    expect(v.ended).toBe(true);
    expect(outcome('side_sanya_runaway')).toBe('stayed');
    endDialogue();
    v = startDialogue('kid_sanya', 'kid_sanya');
    expect(has(v, 'Как ты')).toBe(true);
  });

  it('проводить: холм, правда', () => {
    stats({ speech: 0, electronics: 60 });
    pick(pick(startDialogue('kid_sanya', 'kid_sanya'), 'Что ты слушаешь'), 'схожу на холм');
    expect(stage('side_sanya_runaway')).toBe('hill');
    endDialogue();
    notify({ type: 'enterLocation', locationId: 'side_antenna_hill' });
    expect(stage('side_sanya_runaway')).toBe('hill');
    notify({ type: 'skillCheck', skill: 'electronics', target: 'hill_mast', ok: true });
    expect(stage('side_sanya_runaway')).toBe('back');
    const v = pick(startDialogue('kid_sanya', 'kid_sanya'), 'Я вернулся');
    pick(v, 'Сказать правду');
    expect(outcome('side_sanya_runaway')).toBe('told_truth');
    expect(getRep('voice')).toBe(-5);
  });

  it('проводить: холм, ложь', () => {
    stats({ speech: 0 });
    startQuest('side_sanya_runaway');
    setFlag('sanya_escort', true);
    notify({ type: 'enterLocation', locationId: 'side_antenna_hill' });
    notify({ type: 'skillCheck', skill: 'electronics', target: 'hill_mast', ok: true });
    pick(pick(startDialogue('kid_sanya', 'kid_sanya'), 'Я вернулся'), 'Соврать');
    expect(outcome('side_sanya_runaway')).toBe('told_lie');
  });

  it('отпустить с рацией', () => {
    stats({ speech: 0 });
    startQuest('side_sanya_runaway');
    endDialogue();
    pick(startDialogue('kid_sanya', 'kid_sanya'), 'Вот рация');
    expect(outcome('side_sanya_runaway')).toBe('released');
    expect(getRep('voice')).toBe(10);
    expect(getFlag('sanya_gone')).toBe(true);
  });
});

describe('Зоя: долг и самогон', () => {
  const begin = () => {
    startQuest('side_zoya_debt');
  };

  it('заплатить 150', () => {
    begin();
    pick(pick(startDialogue('barkeep_zoya', 'barkeep_zoya'), 'Что с долгом'), 'Заплатить');
    expect(outcome('side_zoya_debt')).toBe('paid');
    expect(inv().money).toBe(150);
    expect(getFlag('zoya_free_drinks')).toBe(true);
  });

  it('уговорить (Красноречие 55): 60 жетонов', () => {
    stats({ speech: 60 });
    begin();
    pick(pick(startDialogue('barkeep_zoya', 'barkeep_zoya'), 'Что с долгом'), 'Поторговаться');
    expect(outcome('side_zoya_debt')).toBe('haggled');
    expect(inv().money).toBe(240);
  });

  it('провал уговора: квест остаётся', () => {
    stats({ speech: 5 });
    begin();
    pick(pick(startDialogue('barkeep_zoya', 'barkeep_zoya'), 'Что с долгом'), 'Поторговаться');
    expect(questStatus('side_zoya_debt')).toBe('active');
    expect(inv().money).toBe(300);
  });

  it('припугнуть', () => {
    stats({ melee: 70 });
    begin();
    pick(pick(startDialogue('barkeep_zoya', 'barkeep_zoya'), 'Что с долгом'), 'Припугнуть');
    expect(outcome('side_zoya_debt')).toBe('scared');
    expect(getRep('rust')).toBe(-15);
  });

  it('выбить: люди сборщика на дороге', () => {
    begin();
    setCurrentLocation('side_toll_road');
    notify({ type: 'kill', enemyDefId: 'raider_gunner' });
    notify({ type: 'kill', enemyDefId: 'raider_gunner' });
    expect(outcome('side_zoya_debt')).toBe('beaten');
    expect(getRep('rust')).toBe(-25);
    expect(inv().money).toBe(380);
  });

  it('самогон: сбор и доставка, затем готовка на месте', () => {
    startQuest('side_zoya_still');
    addItem(inv(), 'cactus_pulp', 3);
    notify({ type: 'pickup', itemId: 'cactus_pulp', count: 3 });
    expect(stage('side_zoya_still')).toBe('deliver');
    notify({ type: 'talk', npcId: 'barkeep_zoya', knot: 'barkeep_zoya' });
    expect(outcome('side_zoya_still')).toBe('delivered');
    expect(countItem(inv(), 'zoya_moonshine')).toBe(2);
  });

  it('самогон: готовка на месте по Выживанию', () => {
    startQuest('side_zoya_still');
    notify({ type: 'skillCheck', skill: 'survival', target: 'cactus_patch', ok: true });
    expect(outcome('side_zoya_still')).toBe('brewed');
    expect(countItem(inv(), 'zoya_moonshine')).toBe(4);
  });

  it('второй квест предлагается только после долга; доска и слухи', () => {
    let v = startDialogue('barkeep_zoya', 'barkeep_zoya');
    expect(has(v, 'ещё что-то')).toBe(false);
    v = pick(v, 'доска объявлений');
    expect(has(v, 'Зачем вообще нужна доска')).toBe(true);
    v = pick(v, 'Что слышно');
    expect(v.lines.join(' ')).toMatch(/бункер|Голос|Ржав/);
    endDialogue();
    begin();
    notify({ type: 'flag', name: 'noop', value: 1 });
    setFlag('zoya_debt_paid', true);
    expect(questStatus('side_zoya_debt')).toBe('completed');
    v = startDialogue('barkeep_zoya', 'barkeep_zoya');
    pick(v, 'ещё что-то');
    expect(questStatus('side_zoya_still')).toBe('none');
  });
});
