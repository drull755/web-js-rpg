/**
 * Зоны глав (docs/story/chapters.md §1.6, §7.3): прямоугольники глобальной карты 96×64, которые
 * открываются флагом завершения предыдущей главы. Данные — content/world/zones.json, английские
 * названия — content/i18n/en/locations.json (`names`: русское → английское).
 * Чистый TS, без Phaser и без состояния игры (состояние открытия — src/world/zoneState.ts).
 */
import raw from '../../content/world/zones.json';
import type { Biome, QuestPoi } from '../model/gameState';
import type { LocationKind } from '../worldgen/types';
import type { LocationPreset } from '../worldgen/presets';

export type { LocationPreset } from '../worldgen/presets';

/** Погода зоны: боевые модификаторы читает бой (src/rules/weather.ts). */
export type ZoneWeather = 'storm' | null;

export interface ZoneRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Житель сюжетной локации: id или id с условием (выражение флагов, см. evalFlagExpr в worldgen/spawn.ts).
 * `knot` — узел ink для разговора именно здесь (гость из другой главы), вместо NpcDef.dialogue.
 * `guest` — ходит туда и обратно: дома его по-прежнему можно застать (сдать задание, поторговать).
 */
export type StoryNpc = string | { id: string; when: string; knot?: string; guest?: boolean };

/** Отряд врагов локации (src/world/storyForces.ts): выходит, пока `when` истинно и `clearedFlag` не стоит. */
export interface StoryForce {
  id: string;
  when?: string;
  /** EnemyDef id, по одному на бойца. */
  enemies: string[];
  /** Где: у входа, в середине, в глубине или у объекта (`poi:<id>`). По умолчанию middle. */
  at?: string;
  /** Флаг, когда убиты (или оглушены) все. */
  clearedFlag?: string;
  /** Обычные враги локации ближе стольких клеток не появляются: бой с боссом без случайных соседей. */
  clearAround?: number;
}

/** Союзный отряд: рядом с отрядом врагов `near` (id из forces) или у входа. `hp` — доля ОЗ. */
export interface StoryAllySquad {
  when: string;
  units: string[];
  near?: string;
  hp?: number;
}

/** Поправка боя всем врагам локации: множитель урона, потеря ОД при попадании. */
export interface StoryForceMod {
  when: string;
  damage?: number;
  apLoss?: number;
}

/** Сюжетная локация главы: ставится в прямоугольник зоны при генерации мира. */
export interface ZoneStoryLocation {
  id: string;
  /** Русское название (данные); английское — в en/locations.json. */
  name: string;
  kind: LocationKind;
  /** Пресет генератора (wet, mountain, pipe, big, small), см. src/worldgen/presets.ts. */
  preset?: LocationPreset;
  /** Фиксированная опасность локальной карты (не по клетке). */
  danger: number;
  /** Ручная карта content/maps/<id>.json вместо генератора (размер — из файла). */
  handmadeMap?: string;
  /** Мирная или ручная локация становится враждебной (враги по zoneTables) при истинном выражении. */
  hostileWhen?: string;
  /** Своя погода вместо погоды зоны (null — тихо: глаз бури, пещера). */
  weather?: ZoneWeather;
  /** Мирная: обычный спавн врагов не появляется. */
  peaceful?: boolean;
  /** Видна сразу при открытии зоны; иначе — по флагу `reveal_<id>`. */
  revealedOnUnlock?: boolean;
  /**
   * Жители: стоят при входе без старта квеста. Форма `{ id, when }` — NPC появляется, когда условие
   * истинно, и переселяется сюда, если раньше стоял в другой локации.
   */
  npcs?: StoryNpc[];
  /** Объекты и тайники локации (узел ink = id): есть всегда, старт квеста не нужен. Без `npc` — для них `npcs`. */
  pois?: QuestPoi[];
  /** Босс в глубине карты; `offFlag` убирает его без боя. Поля — StoryBoss (src/world/storySpawns.ts). */
  boss?: {
    enemy: string;
    offFlag?: string;
    woundFlag?: string;
    woundedHp?: number;
    /** Выражение над флагами: босса нет, пока оно ложно; стало истинным при игроке — босс появляется. */
    when?: string;
    /** Флаг гибели: ставится при убийстве (src/npcs/questLink.ts), дальше босс не возвращается. */
    deadFlag?: string;
    /** Бой сразу с фазы `index` (phases[index]) при истинном выражении. */
    startPhase?: { when: string; index: number };
    /** Больше ОЗ на `pct` % при истинном выражении. */
    hpBonus?: { when: string; pct: number };
    /** Флаг: босс больше никого не призывает (`summon` отключён). */
    noSummonFlag?: string;
  };
  /** Волна врагов у входа по флагу. */
  alarm?: { flag: string; enemies: string[] };
  /** Флаг истинен → враги этих типов уходят с карты без боя (трупов и опыта нет). */
  calm?: { flag: string; enemies: string[] }[];
  /** Отряды, союзники и поправки боя по флагам: docs/story/forces.md. */
  forces?: StoryForce[];
  allies?: StoryAllySquad[];
  forceMods?: StoryForceMod[];
}

export interface ZoneDef {
  id: string;
  chapter: number;
  name: string;
  /** Флаг открытия (`ch{N-1}_done`); нет — зона видна с начала. */
  unlockFlag?: string;
  /** Прямоугольник клеток; нет у зоны-слоя (`within`). */
  rect?: ZoneRect;
  /** Зона-слой внутри другой зоны (гл. 8 — внутри zone_ch1): новые локации, без своих клеток. */
  within?: string;
  /** Биомы клеток: первый — основной, остальные — пятнами. `mountains` — хребты по высоте. */
  biomes: Biome[];
  /** Порог высоты для гор (по умолчанию 0.42): чем ниже, тем больше гор. */
  mountainCut?: number;
  danger: { min: number; max: number };
  /**
   * Через сколько клеток (от ближнего к старту края) опасность растёт на 1. Нет — полосы поровну
   * на всю зону. В zone_ch1 — 3, как в прежнем мире 24×16 (баланс акта 1).
   */
  dangerStep?: number;
  weather: ZoneWeather;
  /** Выражение флагов: пока истинно, погода зоны действует (нет — всегда). Гл. 5: бурю можно остановить. */
  weatherWhen?: string;
  storyLocations: ZoneStoryLocation[];
  /** Сколько процедурных локаций поставить в прямоугольнике. */
  proceduralLocations: number;
}

export const ZONE_MAP_W = 96;
export const ZONE_MAP_H = 64;
export const FIRST_ZONE_ID = 'zone_ch1';

const KINDS: readonly LocationKind[] = ['wasteland', 'ruins', 'bunker', 'cave', 'camp'];
const BIOMES: readonly Biome[] = ['wasteland', 'ruins', 'radiation', 'swamp', 'mountains'];
const PRESETS: readonly string[] = ['wet', 'mountain', 'pipe', 'big', 'small'];

/** Проверка данных зон: список ошибок (пустой — всё хорошо). */
export function validateZones(zones: readonly ZoneDef[], w = ZONE_MAP_W, h = ZONE_MAP_H): string[] {
  const errs: string[] = [];
  const ids = new Set<string>();
  const locIds = new Set<string>();
  for (const z of zones) {
    if (ids.has(z.id)) errs.push(`${z.id}: повтор id`);
    ids.add(z.id);
    if (!z.rect && !z.within) errs.push(`${z.id}: нет ни rect, ни within`);
    if (z.rect) {
      const r = z.rect;
      if (r.x < 0 || r.y < 0 || r.w <= 0 || r.h <= 0 || r.x + r.w > w || r.y + r.h > h) errs.push(`${z.id}: rect вне карты`);
      if (z.biomes.length === 0) errs.push(`${z.id}: нет биомов`);
    }
    if (z.chapter > 1 && z.unlockFlag !== `ch${z.chapter - 1}_done`) errs.push(`${z.id}: unlockFlag должен быть ch${z.chapter - 1}_done`);
    for (const b of z.biomes) if (!BIOMES.includes(b)) errs.push(`${z.id}: неизвестный биом ${b}`);
    if (z.danger.min > z.danger.max) errs.push(`${z.id}: danger.min > max`);
    for (const l of z.storyLocations) {
      if (locIds.has(l.id)) errs.push(`${l.id}: повтор id локации`);
      locIds.add(l.id);
      const poiIds = (l.pois ?? []).map((p) => p.id);
      if (new Set(poiIds).size !== poiIds.length) errs.push(`${l.id}: повтор id объекта`);
      if (l.pois?.some((p) => p.type === 'npc')) errs.push(`${l.id}: жители задаются полем npcs, а не pois`);
      if (!KINDS.includes(l.kind)) errs.push(`${l.id}: неизвестный kind ${l.kind}`);
      if (l.preset && !PRESETS.includes(l.preset)) errs.push(`${l.id}: неизвестный preset ${l.preset}`);
      if (!l.id.startsWith(`ch${z.chapter}_`)) errs.push(`${l.id}: id должен начинаться с ch${z.chapter}_`);
    }
  }
  for (const z of zones) if (z.within && !zones.some((o) => o.id === z.within && o.rect)) errs.push(`${z.id}: within без зоны`);
  // прямоугольники не пересекаются
  const rects = zones.filter((z) => z.rect);
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i]!.rect!;
      const b = rects[j]!.rect!;
      if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) errs.push(`${rects[i]!.id} пересекается с ${rects[j]!.id}`);
    }
  }
  return errs;
}

export const ZONES: readonly ZoneDef[] = [...(raw as unknown as ZoneDef[])].sort((a, b) => a.chapter - b.chapter);

{
  const errs = validateZones(ZONES);
  if (errs.length) throw new Error(`content/world/zones.json: ${errs.join('; ')}`);
}

const BY_ID = new Map(ZONES.map((z) => [z.id, z]));
const LOC_ZONE = new Map<string, ZoneDef>();
for (const z of ZONES) for (const l of z.storyLocations) LOC_ZONE.set(l.id, z);

export function getZone(id: string): ZoneDef | undefined {
  return BY_ID.get(id);
}

/** Зона главы N. */
export function zoneOfChapter(n: number): ZoneDef | undefined {
  return ZONES.find((z) => z.chapter === n);
}

/** Прямоугольник зоны (для слоя — прямоугольник родителя). */
export function zoneRect(z: ZoneDef): ZoneRect {
  const r = z.rect ?? (z.within ? BY_ID.get(z.within)?.rect : undefined);
  if (!r) throw new Error(`${z.id}: нет прямоугольника`);
  return r;
}

export const inRect = (r: ZoneRect, x: number, y: number): boolean => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;

/** Зона с собственным прямоугольником, в которой лежит клетка карты 96×64. */
export function zoneAtCell(x: number, y: number): ZoneDef | undefined {
  return ZONES.find((z) => z.rect && inRect(z.rect, x, y));
}

/** Зона сюжетной локации главы (для слоя гл. 8 — сам слой, а не zone_ch1). */
export function zoneOfStoryLocation(id: string): ZoneDef | undefined {
  return LOC_ZONE.get(id);
}

/** Узел ink, которым житель говорит в этой локации (гость с `knot`), иначе undefined. */
export function storyNpcKnot(locationId: string, npcId: string): string | undefined {
  for (const n of storyLocationSpec(locationId)?.npcs ?? []) if (typeof n !== 'string' && n.id === npcId) return n.knot;
  return undefined;
}

export function storyLocationSpec(id: string): ZoneStoryLocation | undefined {
  return LOC_ZONE.get(id)?.storyLocations.find((l) => l.id === id);
}

/** Все сюжетные локации глав 2–10. */
export function allZoneStoryLocations(): ZoneStoryLocation[] {
  return ZONES.flatMap((z) => z.storyLocations);
}

/** Флаг «зона открыта и применена» (туман снят, локации показаны). */
export const zoneOpenFlag = (id: string): string => `${id}_open`;
/** Флаг «игрок был в зоне» (§4.3). */
export const zoneSeenFlag = (id: string): string => `${id}_seen`;
