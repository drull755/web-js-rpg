/**
 * Квестовые POI локаций (M6, spec 4.3 «квестовые крючки»): API для квестов и сюжета и размещение
 * на карте при входе. Чистый TS, без Phaser.
 *
 *   addLocationPoi(locationId, poi) — добавить POI в LocationDef.pois (повторный id заменяет старый,
 *   если тот ещё не размещён). Координаты не задавайте: их выберет placePois при ближайшем входе
 *   и запишет обратно в POI (дальше POI стоит там же при каждом входе).
 *
 * Типы POI:
 *   npc       — NPC `npcId` (NpcDef из content/npcs или актёр квеста) встаёт в клетку POI (src/npcs/placement.ts);
 *               во временных встречах — у входа, чтобы его было легко найти;
 *   container — ящик (Prop.Crate) с предметом `itemId` ×1, id контейнера `poi:<id>`, сохраняется как обычный;
 *   object    — объект для проверки навыка: маркер, долгий тап → проверка → quests.notify skillCheck
 *               с target = id POI. Навык и порог — из цели квеста `{type:'skill', target: <id POI>}`
 *               (min, по умолчанию 40). Успех ставит флаг `poiDone:<locationId>:<id>` — маркер гаснет.
 */
import { t } from '../core/i18n';
import { hashSeed, Rng } from '../core/rng';
import { getGame, hasGame } from '../model/game';
import type { LocationDef, QuestPoi } from '../model/gameState';
import { makeUid } from '../model/inventory';
import type { ContainerState, SkillId } from '../model/types';
import { getQuestDef, manualQuestDefs } from '../quests/registry';
import { activeQuests, currentStage } from '../quests/engine';
import { placePois } from '../worldgen/common';
import { Prop, idx, inBounds, type MapData, type Point } from '../worldgen/types';
import { isEncounterId } from './travel';
import { PEACEFUL_LOCATIONS } from './story';
import { storyLocationSpec } from './zones';
import { evalFlagExpr } from '../worldgen/spawn';

export const POI_CONTAINER_PREFIX = 'poi:';
export const POI_CONTAINER_NAME_KEY = 'poi.container.name' as const;
export const POI_CONTAINER_TABLE = 'crate';
/** Порог проверки навыка, если цель квеста его не задала. */
export const DEFAULT_SKILL_MIN = 40;

export const poiDoneFlag = (locationId: string, poiId: string): string => `poiDone:${locationId}:${poiId}`;

/**
 * Добавить квестовый POI в локацию. false — нет такой локации или POI с этим id уже размещён
 * (тогда он остаётся как есть). Без игры — ошибка.
 */
export function addLocationPoi(locationId: string, poi: QuestPoi): boolean {
  const def = getGame().world.locations[locationId];
  if (!def) return false;
  const list = (def.pois ??= []);
  const i = list.findIndex((p) => p.id === poi.id);
  if (i >= 0) {
    if (list[i]!.x !== undefined) return false;
    list[i] = { ...poi };
  } else list.push({ ...poi });
  return true;
}

/** Убрать POI из локации (квест завершён). Уже стоящий NPC остаётся в GameState.npcs. */
export function removeLocationPoi(locationId: string, poiId: string): boolean {
  const def = getGame().world.locations[locationId];
  const list = def?.pois;
  if (!list) return false;
  const i = list.findIndex((p) => p.id === poiId);
  if (i < 0) return false;
  list.splice(i, 1);
  return true;
}

/** Клетка POI известна и лежит на карте. */
export const isPlaced = (p: QuestPoi, map: Pick<MapData, 'width' | 'height'>): p is QuestPoi & Point =>
  p.x !== undefined && p.y !== undefined && inBounds(map, p.x, p.y);

/**
 * Разместить POI локации без координат (placePois: достижимые свободные клетки вдали от входа)
 * и записать координаты в POI. Детерминировано от сида карты и id POI. `blocked` — клетки,
 * которые уже заняты (контейнеры и т.п.). Возвращает размещённые сейчас POI.
 */
export function placeLocationPois(def: LocationDef, map: MapData, blocked?: (x: number, y: number) => boolean): QuestPoi[] {
  // Объекты сюжетной локации главы (zones.json → pois): есть при любом входе, и в старых мирах тоже.
  for (const p of storyLocationSpec(def.id)?.pois ?? []) {
    const list = (def.pois ??= []);
    if (!list.some((x) => x.id === p.id)) list.push({ ...p });
  }
  const pois = def.pois ?? [];
  // Во встрече NPC стоит у входа (размещение NPC само подберёт клетку), остальное — как везде.
  const todo = pois.filter((p) => !isPlaced(p, map) && !(p.type === 'npc' && isEncounterId(def.id)));
  if (todo.length === 0) return [];
  // Уже размещённые POI и занятые клетки — временно как камни, чтобы placePois их обошёл.
  const view: MapData = { ...map, props: map.props.slice() };
  for (const p of pois) if (isPlaced(p, map)) view.props[idx(map, p.x, p.y)] = Prop.Rock;
  if (blocked)
    for (let y = 0; y < map.height; y++)
      for (let x = 0; x < map.width; x++) if (blocked(x, y) && view.props[idx(map, x, y)] === Prop.None) view.props[idx(map, x, y)] = Prop.Rock;
  const rng = new Rng(hashSeed(map.seed, 'pois', todo.map((p) => p.id).join(',')));
  const got = placePois(view, todo.map((p) => ({ id: p.id })), rng);
  for (const g of got) {
    const p = todo.find((q) => q.id === g.id)!;
    p.x = g.x;
    p.y = g.y;
  }
  return todo;
}

/**
 * Контейнеры-POI: ставит Prop.Crate в клетки POI (карта меняется — вызывать до отрисовки) и
 * возвращает ContainerState с предметом. Сохранённое содержимое накладывает applyContainerDiff.
 */
export function poiContainers(def: LocationDef, map: MapData): ContainerState[] {
  const out: ContainerState[] = [];
  for (const p of def.pois ?? []) {
    if (p.type !== 'container' || !isPlaced(p, map)) continue;
    map.props[idx(map, p.x, p.y)] = Prop.Crate;
    out.push({
      id: `${POI_CONTAINER_PREFIX}${p.id}`,
      x: p.x,
      y: p.y,
      name: t(POI_CONTAINER_NAME_KEY),
      lootTable: POI_CONTAINER_TABLE,
      items: p.itemId ? [{ uid: makeUid(), defId: p.itemId, count: 1 }] : [],
    });
  }
  return out;
}

/** Объекты для проверки навыка, ещё не пройденные. */
export function pendingObjects(def: LocationDef, map: MapData): (QuestPoi & Point)[] {
  const flags = hasGame() ? getGame().flags : {};
  return (def.pois ?? []).filter(
    (p): p is QuestPoi & Point => p.type === 'object' && isPlaced(p, map) && !flags[poiDoneFlag(def.id, p.id)],
  );
}

export interface PoiCheck {
  skill: SkillId;
  min: number;
  questId: string;
}

/**
 * Какие проверки навыка есть у объекта: цели `skill` с target = id POI — сначала в текущих стадиях
 * активных квестов (у одного объекта их может быть несколько: «Медицина 50 или Выживание 45»), затем,
 * если таких нет, во всех стадиях известных квестов. Пусто — объект ни к чему не привязан.
 */
export function poiSkills(poiId: string): PoiCheck[] {
  const out: PoiCheck[] = [];
  const add = (o: { skill: SkillId; min?: number; alt?: { skill: SkillId; min: number }[] }, questId: string): void => {
    for (const a of o.alt ?? []) add(a, questId);
    if (!out.some((c) => c.skill === o.skill)) out.push({ skill: o.skill, min: o.min ?? DEFAULT_SKILL_MIN, questId });
  };
  try {
    for (const q of activeQuests())
      for (const o of currentStage(q)?.objectives ?? []) if (o.type === 'skill' && o.target === poiId) add(o, q.id);
    if (out.length) return out;
    const defs = [...(hasGame() ? getGame().quests.map((q) => getQuestDef(q.id)) : []), ...manualQuestDefs()];
    for (const d of defs) {
      for (const st of d?.stages ?? []) for (const o of st.objectives) if (o.type === 'skill' && o.target === poiId) add(o, d!.id);
      if (out.length) return out;
    }
  } catch (e) {
    console.warn('poiSkills', poiId, e);
  }
  return out;
}

/** Первая проверка объекта (для подсказки), undefined — объект ни к чему не привязан. */
export function poiSkill(poiId: string): PoiCheck | undefined {
  return poiSkills(poiId)[0];
}

/**
 * Проверка, которую делает игрок у объекта: из нескольких — та, что проходит с наибольшим запасом,
 * а если не проходит ни одна — ближайшая к порогу (её и покажем в логе).
 */
export function pickPoiCheck(poiId: string, valueOf: (skill: SkillId) => number): (PoiCheck & { value: number; ok: boolean }) | undefined {
  const all = poiSkills(poiId).map((c) => {
    const value = valueOf(c.skill);
    return { ...c, value, ok: skillCheckPasses(value, c.min) };
  });
  all.sort((a, b) => b.value - b.min - (a.value - a.min));
  return all[0];
}

/** Проверка навыка: как в диалогах — порог, без броска. */
export const skillCheckPasses = (value: number, min: number): boolean => value >= min;

/** Есть ли в локации враги по обычным правилам: у ручных карт — по файлу, у встречи с торговцем — нет. */
export function locationSpawnsEnemies(def: LocationDef | undefined, handmadeSpawns?: boolean): boolean {
  if (!def) return true;
  const hostile = storyLocationSpec(def.id)?.hostileWhen;
  if (hostile && hasGame() && evalFlagExpr(hostile, getGame().flags)) return true;
  if (def.handmadeMap) return !!handmadeSpawns;
  if (PEACEFUL_LOCATIONS.has(def.id)) return false;
  if (isEncounterId(def.id) && (def.pois ?? []).some((p) => p.type === 'npc' && p.npcId === 'road_trader')) return false;
  return true;
}
