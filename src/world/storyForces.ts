/**
 * Сюжетные отряды локаций глав (zones.json → `forces`, `allies`, `forceMods`): волны и гарнизоны по условию
 * над флагами, союзники рядом с ними и поправки боя (пол героя в гл. 10). Дополняет `boss`/`alarm`
 * (src/world/storySpawns.ts), где на локацию один босс и одна волна. Чистый TS, без Phaser; применяет
 * к карте src/scenes/map/StoryForces.ts. Описание — docs/story/forces.md.
 */
import { hashSeed, Rng } from '../core/rng';
import { getGame, hasGame } from '../model/game';
import type { GameState } from '../model/gameState';
import { findEnemyDef } from '../rules/combat/enemies';
import type { Combatant } from '../rules/combat/types';
import { distanceField } from '../worldgen/common';
import { evalFlagExpr } from '../worldgen/spawn';
import { idx, isWalkable, type MapData, type Point } from '../worldgen/types';
import type { StoryForce, StoryForceMod, StoryAllySquad } from './zones';
import { allZoneStoryLocations, storyLocationSpec } from './zones';

type Flags = Readonly<Record<string, unknown>>;

/** Флаги игры плюс `gender` (m/f) — контекст выражений `when`. */
export function forceFlags(game: Pick<GameState, 'flags' | 'player'> | undefined = hasGame() ? getGame() : undefined): Flags {
  return game ? { ...game.flags, gender: game.player.character.gender ?? 'm' } : {};
}

const holds = (when: string | undefined, flags: Flags): boolean => !when || evalFlagExpr(when, flags);

/** Отряды, которые сейчас должны стоять в локации (ещё не разбитые: `clearedFlag` не выставлен). */
export function activeForces(locationId: string, flags: Flags = forceFlags()): StoryForce[] {
  return (storyLocationSpec(locationId)?.forces ?? []).filter((f) => holds(f.when, flags) && !(f.clearedFlag && flags[f.clearedFlag]));
}

/** Союзные отряды: условие истинно и отряд, у которого они стоят (`near`), на месте. */
export function activeAllies(locationId: string, flags: Flags = forceFlags()): StoryAllySquad[] {
  const forces = new Set(activeForces(locationId, flags).map((f) => f.id));
  return (storyLocationSpec(locationId)?.allies ?? []).filter((a) => holds(a.when, flags) && (!a.near || forces.has(a.near)));
}

/** Поправка боя врагам локации: множители перемножаются, потеря ОД — наибольшая. Нет поправок — undefined. */
export function forceMods(locationId: string, flags: Flags = forceFlags()): Omit<StoryForceMod, 'when'> | undefined {
  const list = (storyLocationSpec(locationId)?.forceMods ?? []).filter((m) => holds(m.when, flags));
  if (list.length === 0) return undefined;
  const damage = list.reduce((k, m) => k * (m.damage ?? 1), 1);
  const apLoss = Math.max(0, ...list.map((m) => m.apLoss ?? 0));
  return { damage, ...(apLoss > 0 ? { apLoss } : {}) };
}

/** `hpMod` врага (docs/enemies.md): поправка макс. ОЗ по флагам — один раз, при появлении на карте. */
export function applyHpMod(c: Combatant, flags: Flags): void {
  const m = c.enemyDefId ? findEnemyDef(c.enemyDefId)?.hpMod : undefined;
  if (!m || !evalFlagExpr(m.when, flags)) return;
  c.maxHp = Math.max(1, Math.round(c.maxHp * (1 + m.pct / 100)));
  c.hp = c.maxHp;
  c.character.hp = c.hp;
}

const FLAG_NAMES: ReadonlySet<string> = new Set(
  allZoneStoryLocations().flatMap((l) =>
    [...(l.forces ?? []).flatMap((f) => [f.when, f.clearedFlag]), ...(l.allies ?? []).map((a) => a.when), ...(l.forceMods ?? []).map((m) => m.when)].flatMap(
      (e) => e?.match(/[A-Za-z_][\w.]*/g) ?? [],
    ),
  ),
);
/** Смена этого флага может вывести или убрать отряд. */
export const isForceFlag = (name: string): boolean => FLAG_NAMES.has(name);

/** groupId и id убитого для LocationDiff.killed. */
export const forceGroupId = (forceId: string): string => `force:${forceId}`;
export const forceKillId = (forceId: string, i: number): string => `force:${forceId}:${i}`;

/** Доля пути от входа до самой дальней клетки: где стоит отряд. */
const BAND: Record<string, [number, number]> = { entrance: [0.12, 0.3], middle: [0.4, 0.65], deep: [0.88, 1] };

/**
 * Клетки отряда: кучка вокруг центра в полосе `at` (или у объекта `poi:<id>`). Детерминировано от сида карты
 * и id отряда. `pois` — объекты локации с координатами, `blocked` — занятые клетки.
 */
export function forceCells(
  map: MapData,
  force: Pick<StoryForce, 'id' | 'at'>,
  count: number,
  pois: readonly { id: string; x?: number; y?: number }[] = [],
  blocked: (x: number, y: number) => boolean = () => false,
): Point[] {
  const dist = distanceField(map, map.entrance);
  const ok = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < map.width && y < map.height && dist[idx(map, x, y)]! > 0 && isWalkable(map, x, y) && !blocked(x, y);
  const cells: { p: Point; d: number }[] = [];
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) if (ok(x, y)) cells.push({ p: { x, y }, d: dist[idx(map, x, y)]! });
  if (cells.length === 0) return [];
  const rng = new Rng(hashSeed(map.seed, 'force', force.id));
  const at = force.at ?? 'middle';
  const poi = at.startsWith('poi:') ? pois.find((p) => p.id === at.slice(4)) : undefined;
  let pool: { p: Point; d: number }[];
  if (poi?.x !== undefined && poi.y !== undefined) {
    const gap = (p: Point): number => Math.max(Math.abs(p.x - poi.x!), Math.abs(p.y - poi.y!));
    pool = cells.filter((c) => gap(c.p) >= 4 && gap(c.p) <= 7);
    if (pool.length === 0) pool = cells.filter((c) => gap(c.p) >= 2 && gap(c.p) <= 9);
  } else {
    const max = cells.reduce((m, c) => Math.max(m, c.d), 0);
    const [lo, hi] = BAND[at] ?? BAND.middle!;
    pool = cells.filter((c) => c.d >= max * lo && c.d <= max * hi);
  }
  if (pool.length === 0) pool = cells;
  return ring(rng.pick(pool).p, count, ok);
}

/** Клетки для союзников: в 5–9 шагах пути от врага (а не за стеной от него), из них — ближе ко входу. */
export function allyCells(map: MapData, enemy: Point, count: number, blocked: (x: number, y: number) => boolean = () => false): Point[] {
  const dist = distanceField(map, map.entrance);
  const walk = distanceField(map, enemy);
  const ok = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < map.width && y < map.height && dist[idx(map, x, y)]! > 0 && isWalkable(map, x, y) && !blocked(x, y);
  let best: { p: Point; s: number } | undefined;
  for (let y = enemy.y - 9; y <= enemy.y + 9; y++)
    for (let x = enemy.x - 9; x <= enemy.x + 9; x++) {
      if (!ok(x, y)) continue;
      const steps = walk[idx(map, x, y)]!;
      if (steps < 5 || steps > 14 || Math.max(Math.abs(x - enemy.x), Math.abs(y - enemy.y)) < 4) continue;
      const s = Math.abs(steps - 6) + dist[idx(map, x, y)]! * 0.1;
      if (!best || s < best.s) best = { p: { x, y }, s };
    }
  // Тесная карта: лучше вплотную к врагу, чем никого.
  return ring(best?.p ?? enemy, count, ok);
}

function ring(center: Point, count: number, ok: (x: number, y: number) => boolean): Point[] {
  const out: Point[] = [];
  for (let r = 0; r <= 8 && out.length < count; r++)
    for (let dy = -r; dy <= r && out.length < count; dy++)
      for (let dx = -r; dx <= r && out.length < count; dx++)
        if (Math.max(Math.abs(dx), Math.abs(dy)) === r && ok(center.x + dx, center.y + dy)) out.push({ x: center.x + dx, y: center.y + dy });
  return out;
}
