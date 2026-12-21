/** Валидация контента квестов: все ссылки (стадии, исходы, предметы, враги, навыки, фракции, NPC) существуют. */
import { describe, expect, it } from 'vitest';
import { newCharacter } from '../src/model/character';
import { clearGame, createGameState, setGame } from '../src/model/game';
import { findItemDef } from '../src/model/content';
import { emptyInventory } from '../src/model/inventory';
import { SKILLS } from '../src/model/types';
import { generateBoardQuests, manualQuestDefs } from '../src/quests';
import { FACTIONS, type Condition, type Effect, type QuestDef } from '../src/quests/types';
import { allEnemyDefs } from '../src/rules/combat/enemies';

const enemyIds = new Set(allEnemyDefs().map((e) => e.id));
const npcFiles = import.meta.glob('../content/npcs/*.json', { eager: true, import: 'default' });
const npcIds = new Set<string>();
for (const data of Object.values(npcFiles) as ({ id: string }[] | { id: string })[]) {
  for (const n of Array.isArray(data) ? data : [data]) npcIds.add(n.id);
}

function validate(def: QuestDef, opts: { questIds: Set<string>; checkNpcs: boolean }): string[] {
  const errors: string[] = [];
  const at = (s: string) => errors.push(`${def.id}: ${s}`);
  const stageIds = new Set(def.stages.map((s) => s.id));
  if (stageIds.size !== def.stages.length) at('повтор id стадии');
  if (def.stages.length === 0) at('нет стадий');
  const actorIds = new Set((def.actors ?? []).map((a) => a.id));
  const npc = (id: string, where: string) => {
    if (opts.checkNpcs && !npcIds.has(id) && !actorIds.has(id)) at(`${where}: неизвестный NPC «${id}»`);
  };
  const item = (id: string, where: string) => {
    if (!findItemDef(id)) at(`${where}: неизвестный предмет «${id}»`);
  };
  const faction = (id: string, where: string) => {
    if (!(FACTIONS as readonly string[]).includes(id)) at(`${where}: неизвестная фракция «${id}»`);
  };
  const effects = (list: Effect[] | undefined, where: string) => {
    for (const e of list ?? []) {
      if (e.type === 'item') item(e.item, where);
      if (e.type === 'rep') faction(e.faction, where);
      if ((e.type === 'startQuest' || e.type === 'failQuest') && !opts.questIds.has(e.quest)) at(`${where}: неизвестный квест «${e.quest}»`);
    }
  };
  const cond = (c: Condition, where: string, objIds: Set<string>) => {
    if ('all' in c) c.all.forEach((x) => cond(x, where, objIds));
    else if ('any' in c) c.any.forEach((x) => cond(x, where, objIds));
    else if ('not' in c) cond(c.not, where, objIds);
    else if ('objective' in c && !objIds.has(c.objective)) at(`${where}: условие на неизвестную цель «${c.objective}»`);
    else if ('item' in c) item(c.item, where);
    else if ('rep' in c) faction(c.rep, where);
    else if ('quest' in c && !opts.questIds.has(c.quest)) at(`${where}: неизвестный квест «${c.quest}»`);
  };
  if (def.giver) npc(def.giver, 'giver');
  effects(def.onStart, 'onStart');
  effects(def.onComplete, 'onComplete');
  effects(def.onFail, 'onFail');
  for (const [k, o] of Object.entries(def.outcomes ?? {})) effects(o.effects, `outcome ${k}`);
  const reachable = new Set<string>([def.stages[0]?.id ?? '']);
  for (const s of def.stages) {
    const where = `стадия ${s.id}`;
    const objIds = new Set(s.objectives.map((o) => o.id));
    if (objIds.size !== s.objectives.length) at(`${where}: повтор id цели`);
    if (s.objectives.length === 0) at(`${where}: нет целей`);
    if (!s.description) at(`${where}: нет описания`);
    effects(s.onEnter, where);
    for (const o of s.objectives) {
      const w = `${where}/${o.id}`;
      if (!o.text) at(`${w}: нет текста`);
      if (o.type === 'fetch') {
        item(o.item, w);
        if (o.deliverTo) npc(o.deliverTo, w);
      }
      if (o.type === 'kill') {
        if (o.enemyType && !enemyIds.has(o.enemyType)) at(`${w}: неизвестный враг «${o.enemyType}»`);
        if (o.npc) npc(o.npc, w);
        if (!o.npc && !o.enemyType && !o.location) at(`${w}: kill без цели`);
      }
      if (o.type === 'talk') npc(o.npc, w);
      if (o.type === 'skill') {
        if (!SKILLS.includes(o.skill)) at(`${w}: неизвестный навык «${o.skill}»`);
        const poi = Object.values(def.locations ?? {}).some((l) => l.pois?.some((p) => p.id === o.target));
        if (!poi) at(`${w}: объект «${o.target}» не объявлен в POI`);
      }
      if ((o.type === 'goto' || (o.type === 'kill' && o.location)) && !def.locations?.[o.location as string])
        at(`${w}: локация «${o.location}» не объявлена в locations`);
    }
    for (const n of s.next ?? []) {
      if (n.when) cond(n.when, where, objIds);
      if (n.stage) {
        if (!stageIds.has(n.stage)) at(`${where}: переход в неизвестную стадию «${n.stage}»`);
        reachable.add(n.stage);
      }
      if (n.complete && !def.outcomes?.[n.complete]) at(`${where}: неизвестный исход «${n.complete}»`);
      if (!n.stage && n.complete === undefined && !n.fail) at(`${where}: пустой переход`);
    }
    if (s.mode === 'anyOf' && (s.next ?? []).length > 0 && s.next?.at(-1)?.when) at(`${where}: у anyOf нет перехода по умолчанию`);
  }
  for (const s of def.stages) if (!reachable.has(s.id)) at(`стадия ${s.id} недостижима`);
  for (const [locId, l] of Object.entries(def.locations ?? {})) {
    for (const p of l.pois ?? []) {
      if (p.itemId) item(p.itemId, `poi ${locId}/${p.id}`);
      if (p.npcId) npc(p.npcId, `poi ${locId}/${p.id}`);
    }
  }
  for (const id of def.failOn?.npcDead ?? []) npc(id, 'failOn');
  return errors;
}

describe('контент квестов', () => {
  const manual = manualQuestDefs();
  const questIds = new Set(manual.map((d) => d.id));

  it('ручные квесты на месте', () => {
    expect([...questIds]).toEqual(expect.arrayContaining(['q_missing_scav', 'q_rat_nest', 'q_water_pump']));
  });

  it('у насоса три способа решения и три исхода', () => {
    const pump = manual.find((d) => d.id === 'q_water_pump');
    const choose = pump?.stages.find((s) => s.mode === 'anyOf');
    expect(choose?.objectives.map((o) => o.type).sort()).toEqual(['fetch', 'flag', 'skill']);
    expect(Object.keys(pump?.outcomes ?? {}).sort()).toEqual(['garage', 'repaired', 'rust_deal']);
  });

  it.each(manualQuestDefs().map((d) => [d.id, d] as const))('%s: ссылки валидны', (_id, def) => {
    expect(validate(def, { questIds, checkNpcs: npcIds.size > 0 })).toEqual([]);
  });

  it('процедурные квесты валидны (все шаблоны, разные сиды)', () => {
    clearGame();
    const g = createGameState({ character: newCharacter('Т'), inventory: emptyInventory() }, 1);
    for (let i = 0; i < 6; i++) {
      g.world.locations[`l${i}`] = {
        id: `l${i}`, name: `Л${i}`, wx: i, wy: 0, kind: i % 2 ? 'bunker' : 'ruins', width: 64, height: 64, danger: i * 2, seed: i, discovered: false, visited: false,
      };
    }
    setGame(g);
    const errors: string[] = [];
    for (let seed = 0; seed < 20; seed++) {
      for (const d of generateBoardQuests(seed, seed % 5, 4)) errors.push(...validate(d, { questIds, checkNpcs: npcIds.size > 0 }));
    }
    expect(errors).toEqual([]);
  });
});
