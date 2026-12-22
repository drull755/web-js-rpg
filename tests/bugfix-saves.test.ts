import { beforeEach, describe, expect, it } from 'vitest';
import { newCharacter } from '../src/model/character';
import { advanceTime, clearGame, createGameState, getGame, setCurrentLocation, setGame } from '../src/model/game';
import type { GameState } from '../src/model/gameState';
import { emptyInventory } from '../src/model/inventory';
import { daysLeft, generateBoardQuests, getQuestDef, getQuestState, notify, questStatus, setQuestStage, startQuest } from '../src/quests';
import { QDEF_FLAG, resetRuntimeDefs } from '../src/quests/registry';
import type { QuestDef } from '../src/quests/types';
import { generateWorld } from '../src/world/generate';
import { placeLabels, type LabelBox } from '../src/world/labels';
import { locationZone } from '../src/world/zoneState';

function fresh(seed = 7): GameState {
  clearGame();
  resetRuntimeDefs();
  const g = createGameState({ character: newCharacter('Тест'), inventory: emptyInventory() }, seed);
  g.world = generateWorld(seed);
  g.currentLocation = 'start';
  setGame(g);
  return g;
}
const reload = (): void => {
  const s = JSON.parse(JSON.stringify(getGame())) as GameState;
  clearGame();
  resetRuntimeDefs();
  setGame(s);
};

beforeEach(() => void fresh());

describe('цель «дойти до места»', () => {
  const hill = () => {
    startQuest('side_sanya_runaway');
    setQuestStage('side_sanya_runaway', 'hill');
  };
  const listen = () => notify({ type: 'skillCheck', skill: 'electronics', target: 'hill_mast', ok: true });

  it('засчитывается при входе в локацию', () => {
    hill();
    setCurrentLocation('side_antenna_hill');
    expect(getQuestState('side_sanya_runaway')?.progress['reach']).toBe(1);
    listen();
    expect(getQuestState('side_sanya_runaway')?.stage).toBe('back');
  });

  it.each(['side_antenna_hill', 'start'])('старое сохранение с застрявшей целью чинится при загрузке (игрок в %s)', (where) => {
    hill();
    listen();
    getGame().currentLocation = where; // как раньше: вход в локацию до квестов не доходил
    expect(getQuestState('side_sanya_runaway')?.stage).toBe('hill');
    reload();
    expect(getQuestState('side_sanya_runaway')?.stage).toBe('back');
  });

  it('без посещения и проверки не засчитывается', () => {
    hill();
    reload();
    setCurrentLocation('hub_well');
    expect(getQuestState('side_sanya_runaway')?.progress['reach']).toBeUndefined();
  });
});

describe('срок доставки', () => {
  const deliveries = (): QuestDef[] => {
    const out: QuestDef[] = [];
    for (let day = 1; day <= 60; day++) out.push(...generateBoardQuests(11, day, 4, { hubLocationId: 'hub_well', templates: ['delivery'] }));
    return out;
  };
  const far = (d: QuestDef): boolean => {
    const w = getGame().world;
    return locationZone(w, w.locations[Object.keys(d.locations!)[0]!]!)?.id !== 'zone_ch1';
  };

  it('в своём регионе есть, в другом — нет, и текст это говорит', () => {
    const all = deliveries();
    expect(all.some(far)).toBe(true);
    expect(all.some((d) => !far(d))).toBe(true);
    for (const d of all) {
      expect(d.timeLimitDays === undefined).toBe(far(d));
      expect(d.summary).not.toMatch(/undefined|\{/);
      expect(d.summary!.includes('срок не ограничен')).toBe(far(d));
    }
  });

  it('уже взятая доставка из старого сохранения теряет срок и не проваливается', () => {
    const d = deliveries().find(far)!;
    startQuest(d.id);
    const old = structuredClone(d);
    old.timeLimitDays = 7;
    old.procedural!.args!.days = 7;
    delete old.procedural!.args!.from;
    getGame().flags[QDEF_FLAG + d.id] = JSON.stringify(old);
    reload();
    expect(daysLeft(getQuestState(d.id)!, getQuestDef(d.id))).toBeUndefined();
    advanceTime(30 * 24 * 60);
    expect(questStatus(d.id)).toBe('active');
  });
});

describe('подписи на глобальной карте', () => {
  it('не накладываются, важные остаются', () => {
    const labels: LabelBox[] = [];
    for (let i = 0; i < 40; i++) labels.push({ id: `l${i}`, x: 40 + (i % 8) * 40, y: 40 + Math.floor(i / 8) * 20, w: 90 + (i % 3) * 20, h: 14, priority: i === 17 ? 5 : 0, force: i === 17 });
    const spots = placeLabels(labels, 20, { x: 0, y: 0, w: 500, h: 300 });
    expect(spots.has('l17')).toBe(true);
    for (const [id, p] of spots)
      if (id !== 'l17') for (const o of labels) if (o.id !== id) expect(p.x < o.x + 20 && o.x < p.x + labels.find((l) => l.id === id)!.w && p.y < o.y + 20 && o.y < p.y + 14).toBe(false);
    const boxes = [...spots].map(([id, p]) => ({ ...p, w: labels.find((l) => l.id === id)!.w }));
    for (const a of boxes)
      for (const b of boxes) if (a !== b) expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + 14 && b.y < a.y + 14).toBe(false);
  });
});

describe('глава 3: штурм Плотины до разговора с Верой', () => {
  it('старое сохранение, застрявшее на стадии «vera», чинится при загрузке', () => {
    startQuest('ch3_main_hook');
    setQuestStage('ch3_main_hook', 'vera');
    getGame().flags.ch3_dam_storm = true; // флаг поставлен до того, как задание научилось его читать
    getGame().flags.ch3_crane_down = true;
    expect(getQuestState('ch3_main_hook')?.stage).toBe('vera');
    reload();
    expect(['vera', 'truth']).not.toContain(getQuestState('ch3_main_hook')?.stage);
  });
});

describe('цель «перебить»: враги убиты раньше, чем до них дошло задание', () => {
  const kill = () => notify({ type: 'kill', enemyDefId: 'acid_beetle' });

  it('жуки у источника убиты до задания — засчитываются, когда до них доходит дело', () => {
    getGame().currentLocation = 'side_poison_spring';
    kill();
    kill();
    getGame().currentLocation = 'start';
    startQuest('side_gleb_crops');
    setCurrentLocation('side_poison_spring');
    expect(getQuestState('side_gleb_crops')?.stage).toBe('report_beetles');
  });

  it('один до, один после — всего два, без двойного счёта', () => {
    getGame().currentLocation = 'side_poison_spring';
    kill();
    getGame().currentLocation = 'start';
    startQuest('side_gleb_crops');
    setCurrentLocation('side_poison_spring');
    expect(getQuestState('side_gleb_crops')).toMatchObject({ stage: 'source', progress: { clear: 1 } });
    kill();
    expect(getQuestState('side_gleb_crops')?.stage).toBe('report_beetles');
  });

  it('старое сохранение: оба жука лежат, счётчик пуст — чинится при загрузке', () => {
    startQuest('side_gleb_crops');
    setQuestStage('side_gleb_crops', 'source');
    getGame().locations.side_poison_spring = { containers: {}, killed: ['quest:side_gleb_crops:clear:1', 'quest:side_gleb_crops:clear:0'] };
    getGame().currentLocation = 'side_poison_spring';
    expect(getQuestState('side_gleb_crops')?.stage).toBe('source');
    reload();
    expect(getQuestState('side_gleb_crops')?.stage).toBe('report_beetles');
  });
});
