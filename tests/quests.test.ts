import { beforeEach, describe, expect, it } from 'vitest';
import { newCharacter } from '../src/model/character';
import { advanceTime, clearGame, createGameState, getFlag, getGame, getRep, setCurrentLocation, setFlag, setGame } from '../src/model/game';
import type { LocationDef } from '../src/model/gameState';
import { addItem, countItem, emptyInventory } from '../src/model/inventory';
import {
  activeQuests,
  addQuestNote,
  completeObjective,
  completeQuest,
  failQuest,
  generateBoardQuests,
  getQuestDef,
  getQuestState,
  getTrackedQuest,
  notify,
  pendingDeliveries,
  questEvents,
  questStatus,
  questTarget,
  registerQuestDef,
  setQuestStage,
  startQuest,
  trackQuest,
} from '../src/quests';
import { resetRuntimeDefs } from '../src/quests/registry';
import type { QuestDef } from '../src/quests/types';
import { recentLog } from '../src/ui/events';

function loc(id: string, danger: number, extra: Partial<LocationDef> = {}): LocationDef {
  return { id, name: `Место ${id}`, wx: 0, wy: 0, kind: 'ruins', width: 64, height: 64, danger, seed: 1, discovered: false, visited: false, ...extra };
}

function fresh(): void {
  clearGame();
  resetRuntimeDefs();
  const c = newCharacter('Тест');
  const g = createGameState({ character: c, inventory: emptyInventory() }, 42);
  g.world.locations['start'] = loc('start', 1, { kind: 'camp', discovered: true, name: 'Колодец' });
  g.world.locations['old_garage'] = loc('old_garage', 2, { discovered: true });
  g.world.locations['collapsed_mall'] = loc('collapsed_mall', 3);
  g.world.locations['rat_cellar'] = loc('rat_cellar', 2, { kind: 'cave' });
  g.world.locations['bunker'] = loc('bunker', 6, { kind: 'bunker' });
  setGame(g);
}

const inv = () => getGame().player.inventory;

beforeEach(fresh);

describe('базовый API', () => {
  it('startQuest / questStatus / повторный старт', () => {
    expect(questStatus('q_rat_nest')).toBe('none');
    expect(startQuest('q_rat_nest')).toBe(true);
    expect(questStatus('q_rat_nest')).toBe('active');
    expect(startQuest('q_rat_nest')).toBe(false);
    expect(startQuest('nope')).toBe(false);
    expect(activeQuests().map((q) => q.id)).toEqual(['q_rat_nest']);
    expect(getQuestState('q_rat_nest')?.startedDay).toBe(1);
    expect(recentLog(5).some((s) => s.includes('Новый квест: Крысиное логово'))).toBe(true);
  });

  it('события questEvents и лог «Квест обновлён»', () => {
    const seen: string[] = [];
    const offs = (['started', 'updated', 'completed', 'failed'] as const).map((k) => questEvents.on(k, (q) => seen.push(`${k}:${q.id}`)));
    startQuest('q_rat_nest');
    completeObjective('q_rat_nest', 'rats');
    expect(recentLog(10).some((s) => s === 'Квест обновлён: Крысиное логово')).toBe(true);
    completeObjective('q_rat_nest', 'report');
    offs.forEach((o) => o());
    expect(seen).toContain('started:q_rat_nest');
    expect(seen).toContain('updated:q_rat_nest');
    expect(seen.at(-1)).toBe('completed:q_rat_nest');
  });

  it('setQuestStage стартует не начатый квест и переводит стадию', () => {
    expect(setQuestStage('q_rat_nest', 'return')).toBe(true);
    expect(getQuestState('q_rat_nest')?.stage).toBe('return');
    expect(setQuestStage('q_rat_nest', 'no_stage')).toBe(false);
  });

  it('completeQuest не начатого засчитывает сразу и пишет флаг исхода', () => {
    expect(completeQuest('q_missing_scav', 'dead')).toBe(true);
    expect(questStatus('q_missing_scav')).toBe('completed');
    expect(getQuestState('q_missing_scav')?.outcome).toBe('dead');
    expect(getFlag('q_missing_scav_outcome')).toBe('dead');
    expect(completeQuest('q_missing_scav')).toBe(false);
  });

  it('failQuest: статус, onFail и флаг', () => {
    startQuest('q_rat_nest');
    expect(failQuest('q_rat_nest')).toBe(true);
    expect(questStatus('q_rat_nest')).toBe('failed');
    expect(getRep('settlers')).toBe(-5);
    expect(getFlag('q_rat_nest_outcome')).toBe('failed');
    expect(failQuest('q_rat_nest')).toBe(false);
  });

  it('addQuestNote без дублей', () => {
    startQuest('q_rat_nest');
    expect(addQuestNote('q_rat_nest', 'Следы когтей')).toBe(true);
    expect(addQuestNote('q_rat_nest', 'Следы когтей')).toBe(false);
    expect(getQuestState('q_rat_nest')?.notes).toEqual(['Следы когтей']);
  });
});

describe('Насос для Колодца — три способа', () => {
  it('гараж: найти запчасти → отдать Борсу → исход garage', () => {
    startQuest('q_water_pump');
    const q = getQuestState('q_water_pump');
    expect(q?.stage).toBe('choose');
    expect(q?.notes.length).toBe(3);
    addItem(inv(), 'pump_parts');
    notify({ type: 'pickup', itemId: 'pump_parts', count: 1 });
    expect(q?.stage).toBe('install');
    // в диалоге с Борсом появляется вариант «Отдать: Запчасти насоса», у других — нет
    expect(pendingDeliveries('villager_bors')).toEqual([{ questId: 'q_water_pump', item: 'pump_parts', count: 1 }]);
    expect(pendingDeliveries('mentor_rusty')).toEqual([]);
    notify({ type: 'talk', npcId: 'mentor_rusty' }); // не тот NPC
    expect(q?.status).toBe('active');
    notify({ type: 'talk', npcId: 'villager_bors' });
    expect(q?.status).toBe('completed');
    expect(q?.outcome).toBe('garage');
    expect(countItem(inv(), 'pump_parts')).toBe(0);
    expect(pendingDeliveries('villager_bors')).toEqual([]);
    expect(getRep('settlers')).toBe(15);
    expect(getRep('rust')).toBe(0);
    expect(getFlag('well_water_restored')).toBe(true);
    expect(getGame().player.character.xp).toBe(300);
    expect(inv().money).toBe(80);
  });

  it('Ржавые: флаг сделки → install_rust → исход rust_deal', () => {
    startQuest('q_water_pump');
    setFlag('pump_rust_deal', true); // ink ставит флаг сам — движок ловит flagChanged
    const q = getQuestState('q_water_pump');
    expect(q?.stage).toBe('install_rust');
    addItem(inv(), 'pump_parts');
    notify({ type: 'pickup', itemId: 'pump_parts', count: 1 });
    notify({ type: 'talk', npcId: 'villager_bors' });
    expect(q?.outcome).toBe('rust_deal');
    expect(getRep('rust')).toBe(15);
    expect(getRep('settlers')).toBe(5);
    expect(getFlag('well_pays_rust')).toBe(true);
  });

  it('Ремонт: проверка навыка на объекте → сразу исход repaired', () => {
    startQuest('q_water_pump');
    notify({ type: 'skillCheck', skill: 'repair', target: 'old_pump_machine', ok: false });
    expect(questStatus('q_water_pump')).toBe('active');
    notify({ type: 'skillCheck', skill: 'repair', target: 'other', ok: true });
    expect(questStatus('q_water_pump')).toBe('active');
    notify({ type: 'skillCheck', skill: 'repair', target: 'old_pump_machine', ok: true });
    expect(questStatus('q_water_pump')).toBe('completed');
    expect(getQuestState('q_water_pump')?.outcome).toBe('repaired');
    expect(getRep('rust')).toBe(-10);
    expect(getRep('settlers')).toBe(20);
  });

  it('запчасти уже в инвентаре при старте — стадия выбора проходится сразу', () => {
    addItem(inv(), 'pump_parts');
    startQuest('q_water_pump');
    expect(getQuestState('q_water_pump')?.stage).toBe('install');
  });

  it('провал по флагу', () => {
    startQuest('q_water_pump');
    setFlag('well_poisoned', true);
    expect(questStatus('q_water_pump')).toBe('failed');
  });

  it('POI добавляются в LocationDef существующих локаций без дублей', () => {
    startQuest('q_water_pump');
    const pois = getGame().world.locations['old_garage']?.pois ?? [];
    expect(pois.map((p) => p.id)).toEqual(['garage_pump_parts']);
    expect(getGame().world.locations['start']?.pois?.map((p) => p.id)).toEqual(['old_pump_machine']);
  });
});

describe('Пропавший мусорщик — anyOf и два исхода', () => {
  it('жив: goto → talk → вернуться к Миле', () => {
    startQuest('q_missing_scav');
    const q = getQuestState('q_missing_scav');
    notify({ type: 'enterLocation', locationId: 'rat_cellar' });
    expect(q?.stage).toBe('search');
    notify({ type: 'enterLocation', locationId: 'collapsed_mall' });
    expect(q?.stage).toBe('find');
    notify({ type: 'talk', npcId: 'scav_filin' });
    expect(q?.stage).toBe('return_alive');
    expect(q?.notes.some((n) => n.includes('Со светом'))).toBe(true);
    notify({ type: 'talk', npcId: 'villager_mila' });
    expect(q?.outcome).toBe('alive');
    expect(getFlag('filin_alive')).toBe(true);
    expect(getFlag('clue_mall_lights')).toBe(true);
  });

  it('мёртв: найти медальон → отдать Миле', () => {
    startQuest('q_missing_scav');
    setCurrentLocation('collapsed_mall'); // вход через смену локации — goto сверяется при входе в стадию тоже
    notify({ type: 'enterLocation', locationId: 'collapsed_mall' });
    addItem(inv(), 'filin_locket');
    notify({ type: 'pickup', itemId: 'filin_locket', count: 1 });
    const q = getQuestState('q_missing_scav');
    expect(q?.stage).toBe('return_dead');
    notify({ type: 'talk', npcId: 'villager_mila' });
    expect(q?.outcome).toBe('dead');
    expect(countItem(inv(), 'filin_locket')).toBe(0);
  });

  it('уже в локации при старте — goto выполняется сразу', () => {
    setCurrentLocation('collapsed_mall');
    startQuest('q_missing_scav');
    expect(getQuestState('q_missing_scav')?.stage).toBe('find');
  });

  it('смерть Филина — провал', () => {
    startQuest('q_missing_scav');
    notify({ type: 'kill', enemyDefId: 'scavenger', npcId: 'scav_filin' });
    expect(questStatus('q_missing_scav')).toBe('failed');
  });
});

describe('Крысиное логово — kill N, локация, таймер', () => {
  it('считает только крыс в нужной локации', () => {
    startQuest('q_rat_nest');
    const q = getQuestState('q_rat_nest');
    notify({ type: 'kill', enemyDefId: 'giant_rat' }); // не в подвале
    expect(q?.progress['rats']).toBeUndefined();
    setCurrentLocation('rat_cellar');
    notify({ type: 'kill', enemyDefId: 'mad_dog' });
    for (let i = 0; i < 3; i++) notify({ type: 'kill', enemyDefId: 'giant_rat' });
    expect(q?.progress['rats']).toBe(3);
    expect(q?.stage).toBe('clear');
    notify({ type: 'kill', enemyDefId: 'giant_rat' });
    expect(q?.stage).toBe('return');
    notify({ type: 'talk', npcId: 'villager_bors' });
    expect(q?.status).toBe('completed');
    expect(countItem(inv(), 'stim')).toBe(1);
    expect(inv().money).toBe(40);
    expect(getGame().player.character.xp).toBe(120);
  });

  it('таймер: провал на 5-й день после начала', () => {
    startQuest('q_rat_nest');
    advanceTime(24 * 60 * 4); // день 5
    expect(questStatus('q_rat_nest')).toBe('active');
    advanceTime(24 * 60); // день 6
    expect(questStatus('q_rat_nest')).toBe('failed');
  });
});

describe('эффекты и условия', () => {
  const def: QuestDef = {
    id: 't_effects',
    title: 'Тест',
    onStart: [{ type: 'item', item: 'water', count: 2 }],
    stages: [
      {
        id: 'a',
        description: 'a',
        objectives: [
          { id: 'f', type: 'flag', flag: 'door_open', value: true, text: 'f' },
          { id: 'opt', type: 'talk', npc: 'x', text: 'opt', optional: true },
        ],
        next: [
          { when: { rep: 'order', min: 10 }, stage: 'order' },
          { when: { all: [{ item: 'water', count: 2 }, { not: { flag: 'evil' } }] }, stage: 'b' },
          { fail: true },
        ],
      },
      { id: 'order', description: 'o', objectives: [{ id: 'k', type: 'kill', npc: 'boss', text: 'k' }], next: [{ complete: 'order' }] },
      {
        id: 'b',
        description: 'b',
        onEnter: [{ type: 'note', text: 'улика' }, { type: 'flag', flag: 'clue_b', value: 1 }],
        objectives: [{ id: 'g', type: 'fetch', item: 'water', count: 3, text: 'g' }],
        next: [{ when: { quest: 'q_rat_nest', status: 'none' }, complete: 'b' }],
      },
    ],
    onComplete: [{ type: 'money', amount: 5 }, { type: 'item', item: 'water', count: -3 }],
    outcomes: { b: { title: 'b', effects: [{ type: 'startQuest', quest: 'q_rat_nest' }] }, order: { title: 'o' } },
  };

  it('ветвление по условиям, onEnter, необязательные цели, startQuest-эффект', () => {
    registerQuestDef(def);
    startQuest('t_effects');
    expect(countItem(inv(), 'water')).toBe(2);
    setFlag('door_open', true);
    const q = getQuestState('t_effects');
    expect(q?.stage).toBe('b');
    expect(q?.notes).toEqual(['улика']);
    expect(getFlag('clue_b')).toBe(1);
    expect(q?.progress['g']).toBe(2);
    addItem(inv(), 'water');
    notify({ type: 'pickup', itemId: 'water', count: 1 });
    expect(q?.status).toBe('completed');
    expect(countItem(inv(), 'water')).toBe(0);
    expect(inv().money).toBe(5);
    expect(questStatus('q_rat_nest')).toBe('active');
  });

  it('ветка по репутации и kill конкретного NPC (без провала по failOn)', () => {
    registerQuestDef(def);
    getGame().factions['order'] = 20;
    startQuest('t_effects');
    setFlag('door_open', true);
    expect(getQuestState('t_effects')?.stage).toBe('order');
    notify({ type: 'kill', enemyDefId: 'raider_boss', npcId: 'boss' });
    expect(getQuestState('t_effects')?.outcome).toBe('order');
  });

  it('переход fail', () => {
    registerQuestDef(def);
    startQuest('t_effects');
    setFlag('evil', true);
    setFlag('door_open', true);
    expect(questStatus('t_effects')).toBe('failed');
  });
});

describe('отслеживание и цель на карте', () => {
  it('questTarget: известная локация, trackQuest, снятие при завершении', () => {
    startQuest('q_water_pump');
    const target = questTarget('q_water_pump');
    expect(target).toEqual({ locationId: 'old_garage', poi: 'garage_pump_parts', known: true });
    trackQuest('q_water_pump');
    expect(getTrackedQuest()).toBe('q_water_pump');
    completeQuest('q_water_pump', 'garage');
    expect(getTrackedQuest()).toBeUndefined();
  });

  it('неоткрытая локация — known=false', () => {
    startQuest('q_missing_scav');
    // старт квеста открывает его локации на карте (заказчик говорит, куда идти) — скрываем вручную
    getGame().world.locations['collapsed_mall']!.discovered = false;
    expect(questTarget('q_missing_scav')).toEqual({ locationId: 'collapsed_mall', poi: undefined, known: false });
  });
});

describe('процедурные квесты', () => {
  it('детерминированы по seed и дню', () => {
    const a = generateBoardQuests(7, 3, 4);
    resetRuntimeDefs();
    const b = generateBoardQuests(7, 3, 4);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a).toHaveLength(4);
    const c = generateBoardQuests(7, 4, 4);
    expect(c.map((d) => d.id)).not.toEqual(a.map((d) => d.id));
    expect(new Set(a.map((d) => d.id)).size).toBe(4);
  });

  it('не берёт хаб и сюжетные локации; без локаций — пусто', () => {
    getGame().world.locations['story'] = loc('story', 5, { story: true });
    const defs = generateBoardQuests(1, 1, 12, { hubLocationId: 'bunker' });
    for (const d of defs) {
      const locs = Object.keys(d.locations ?? {});
      expect(locs).not.toContain('bunker');
      expect(locs).not.toContain('story');
      expect(locs).not.toContain('start'); // camp
    }
    getGame().world.locations = {};
    expect(generateBoardQuests(1, 1, 3)).toEqual([]);
  });

  it('награда растёт с опасностью', () => {
    const defs = generateBoardQuests(5, 1, 40, { templates: ['salvage'] });
    const low = defs.find((d) => d.procedural?.danger === 2);
    const high = defs.find((d) => d.procedural?.danger === 6);
    expect(low && high).toBeTruthy();
    expect(high!.procedural!.reward).toBeGreaterThan(low!.procedural!.reward);
  });

  it('все шаблоны проходятся до конца', () => {
    const givers = [{ id: 'g1', name: 'Заказчик' }];
    const play: Record<string, (d: QuestDef) => void> = {
      clear: (d) => {
        const locId = Object.keys(d.locations ?? {})[0] as string;
        setCurrentLocation(locId);
        for (let i = 0; i < 10; i++) notify({ type: 'kill', enemyDefId: 'giant_rat' });
        notify({ type: 'talk', npcId: 'g1' });
      },
      missing: (d) => {
        notify({ type: 'enterLocation', locationId: Object.keys(d.locations ?? {})[0] as string });
        notify({ type: 'talk', npcId: d.actors?.[0]?.id as string });
        notify({ type: 'talk', npcId: 'g1' });
      },
      delivery: (d) => {
        expect(countItem(inv(), 'cargo_crate')).toBe(1);
        notify({ type: 'talk', npcId: d.actors?.[0]?.id as string });
        expect(countItem(inv(), 'cargo_crate')).toBe(0);
      },
      salvage: (d) => {
        const o = d.stages[0]?.objectives[0];
        if (o?.type !== 'fetch') throw new Error('salvage без fetch');
        addItem(inv(), o.item, o.count);
        notify({ type: 'pickup', itemId: o.item, count: o.count });
        notify({ type: 'talk', npcId: 'g1' });
      },
    };
    for (const tpl of ['clear', 'missing', 'delivery', 'salvage'] as const) {
      const [d] = generateBoardQuests(11, 2, 1, { templates: [tpl], givers });
      if (!d) throw new Error(tpl);
      const money = inv().money;
      expect(startQuest(d.id)).toBe(true);
      play[tpl]?.(d);
      expect(questStatus(d.id), tpl).toBe('completed');
      expect(inv().money, tpl).toBeGreaterThan(money);
      fresh();
    }
  });

  it('доставка проваливается по таймеру и забирает груз', () => {
    const [d] = generateBoardQuests(3, 1, 1, { templates: ['delivery'] });
    startQuest(d!.id);
    advanceTime(24 * 60 * (d!.timeLimitDays ?? 0));
    expect(questStatus(d!.id)).toBe('failed');
    expect(countItem(inv(), 'cargo_crate')).toBe(0);
  });

  it('принятый процедурный квест переживает сохранение и загрузку', () => {
    const [d] = generateBoardQuests(9, 1, 1, { templates: ['missing'] });
    startQuest(d!.id);
    const saved = JSON.parse(JSON.stringify(getGame()));
    clearGame();
    resetRuntimeDefs();
    expect(getQuestDef(d!.id)).toBeUndefined();
    setGame(saved);
    expect(getQuestDef(d!.id)?.title).toBe(d!.title);
    notify({ type: 'enterLocation', locationId: Object.keys(d!.locations ?? {})[0] as string });
    expect(getQuestState(d!.id)?.stage).toBe('search');
    expect(getGame().world.locations[Object.keys(d!.locations ?? {})[0] as string]?.pois?.length).toBe(2);
  });
});
