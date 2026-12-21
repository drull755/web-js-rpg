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
import { hashSeed, Rng } from '../core/rng';
import { getGame, hasGame } from '../model/game';
import type { LocationDef, QuestPoi } from '../model/gameState';
import { manualQuestDefs, registerQuestDef } from './registry';
import type { ProceduralTemplate, QuestActor, QuestDef, QuestLocation } from './types';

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

const PEOPLE = ['Лис', 'Сухарь', 'Вера', 'Тихон', 'Гайка', 'Рыжая', 'Сыч', 'Дед Пахом', 'Кнопка', 'Борзый', 'Ирка', 'Кочерга'];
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
    const def = build(template, id, loc, giver, rng);
    registerQuestDef(def);
    out.push(def);
  }
  return out;
}

function build(template: ProceduralTemplate, id: string, loc: LocationDef, giver: { id: string; name: string }, rng: Rng): QuestDef {
  const reward = rewardFor(loc.danger, template);
  const pay = [
    { type: 'xp' as const, amount: reward.xp },
    { type: 'money' as const, amount: reward.money },
  ];
  const base = {
    id,
    giver: giver.id,
    giverName: giver.name,
    procedural: { template, danger: loc.danger, reward: reward.money },
  };
  const returnStage = (stageId: string, description: string, complete = 'done') => ({
    id: stageId,
    description,
    objectives: [{ id: 'report', type: 'talk' as const, npc: giver.id, text: `Вернуться к заказчику (${giver.name})` }],
    next: [{ complete }],
  });
  const location = (pois: QuestPoi[] = []): Record<string, QuestLocation> => ({
    [loc.id]: { name: loc.name, kind: loc.kind, danger: loc.danger, pois },
  });

  switch (template) {
    case 'clear': {
      const count = Math.min(8, 3 + Math.floor(loc.danger / 3) + rng.int(0, 1));
      return {
        ...base,
        title: `Зачистка: ${loc.name}`,
        summary: `${giver.name} платит ${reward.money} жет. за зачистку места «${loc.name}».`,
        stages: [
          {
            id: 'clear',
            description: `В месте «${loc.name}» завелись твари. Перебить их, чтобы дорога снова стала безопасной.`,
            objectives: [{ id: 'kill', type: 'kill', count, location: loc.id, text: `Убить врагов: ${loc.name}` }],
            next: [{ stage: 'return' }],
          },
          returnStage('return', 'Место зачищено. Пора за наградой.'),
        ],
        onComplete: pay,
        outcomes: { done: { title: 'Награда получена' } },
        locations: location(),
      };
    }
    case 'missing': {
      const name = rng.pick(PEOPLE);
      const actor: QuestActor = { id: `${id}_lost`, name, sprite: rng.pick(ACTOR_SPRITES), faction: 'settlers' };
      return {
        ...base,
        title: `Пропал: ${name}`,
        summary: `${name} ушёл к месту «${loc.name}» и не вернулся. ${giver.name} просит найти.`,
        stages: [
          {
            id: 'travel',
            description: `${name} ушёл в сторону «${loc.name}» и пропал. Добраться туда.`,
            objectives: [{ id: 'arrive', type: 'goto', location: loc.id, text: `Добраться: ${loc.name}` }],
            next: [{ stage: 'search' }],
          },
          {
            id: 'search',
            description: `Где-то здесь должен быть ${name} — или то, что от него осталось.`,
            mode: 'anyOf',
            objectives: [
              { id: 'alive', type: 'talk', npc: actor.id, text: `Найти и поговорить: ${name}` },
              { id: 'dead', type: 'fetch', item: TAGS_ITEM, count: 1, text: `Найти жетон: ${name}` },
            ],
            next: [
              { when: { objective: 'alive' }, stage: 'return_alive' },
              { stage: 'return_dead' },
            ],
          },
          returnStage('return_alive', `${name} жив и идёт домой. Рассказать заказчику.`, 'alive'),
          returnStage('return_dead', `${name} мёртв. Отнести жетон заказчику.`, 'dead'),
        ],
        outcomes: {
          alive: { title: `${name} вернулся живым`, effects: pay },
          dead: {
            title: `${name} погиб`,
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
    }
    case 'delivery': {
      const name = rng.pick(PEOPLE);
      const actor: QuestActor = { id: `${id}_recipient`, name, sprite: rng.pick(ACTOR_SPRITES), faction: 'settlers' };
      const days = 3 + Math.floor(loc.danger / 2);
      return {
        ...base,
        title: `Груз для: ${name}`,
        summary: `Доставить ящик в «${loc.name}» за ${days} дн. Оплата ${reward.money} жет.`,
        timeLimitDays: days,
        onStart: [{ type: 'item', item: CARGO_ITEM, count: 1 }],
        stages: [
          {
            id: 'deliver',
            description: `${giver.name} передал запечатанный ящик. Получатель — ${name}, ждёт в «${loc.name}». Не открывать.`,
            objectives: [
              { id: 'deliver', type: 'fetch', item: CARGO_ITEM, count: 1, deliverTo: actor.id, text: `Отдать ящик: ${name}` },
            ],
            next: [{ complete: 'done' }],
          },
        ],
        onComplete: pay,
        outcomes: { done: { title: 'Награда получена' } },
        onFail: [{ type: 'item', item: CARGO_ITEM, count: -1 }],
        actors: [actor],
        locations: location([{ id: `${id}_recipient`, type: 'npc', npcId: actor.id }]),
      };
    }
    case 'salvage': {
      const item = rng.pick(SALVAGE_ITEMS);
      const count = rng.int(2, 4);
      return {
        ...base,
        title: `Добыть детали: ${loc.name}`,
        summary: `${giver.name} ищет детали (${count} шт.). Говорят, в «${loc.name}» есть.`,
        stages: [
          {
            id: 'salvage',
            description: `${giver.name} просит детали. В «${loc.name}», по слухам, остался тайник.`,
            objectives: [{ id: 'parts', type: 'fetch', item, count, deliverTo: giver.id, text: `Принести заказчику (${giver.name})` }],
            next: [{ complete: 'done' }],
          },
        ],
        onComplete: pay,
        outcomes: { done: { title: 'Награда получена' } },
        locations: location([{ id: `${id}_cache`, type: 'container', itemId: item }]),
      };
    }
  }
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
