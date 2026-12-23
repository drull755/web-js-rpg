/**
 * Где стоят NPC (spec 4.4, 9): размещения хранятся в `GameState.npcs` (NpcPlacement) и создаются
 * при первом входе в локацию, когда уже есть её карта. Стартовая локация `start` — маленький лагерь
 * у входа (наставник, торговка, доска, жители); первая по id процедурная локация `camp` — рейдер у ворот
 * и жители. Если генератор отдал места лагеря (`campSpots`), NPC встают на них, иначе — на проходимые
 * клетки рядом со входом (торговец — на место `trader`, рейдер — на `guard`). Чистый TS, без Phaser.
 */
import type { GameState, NpcPlacement } from '../model/gameState';
import type { CampSpot, CampSpotRole } from '../worldgen/camp';
import { idx, inBounds, isWalkable, type MapData, type Point } from '../worldgen/types';
import { findNpcDef } from './content';
import { handmadeNpcSpots } from '../maps/handmade';
import { STORY_ROSTERS } from '../world/story';
import { scenarioFor, settleScenarioNpcs } from '../world/scenarios';
import { storyLocationSpec } from '../world/zones';
import { evalFlagExpr } from '../worldgen/spawn';

export const START_LOCATION = 'start';

/** Состав лагеря стартовой локации. Порядок — приоритет мест (ближе ко входу — раньше). */
export const START_ROSTER = ['trader_jay', 'mentor_rusty', 'board_camp', 'villager_mila', 'villager_bors'] as const;
/** Состав процедурного лагеря с воротами (до хаба M6). */
export const GATE_CAMP_ROSTER = ['raider_gate', 'villager_kesha', 'villager_tonya'] as const;

/** Какое место лагеря (`campSpots` генератора camp) предпочитает NPC. */
export function preferredRole(npcId: string): CampSpotRole | undefined {
  const def = findNpcDef(npcId);
  if (def?.trader) return 'trader';
  if (npcId === 'raider_gate') return 'guard';
  return undefined;
}

/** Ближе этого ко входу NPC не ставим (чтобы не загораживать появление игрока). */
const MIN_ENTRANCE_DIST = 2;
/** Дальше этого — не «у входа». */
const MAX_ENTRANCE_DIST = 9;

/** Житель локации главы с условием (`{ id, when }`), которое сейчас ложно: его здесь быть не должно. */
export function npcGone(npcId: string, locationId: string, flags: GameState['flags']): boolean {
  const own = (storyLocationSpec(locationId)?.npcs ?? []).filter((n) => (typeof n === 'string' ? n : n.id) === npcId);
  return own.length > 0 && own.every((n) => typeof n !== 'string' && !evalFlagExpr(n.when, flags));
}

/** NPC в этой локации — гость (`guest` в zones.json). */
function isGuest(npcId: string, locationId: string): boolean {
  return (storyLocationSpec(locationId)?.npcs ?? []).some((n) => typeof n !== 'string' && n.id === npcId && !!n.guest);
}

/** Какие NPC живут в локации. */
export function rosterFor(game: Pick<GameState, 'world'> & Partial<Pick<GameState, 'flags'>>, locationId: string): readonly string[] {
  const loc = game.world.locations[locationId];
  // Квестовые NPC (POI type 'npc' из LocationDef.pois: пропавшие, получатели груза) — поверх состава.
  const quest = (loc?.pois ?? []).filter((p) => p.type === 'npc' && p.npcId).map((p) => p.npcId!);
  const base = baseRoster(game, locationId);
  return quest.length === 0 ? base : [...new Set([...base, ...quest])];
}

function baseRoster(game: Pick<GameState, 'world'> & Partial<Pick<GameState, 'flags'>>, locationId: string): readonly string[] {
  // Сюжетная локация главы (zones.json → npcs).
  const story = storyLocationSpec(locationId)?.npcs;
  if (story) return story.flatMap((n) => (typeof n === 'string' ? [n] : evalFlagExpr(n.when, game.flags ?? {}) ? [n.id] : []));
  if (locationId === START_LOCATION) return START_ROSTER;
  const loc = game.world.locations[locationId];
  // Ручная карта (хаб M6): состав — NPC, отмеченные на карте (`@npcId`).
  if (loc?.handmadeMap) return Object.keys(handmadeNpcSpots(loc.handmadeMap));
  // Сюжетная локация со своими жителями (рынок Ржавых).
  if (STORY_ROSTERS[locationId]) return STORY_ROSTERS[locationId];
  if (loc?.kind !== 'camp' || loc.story) return [];
  const camps = Object.values(game.world.locations)
    .filter((l) => l.kind === 'camp' && !l.story && l.id !== START_LOCATION)
    .map((l) => l.id)
    .sort();
  return camps[0] === locationId ? GATE_CAMP_ROSTER : [];
}

/** BFS по проходимым клеткам от входа: клетки с расстоянием в шагах (8 направлений). */
function cellsByDistance(map: MapData, from: Point, maxDist: number): { p: Point; d: number }[] {
  const dist = new Int32Array(map.width * map.height).fill(-1);
  const out: { p: Point; d: number }[] = [];
  if (!isWalkable(map, from.x, from.y)) return out;
  const q: Point[] = [from];
  dist[idx(map, from.x, from.y)] = 0;
  for (let h = 0; h < q.length; h++) {
    const c = q[h]!;
    const d = dist[idx(map, c.x, c.y)]!;
    out.push({ p: c, d });
    if (d >= maxDist) continue;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = c.x + dx;
        const y = c.y + dy;
        if ((!dx && !dy) || !isWalkable(map, x, y) || dist[idx(map, x, y)] !== -1) continue;
        if (dx && dy && (!isWalkable(map, x, c.y) || !isWalkable(map, c.x, y))) continue;
        dist[idx(map, x, y)] = d + 1;
        q.push({ x, y });
      }
  }
  return out;
}

const cheb = (a: Point, b: Point): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/** Клетку можно занять NPC: проходима, не вход и не выход, не помечена занятой. */
function free(map: MapData, p: Point, taken: readonly Point[], blocked?: (x: number, y: number) => boolean): boolean {
  if (!isWalkable(map, p.x, p.y)) return false;
  if (p.x === map.entrance.x && p.y === map.entrance.y) return false;
  if (map.exits.some((e) => e.x === p.x && e.y === p.y)) return false;
  if (blocked?.(p.x, p.y)) return false;
  // Между NPC хотя бы одна клетка: не перегораживаем проходы и не сливаемся в кучу.
  return taken.every((t) => cheb(t, p) >= 2);
}

/**
 * NPC — препятствие, обойти его в узком коридоре нельзя. true — если в клетке `p` он отрежет часть карты от входа
 * (`taken` — клетки других жителей).
 */
export function blocksPassage(map: MapData, p: Point, taken: readonly Point[] = []): boolean {
  const e = map.entrance;
  const closed = new Set(taken.map((t) => idx(map, t.x, t.y)));
  const count = (): number => {
    const seen = new Uint8Array(map.width * map.height);
    const q: Point[] = [e];
    seen[idx(map, e.x, e.y)] = 1;
    const open = (x: number, y: number): boolean => isWalkable(map, x, y) && !closed.has(idx(map, x, y));
    for (let h = 0; h < q.length; h++) {
      const c = q[h]!;
      // По диагонали идут, только если свободны обе соседние клетки: такие пары связаны и прямыми шагами.
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const x = c.x + dx;
        const y = c.y + dy;
        if (!open(x, y) || seen[idx(map, x, y)]) continue;
        seen[idx(map, x, y)] = 1;
        q.push({ x, y });
      }
    }
    return q.length;
  };
  const before = count();
  closed.add(idx(map, p.x, p.y));
  return count() < before - 1;
}

/** Ближайшая к `from` свободная клетка, где NPC не перегородит проход. */
function nearestOpen(map: MapData, from: Point, taken: readonly Point[], blocked?: (x: number, y: number) => boolean): Point | undefined {
  return cellsByDistance(map, from, map.width + map.height).find((c) => free(map, c.p, taken, blocked) && !blocksPassage(map, c.p, taken))?.p;
}

/**
 * Клетки для `count` NPC: сначала места лагеря, затем проходимые клетки у входа (по расстоянию,
 * при равенстве — по хешу координат, чтобы не выстраиваться в линию). Детерминировано от карты.
 */
export function pickSpots(
  map: MapData,
  roles: readonly (CampSpotRole | undefined)[],
  spots: readonly CampSpot[] = [],
  blocked?: (x: number, y: number) => boolean,
  taken: Point[] = [],
): (Point | undefined)[] {
  const count = roles.length;
  const res: (Point | undefined)[] = new Array<Point | undefined>(count).fill(undefined);
  const out: Point[] = [];
  const all = (): Point[] => [...taken, ...out];
  const take = (i: number, p: Point): void => {
    res[i] = { x: p.x, y: p.y };
    out.push(res[i]!);
  };
  const usable = (p: Point): boolean => inBounds(map, p.x, p.y) && free(map, p, all(), blocked) && !blocksPassage(map, p, all());
  // Сначала места своей роли, потом любые места лагеря.
  roles.forEach((role, i) => {
    const s = role ? spots.find((q) => q.role === role && usable(q)) : undefined;
    if (s) take(i, s);
  });
  roles.forEach((_r, i) => {
    if (res[i]) return;
    const s = spots.find(usable);
    if (s) take(i, s);
  });
  if (out.length >= count) return res;
  const near = cellsByDistance(map, map.entrance, MAX_ENTRANCE_DIST * 3)
    .filter((c) => c.d >= MIN_ENTRANCE_DIST)
    .sort((a, b) => {
      const da = Math.min(a.d, MAX_ENTRANCE_DIST + 1);
      const db = Math.min(b.d, MAX_ENTRANCE_DIST + 1);
      // В пределах «у входа» — предпочитаем дистанцию 3..5, дальше — просто ближе.
      const wa = Math.abs(da - 4);
      const wb = Math.abs(db - 4);
      return wa - wb || a.d - b.d || cellHash(map.seed, a.p) - cellHash(map.seed, b.p);
    });
  let next = 0;
  for (const c of near) {
    while (next < count && res[next]) next++;
    if (next >= count) break;
    if (free(map, c.p, all(), blocked) && !blocksPassage(map, c.p, all())) take(next, c.p);
  }
  return res;
}

function cellHash(seed: number, p: Point): number {
  let h = Math.imul(p.x, 0x27d4eb2d) ^ Math.imul(p.y, 0x165667b1) ^ seed;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return (h ^ (h >>> 13)) >>> 0;
}

/**
 * Размещения NPC локации: уже сохранённые (с починкой клеток, которые стали непроходимыми)
 * или новые по составу локации. Убитые (`LocationDiff.killed`) не возвращаются. Мутирует `game.npcs`.
 */
export function ensurePlacements(
  game: GameState,
  locationId: string,
  map: MapData,
  spots: readonly CampSpot[] = [],
  blocked?: (x: number, y: number) => boolean,
): NpcPlacement[] {
  const killed = new Set(game.locations[locationId]?.killed ?? []);
  // Житель с условием (`{ id, when }`) переселяется: прежнее место в другой локации снимается.
  for (const n of storyLocationSpec(locationId)?.npcs ?? []) {
    if (typeof n === 'string' || !evalFlagExpr(n.when, game.flags)) continue;
    const i = game.npcs.findIndex((p) => p.npcId === n.id && p.locationId !== locationId);
    if (i >= 0) game.npcs.splice(i, 1);
  }
  // Гость (`guest`) у себя дома: пришли к нему домой — он здесь, иначе домашние задания не сдать.
  for (const id of baseRoster(game, locationId)) {
    const i = game.npcs.findIndex((p) => p.npcId === id && p.locationId !== locationId && isGuest(id, p.locationId));
    if (i >= 0 && !isGuest(id, locationId)) game.npcs.splice(i, 1);
  }
  // Условие жителя стало ложным — он отсюда ушёл.
  // Проверяем все локации: гость возвращается домой, даже если туда, где он гостил, больше не заходили.
  if (game.npcs.some((p) => npcGone(p.npcId, p.locationId, game.flags)))
    game.npcs = game.npcs.filter((p) => !npcGone(p.npcId, p.locationId, game.flags));
  // Сценарий по флагам (осада Колодца): кто здесь появился, кого сейчас нет и где стоят остальные.
  settleScenarioNpcs(game, locationId, (id) => !!findNpcDef(id), rosterFor(game, locationId));
  const here = game.npcs.filter((p) => p.locationId === locationId);
  const placedIds = new Set(game.npcs.map((p) => p.npcId));
  const wanted = rosterFor(game, locationId).filter((id) => !placedIds.has(id) && findNpcDef(id));

  // Починка: карта могла поменяться (другой сид в dev, правка генератора).
  const ok: Point[] = [];
  const broken: NpcPlacement[] = [];
  const loc = game.world.locations[locationId];
  // Старые сохранения: житель мог встать в узком коридоре — отходит в сторону, но не на клетку игрока.
  const player = game.locations[locationId]?.playerPos;
  const aside = (x: number, y: number): boolean => !!blocked?.(x, y) || (x === player?.x && y === player.y);
  for (const p of here) {
    if (inBounds(map, p.x, p.y) && free(map, p, ok, blocked)) {
      if (!loc?.handmadeMap && blocksPassage(map, p, ok)) Object.assign(p, nearestOpen(map, p, ok, aside));
      ok.push({ x: p.x, y: p.y });
    } else broken.push(p);
  }
  // Квестовый POI с координатами от генератора или метка ручной карты — NPC встаёт ровно туда, если клетка свободна.
  const pois = loc?.pois ?? [];
  const marked = loc?.handmadeMap ? handmadeNpcSpots(loc.handmadeMap) : {};
  const missing: string[] = [];
  for (const npcId of wanted) {
    const poi = pois.find((q) => q.type === 'npc' && q.npcId === npcId && q.x !== undefined && q.y !== undefined);
    let at: Point | undefined = poi ? { x: poi.x!, y: poi.y! } : marked[npcId];
    if (poi && at && !loc?.handmadeMap && isWalkable(map, at.x, at.y) && blocksPassage(map, at, ok)) at = nearestOpen(map, at, ok, blocked) ?? at;
    if (at && inBounds(map, at.x, at.y) && free(map, at, ok, blocked)) {
      game.npcs.push({ npcId, locationId, x: at.x, y: at.y });
      ok.push(at);
    } else missing.push(npcId);
  }
  const ids = [...broken.map((p) => p.npcId), ...missing];
  const got = pickSpots(map, ids.map(preferredRole), spots, blocked, ok);
  broken.forEach((p, i) => {
    const s = got[i];
    if (s) {
      p.x = s.x;
      p.y = s.y;
    }
  });
  missing.forEach((npcId, i) => {
    const s = got[broken.length + i];
    if (s) game.npcs.push({ npcId, locationId, x: s.x, y: s.y });
  });
  const scenario = scenarioFor(locationId);
  const hidden = new Set(scenario?.hidden?.(game.flags) ?? []);
  const places = scenario?.places?.(game.flags) ?? {};
  return game.npcs
    .filter((p) => p.locationId === locationId && !killed.has(p.npcId) && !hidden.has(p.npcId))
    .map((p) => (places[p.npcId] ? { ...p, ...places[p.npcId] } : p));
}
