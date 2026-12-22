/**
 * Процедурные квесты (spec 8.2): шаблоны «зачистить», «найти пропавшего», «доставить груз»,
 * «добыть деталь». Подставляют сгенерированную локацию из getGame().world, NPC-заказчика
 * и награду по опасности. Детерминированы по (seed, day, номер на доске) и миру.
 *
 * Сгенерированные определения регистрируются в реестре — startQuest(def.id) работает сразу,
 * а при принятии определение сохраняется в состоянии игры. POI, которые генератор локальной
 * карты должен разместить, лежат в def.locations[locationId].pois; при startQuest движок
 * добавляет их в LocationDef.pois (без дублей).
 */
import { t, tc, type StringKey } from '../core/i18n';
import { hashSeed, Rng } from '../core/rng';
import { locName } from '../world/names';
import { getGame, hasGame } from '../model/game';
import type { LocationDef, QuestPoi } from '../model/gameState';
import { hasZones, locationZone } from '../world/zoneState';
import { manualQuestDefs, registerQuestDef } from './registry';
import type { ProceduralArgs, ProceduralTemplate, QuestActor, QuestDef, QuestLocation } from './types';

/** Заказчики по умолчанию — жители стартового лагеря (content/npcs/camp_start.json, villagers.json). */
export const DEFAULT_GIVERS: { id: string; name: string }[] = [
  { id: 'mentor_rusty', name: 'Старик Расти' },
  { id: 'villager_bors', name: 'Борс' },
  { id: 'villager_mila', name: 'Мила' },
];

export const TEMPLATES: readonly ProceduralTemplate[] = ['clear', 'missing', 'delivery', 'salvage'];

/** Предметы для «добыть деталь» (content/items). */
export const SALVAGE_ITEMS = ['gears', 'battery', 'wires', 'scrap_metal', 'duct_tape'] as const;
/** Квестовые предметы шаблонов (content/items/quests.json). */
export const CARGO_ITEM = 'cargo_crate';
export const TAGS_ITEM = 'scav_tags';

/** Сколько имён в `quest.proc.people` (ru и en — одинаково, проверяет тест i18n). */
export const PEOPLE_COUNT = 12;
const ACTOR_SPRITES = ['scavenger', 'raider_medic'];

export interface BoardOptions {
  /** Кто выдаёт квесты (NPC хаба). По умолчанию DEFAULT_GIVERS. */
  givers?: { id: string; name: string }[];
  /** Локация хаба — не берётся целью. */
  hubLocationId?: string;
  /** Ограничить шаблоны. */
  templates?: readonly ProceduralTemplate[];
}

/** Локации, пригодные для процедурной цели: не хабы и не сюжетные. */
function candidateLocations(hubLocationId?: string): LocationDef[] {
  if (!hasGame()) return [];
  return Object.values(getGame().world.locations)
    .filter((l) => l.kind !== 'camp' && !l.story && l.id !== hubLocationId)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Награда по опасности 0..10. */
export function rewardFor(danger: number, template: ProceduralTemplate): { money: number; xp: number } {
  const d = Math.max(0, Math.min(10, danger));
  const mult = template === 'clear' ? 1.3 : template === 'delivery' ? 0.9 : 1;
  return { money: Math.round((25 + d * 15) * mult), xp: Math.round((60 + d * 30) * mult) };
}

/**
 * Квесты для доски объявлений. Один и тот же (seed, day) даёт те же квесты (при том же мире).
 * Пустой массив, если в мире нет подходящих локаций.
 */
export function generateBoardQuests(seed: number, day: number, count: number, opts: BoardOptions = {}): QuestDef[] {
  const locs = candidateLocations(opts.hubLocationId);
  if (locs.length === 0 || count <= 0) return [];
  const givers = opts.givers?.length ? opts.givers : DEFAULT_GIVERS;
  const templates = opts.templates?.length ? opts.templates : TEMPLATES;
  const used = new Set<string>();
  const out: QuestDef[] = [];
  for (let i = 0; i < count; i++) {
    const rng = new Rng(hashSeed(seed, day, i, 'board'));
    const template = rng.pick(templates);
    const free = locs.filter((l) => !used.has(l.id));
    const loc = rng.pick(free.length > 0 ? free : locs);
    used.add(loc.id);
    const giver = rng.pick(givers);
    const id = `pq_${hashSeed(seed, day, i).toString(36)}`;
    const def = build(template, id, loc, giver, rng, opts.hubLocationId);
    registerQuestDef(def);
    out.push(def);
  }
  return out;
}

function build(template: ProceduralTemplate, id: string, loc: LocationDef, giver: { id: string; name: string }, rng: Rng, from?: string): QuestDef {
  const reward = rewardFor(loc.danger, template);
  const pay = [
    { type: 'xp' as const, amount: reward.xp },
    { type: 'money' as const, amount: reward.money },
  ];
  const args: ProceduralArgs = { loc: loc.id, locName: loc.name, giver: giver.id, giverName: giver.name, money: reward.money };
  if (from) args.from = from;
  const base = {
    id,
    giver: giver.id,
    giverName: giver.name,
    procedural: { template, danger: loc.danger, reward: reward.money, args },
  };
  const returnStage = (stageId: string, complete = 'done') => ({
    id: stageId,
    description: '',
    objectives: [{ id: 'report', type: 'talk' as const, npc: giver.id, report: true, text: '' }],
    next: [{ complete }],
  });
  const location = (pois: QuestPoi[] = []): Record<string, QuestLocation> => ({
    [loc.id]: { name: loc.name, kind: loc.kind, danger: loc.danger, pois },
  });

  let def: QuestDef;
  switch (template) {
    case 'clear': {
      const count = Math.min(8, 3 + Math.floor(loc.danger / 3) + rng.int(0, 1));
      def = {
        ...base,
        title: '',
        stages: [
          {
            id: 'clear',
            description: '',
            objectives: [{ id: 'kill', type: 'kill', count, location: loc.id, text: '' }],
            next: [{ stage: 'return' }],
          },
          returnStage('return'),
        ],
        onComplete: pay,
        outcomes: { done: { title: '' } },
        locations: location(),
      };
      break;
    }
    case 'missing': {
      args.person = rng.int(0, PEOPLE_COUNT - 1);
      const actor: QuestActor = { id: `${id}_lost`, name: '', sprite: rng.pick(ACTOR_SPRITES), faction: 'settlers' };
      def = {
        ...base,
        title: '',
        stages: [
          {
            id: 'travel',
            description: '',
            objectives: [{ id: 'arrive', type: 'goto', location: loc.id, text: '' }],
            next: [{ stage: 'search' }],
          },
          {
            id: 'search',
            description: '',
            mode: 'anyOf',
            objectives: [
              { id: 'alive', type: 'talk', npc: actor.id, text: '' },
              { id: 'dead', type: 'fetch', item: TAGS_ITEM, count: 1, text: '' },
            ],
            next: [
              { when: { objective: 'alive' }, stage: 'return_alive' },
              { stage: 'return_dead' },
            ],
          },
          returnStage('return_alive', 'alive'),
          returnStage('return_dead', 'dead'),
        ],
        outcomes: {
          alive: { title: '', effects: pay },
          dead: {
            title: '',
            effects: [
              { type: 'xp', amount: Math.round(reward.xp * 0.6) },
              { type: 'money', amount: Math.round(reward.money * 0.5) },
              { type: 'item', item: TAGS_ITEM, count: -1 },
            ],
          },
        },
        actors: [actor],
        locations: location([
          { id: `${id}_lost`, type: 'npc', npcId: actor.id },
          { id: `${id}_remains`, type: 'container', itemId: TAGS_ITEM },
        ]),
      };
      break;
    }
    case 'delivery': {
      args.person = rng.int(0, PEOPLE_COUNT - 1);
      const actor: QuestActor = { id: `${id}_recipient`, name: '', sprite: rng.pick(ACTOR_SPRITES), faction: 'settlers' };
      const days = 3 + Math.floor(loc.danger / 2);
      args.days = days;
      def = {
        ...base,
        title: '',
        timeLimitDays: days,
        onStart: [{ type: 'item', item: CARGO_ITEM, count: 1 }],
        stages: [
          {
            id: 'deliver',
            description: '',
            objectives: [{ id: 'deliver', type: 'fetch', item: CARGO_ITEM, count: 1, deliverTo: actor.id, text: '' }],
            next: [{ complete: 'done' }],
          },
        ],
        onComplete: pay,
        outcomes: { done: { title: '' } },
        onFail: [{ type: 'item', item: CARGO_ITEM, count: -1 }],
        actors: [actor],
        locations: location([{ id: `${id}_recipient`, type: 'npc', npcId: actor.id }]),
      };
      break;
    }
    case 'salvage': {
      const item = rng.pick(SALVAGE_ITEMS);
      const count = rng.int(2, 4);
      args.count = count;
      def = {
        ...base,
        title: '',
        stages: [
          {
            id: 'salvage',
            description: '',
            objectives: [{ id: 'parts', type: 'fetch', item, count, deliverTo: giver.id, text: '' }],
            next: [{ complete: 'done' }],
          },
        ],
        onComplete: pay,
        outcomes: { done: { title: '' } },
        locations: location([{ id: `${id}_cache`, type: 'container', itemId: item }]),
      };
      break;
    }
  }
  return renderProceduralTexts(def);
}

/** Имя из списка людей процедурных квестов на текущем языке (строка `quest.proc.people`, через «|»). */
function personName(i: number | undefined): string {
  const list = t('quest.proc.people').split('|');
  return list[(i ?? 0) % list.length] ?? '';
}

/**
 * Доставка в другой регион карты — без срока: дорога туда долгая, а регион может быть ещё закрыт.
 * Место выдачи — `args.from`; в квестах из старых сохранений его нет, обе доски тогда стояли в регионе `start`.
 */
function relaxDeadline(def: QuestDef): void {
  const a = def.procedural?.args;
  if (!a || def.timeLimitDays === undefined || def.procedural?.template !== 'delivery' || !hasGame()) return;
  const w = getGame().world;
  const to = w.locations[a.loc];
  const from = w.locations[a.from ?? 'start'];
  if (!hasZones(w) || !to || !from || locationZone(w, to)?.id === locationZone(w, from)?.id) return;
  delete def.timeLimitDays;
  delete a.days;
}

/**
 * Записать в процедурный квест тексты на текущем языке (по `procedural.args`). Зовётся при создании
 * и при чтении определения (src/quests/i18n.ts), поэтому принятые квесты переводятся при смене языка.
 * Определение без args (старое сохранение) не меняется. Мутирует и возвращает def.
 */
export function renderProceduralTexts(def: QuestDef): QuestDef {
  const a = def.procedural?.args;
  if (!a) return def;
  relaxDeadline(def);
  const giver = tc('npcs', a.giver, 'name', a.giverName);
  const p = { giver, loc: locName({ id: a.loc, name: a.locName }), name: personName(a.person), money: a.money, n: a.count ?? 0, days: a.days ?? 0 };
  const stage = (id: string) => def.stages.find((s) => s.id === id);
  const setStage = (id: string, descKey: StringKey, objectives: Record<string, StringKey> = {}): void => {
    const st = stage(id);
    if (!st) return;
    st.description = t(descKey, p);
    for (const o of st.objectives) {
      const key = objectives[o.id] ?? (o.id === 'report' ? 'quest.proc.report' : undefined);
      if (key) o.text = t(key, p);
    }
  };
  const outcome = (id: string, key: StringKey): void => {
    const o = def.outcomes?.[id];
    if (o) o.title = t(key, p);
  };
  def.giverName = giver;
  for (const actor of def.actors ?? []) actor.name = p.name;
  switch (def.procedural?.template) {
    case 'clear':
      def.title = t('quest.proc.clear.title', p);
      def.summary = t('quest.proc.clear.summary', p);
      setStage('clear', 'quest.proc.clear.stage', { kill: 'quest.proc.clear.kill' });
      setStage('return', 'quest.proc.clear.return');
      outcome('done', 'quest.proc.rewarded');
      break;
    case 'missing':
      def.title = t('quest.proc.missing.title', p);
      def.summary = t('quest.proc.missing.summary', p);
      setStage('travel', 'quest.proc.missing.travel', { arrive: 'quest.proc.missing.arrive' });
      setStage('search', 'quest.proc.missing.search', { alive: 'quest.proc.missing.alive', dead: 'quest.proc.missing.dead' });
      setStage('return_alive', 'quest.proc.missing.returnAlive');
      setStage('return_dead', 'quest.proc.missing.returnDead');
      outcome('alive', 'quest.proc.missing.outAlive');
      outcome('dead', 'quest.proc.missing.outDead');
      break;
    case 'delivery':
      def.title = t('quest.proc.delivery.title', p);
      def.summary = t(def.timeLimitDays === undefined ? 'quest.proc.delivery.summaryFar' : 'quest.proc.delivery.summary', p);
      setStage('deliver', 'quest.proc.delivery.stage', { deliver: 'quest.proc.delivery.give' });
      outcome('done', 'quest.proc.rewarded');
      break;
    case 'salvage':
      def.title = t('quest.proc.salvage.title', p);
      def.summary = t('quest.proc.salvage.summary', p);
      setStage('salvage', 'quest.proc.salvage.stage', { parts: 'quest.proc.salvage.bring' });
      outcome('done', 'quest.proc.rewarded');
      break;
  }
  return def;
}

export interface LocationRequest {
  questId: string;
  locationId: string;
  /** Локация уже есть в мире. */
  exists: boolean;
  location: QuestLocation;
}

/**
 * Квестовые локации и POI, которые мир должен создать или разместить: по умолчанию для всех
 * ручных квестов, иначе — для переданных определений.
 */
export function questLocationRequests(defs: QuestDef[] = manualQuestDefs()): LocationRequest[] {
  const world = hasGame() ? getGame().world.locations : {};
  const out: LocationRequest[] = [];
  for (const def of defs) {
    for (const [locationId, location] of Object.entries(def.locations ?? {})) {
      out.push({ questId: def.id, locationId, exists: locationId in world, location });
    }
  }
  return out;
}

/** Добавить POI квеста в LocationDef мира (без дублей по id). Зовёт движок при startQuest. */
export function attachQuestPois(def: QuestDef): void {
  if (!hasGame()) return;
  const world = getGame().world.locations;
  for (const [locationId, l] of Object.entries(def.locations ?? {})) {
    const target = world[locationId];
    if (!target || !l.pois?.length) continue;
    const pois = (target.pois ??= []);
    for (const p of l.pois) if (!pois.some((x) => x.id === p.id)) pois.push({ ...p });
  }
}
