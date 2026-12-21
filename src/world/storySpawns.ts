/**
 * Сюжетные и квестовые враги поверх обычного спавна локации (M6). Чистый TS, без Phaser.
 *
 *   storySpawns(def, map, base, quests) — добавка к `locationSpawns`:
 *   - босс сюжетной локации (STORY_BOSSES): в глубине карты, дальше всего от входа;
 *   - враги под цели `kill` квестов с `location` = эта локация: если обычный спавн не дал столько
 *     врагов нужного типа (или вообще врагов, если тип не задан), недостающие ставятся группой.
 *
 * Детерминировано от сида карты: тот же набор квестов — те же враги на тех же клетках. Порядок
 * стабилен (босс, затем цели квестов по id квеста и цели), чтобы учёт убитых (`groupId:index`)
 * не съезжал между входами.
 */
import { hashSeed, Rng } from '../core/rng';
import { getGame, hasGame } from '../model/game';
import type { LocationDef } from '../model/gameState';
import { getQuestDef, manualQuestDefs } from '../quests/registry';
import type { QuestDef } from '../quests/types';
import { distanceField } from '../worldgen/common';
import type { EnemySpawn } from '../worldgen/spawn';
import { MIN_ENTRANCE_DIST } from '../worldgen/spawn';
import { idx, isWalkable, type MapData, type Point } from '../worldgen/types';

export interface StoryBoss {
  /** EnemyDef id. */
  enemy: string;
}

/** Боссы сюжетных локаций: стоят в глубине карты, в таблицах спавна их нет. */
export const STORY_BOSSES: Readonly<Record<string, StoryBoss>> = {
  signal_bunker: { enemy: 'boss_signal_warden' },
};

export const BOSS_GROUP = 'story:boss';
export const questGroupId = (questId: string, objectiveId: string): string => `quest:${questId}:${objectiveId}`;

/** Враги, которых требуют цели kill квестов в этой локации: тип (undefined — любой) и сколько. */
export interface KillNeed {
  questId: string;
  objectiveId: string;
  enemyType?: string;
  count: number;
}

export function killNeeds(locationId: string, quests: readonly QuestDef[]): KillNeed[] {
  const out: KillNeed[] = [];
  const seen = new Set<string>();
  for (const q of [...quests].sort((a, b) => a.id.localeCompare(b.id))) {
    if (seen.has(q.id)) continue;
    seen.add(q.id);
    for (const s of q.stages)
      for (const o of s.objectives)
        if (o.type === 'kill' && !o.npc && o.location === locationId)
          out.push({ questId: q.id, objectiveId: o.id, enemyType: o.enemyType, count: Math.max(1, o.count ?? 1) });
  }
  return out;
}

const cheb = (a: Point, b: Point): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/**
 * Добавочные враги локации. `base` — обычный спавн (его клетки заняты), `quests` — определения
 * квестов, которые могут ссылаться на локацию (ручные + взятые процедурные).
 * `blocked` — клетки, куда ставить нельзя (POI, контейнеры).
 */
export function storySpawns(
  def: Pick<LocationDef, 'id'>,
  map: MapData,
  base: readonly EnemySpawn[],
  quests: readonly QuestDef[] = [],
  blocked?: (x: number, y: number) => boolean,
): EnemySpawn[] {
  const dist = distanceField(map, map.entrance);
  const occupied = new Set<number>(base.map((s) => idx(map, s.pos.x, s.pos.y)));
  const free = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= map.width || y >= map.height) return false;
    const i = idx(map, x, y);
    return dist[i]! > 0 && isWalkable(map, x, y) && !occupied.has(i) && !blocked?.(x, y);
  };
  const out: EnemySpawn[] = [];
  const rng = new Rng(hashSeed(map.seed, 'story-spawns', def.id));

  // Кучка вокруг центра: ближние к центру клетки первыми.
  const placeGroup = (center: Point, enemy: string, n: number, groupId: string): void => {
    for (let r = 0, left = n; left > 0 && r <= 6; r++) {
      for (let dy = -r; dy <= r && left > 0; dy++)
        for (let dx = -r; dx <= r && left > 0; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = center.x + dx;
          const y = center.y + dy;
          if (!free(x, y)) continue;
          occupied.add(idx(map, x, y));
          out.push({ enemyDefId: enemy, pos: { x, y }, groupId });
          left--;
        }
    }
  };

  // Клетки-кандидаты в центры групп: достижимые, не у входа.
  const cells: { p: Point; d: number }[] = [];
  for (let y = 0; y < map.height; y++)
    for (let x = 0; x < map.width; x++) {
      const d = dist[idx(map, x, y)]!;
      if (d > 0 && free(x, y)) cells.push({ p: { x, y }, d });
    }
  if (cells.length === 0) return out;
  const maxD = cells.reduce((m, c) => Math.max(m, c.d), 0);

  const boss = STORY_BOSSES[def.id];
  if (boss) {
    // Глубина: дальше всего по пути от входа (при равенстве — по хешу клетки).
    const far = cells.filter((c) => c.d >= maxD * 0.9);
    const center = far[rng.int(0, far.length - 1)]!.p;
    placeGroup(center, boss.enemy, 1, BOSS_GROUP);
  }

  const have = (type?: string): number =>
    [...base, ...out].filter((s) => s.groupId !== BOSS_GROUP && (!type || s.enemyDefId === type)).length;
  for (const need of killNeeds(def.id, quests)) {
    const missing = need.count - have(need.enemyType);
    if (missing <= 0) continue;
    // Тип не задан — ставим того же, кто уже водится здесь, иначе падальщика (в пещере — крысу).
    const enemy = need.enemyType ?? base[0]?.enemyDefId ?? (map.kind === 'cave' ? 'giant_rat' : 'scavenger');
    const mid = cells.filter(
      (c) => c.d >= Math.min(MIN_ENTRANCE_DIST, maxD * 0.5) && c.d <= Math.max(maxD * 0.8, 1) && free(c.p.x, c.p.y),
    );
    const pool = mid.length > 0 ? mid : cells.filter((c) => free(c.p.x, c.p.y));
    if (pool.length === 0) break;
    // Подальше от уже стоящих групп.
    const taken = [...base, ...out].map((s) => s.pos);
    const scored = pool.map((c) => ({ c, s: taken.reduce((m, t) => Math.min(m, cheb(t, c.p)), 99) + rng.next() }));
    scored.sort((a, b) => b.s - a.s);
    placeGroup(scored[0]!.c.p, enemy, missing, questGroupId(need.questId, need.objectiveId));
  }
  return out;
}

/** Квесты, которые могут требовать врагов: все ручные и взятые игроком (процедурные с доски). */
export function knownQuestDefs(): QuestDef[] {
  const taken = hasGame() ? getGame().quests.map((q) => getQuestDef(q.id)).filter((d): d is QuestDef => !!d) : [];
  return [...manualQuestDefs(), ...taken];
}
