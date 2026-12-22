/**
 * Сюжетные и квестовые враги поверх обычного спавна локации (M6). Чистый TS, без Phaser.
 *
 *   storySpawns(def, map, base, quests) — добавка к `locationSpawns`:
 *   - босс сюжетной локации (STORY_BOSSES): в глубине карты, дальше всего от входа;
 *   - враги под цели `kill` квестов с `location` = эта локация: если обычный спавн не дал столько
 *     врагов нужного типа (или вообще врагов, если тип не задан), недостающие ставятся группой.
 *
 *   - волна охраны по тревоге (STORY_ALARMS): флаг тревоги стоит — группа у входа, в самом конце списка.
 *
 * Детерминировано от сида карты: тот же набор квестов — те же враги на тех же клетках. Порядок
 * стабилен (босс, затем цели квестов по id квеста и цели, затем волна тревоги), чтобы учёт убитых
 * (`groupId:index`) не съезжал между входами: волна дописывается в конец, слот босса есть всегда.
 *
 *   storyEnemyEffects(def, spawns) — что сюжетные флаги делают с уже стоящими врагами: босс отключён
 *   с пульта (убрать без боя), турели перенацелены на босса (босс ранен, турели молчат).
 *   Сцена применяет их при входе и при смене флага, прогон акта 1 — так же.
 */
import { hashSeed, Rng } from '../core/rng';
import { getGame, hasGame } from '../model/game';
import type { LocationDef } from '../model/gameState';
import { getQuestDef, manualQuestDefs } from '../quests/registry';
import type { QuestDef } from '../quests/types';
import { distanceField } from '../worldgen/common';
import { evalFlagExpr, type EnemySpawn } from '../worldgen/spawn';
import { MIN_ENTRANCE_DIST } from '../worldgen/spawn';
import { idx, isWalkable, type MapData, type Point } from '../worldgen/types';
import { allZoneStoryLocations, storyLocationSpec } from './zones';

export interface StoryBoss {
  /** EnemyDef id. */
  enemy: string;
  /** Флаг: босс отключён без боя (пульт охраны) — убирается с карты. */
  offFlag?: string;
  /** Флаг: босс ранен (турели перенацелены) — HP не больше `woundedHp`, турели локации молчат. */
  woundFlag?: string;
  woundedHp?: number;
  /** Поля глав 2–10 — описание в ZoneStoryLocation.boss (zones.ts). */
  when?: string;
  deadFlag?: string;
  startPhase?: { when: string; index: number };
  hpBonus?: { when: string; pct: number };
  noSummonFlag?: string;
}

/** Боссы сюжетных локаций: стоят в глубине карты, в таблицах спавна их нет. */
export const STORY_BOSSES: Readonly<Record<string, StoryBoss>> = {
  signal_bunker: { enemy: 'boss_signal_warden', offFlag: 'act1_warden_offline', woundFlag: 'act1_turrets_turned', woundedHp: 55 },
};

export interface StoryAlarm {
  /** Флаг тревоги. */
  flag: string;
  /** Состав волны охраны. */
  enemies: string[];
}

/** Тревога локации: охрана приходит волной к входу. */
export const STORY_ALARMS: Readonly<Record<string, StoryAlarm>> = {
  signal_bunker: { flag: 'act1_bunker_alarm', enemies: ['security_bot', 'security_bot', 'bunker_drone'] },
};

/** Враги, которых турели перестают поддерживать огнём, когда их перенацелили на босса. */
export const TURRET_ENEMIES: ReadonlySet<string> = new Set(['bunker_turret', 'auto_turret']);

/** Флаги, при смене которых сцене надо пересчитать сюжетных врагов. */
export const STORY_ENEMY_FLAGS: ReadonlySet<string> = new Set(
  [...Object.values(STORY_BOSSES).flatMap((b) => [b.offFlag, b.woundFlag]), ...Object.values(STORY_ALARMS).map((a) => a.flag)].filter(
    (f): f is string => !!f,
  ),
);

/** Босс и волна локации: акт 1 — из таблиц выше, главы 2–10 — из zones.json (`boss`, `alarm`). */
export const storyBoss = (id: string): StoryBoss | undefined => STORY_BOSSES[id] ?? storyLocationSpec(id)?.boss;
export const storyAlarm = (id: string): StoryAlarm | undefined => STORY_ALARMS[id] ?? storyLocationSpec(id)?.alarm;

const ZONE_ENEMY_FLAGS: ReadonlySet<string> = new Set(
  allZoneStoryLocations()
    .flatMap((l) => [l.boss?.offFlag, l.boss?.woundFlag, l.boss?.deadFlag, l.boss?.noSummonFlag, ...(l.boss?.when?.match(/[a-z_]\w*/g) ?? []), l.alarm?.flag, ...(l.calm ?? []).map((c) => c.flag)])
    .filter((f): f is string => !!f),
);

/** Смена этого флага меняет сюжетных врагов (акт 1 или локации глав). */
export const isStoryEnemyFlag = (name: string): boolean => STORY_ENEMY_FLAGS.has(name) || ZONE_ENEMY_FLAGS.has(name);

type FlagReader = (name: string) => unknown;
/** Выражение над флагами (evalFlagExpr) через читатель флагов. */
const holds = (expr: string, flag: FlagReader): boolean =>
  evalFlagExpr(expr, new Proxy({}, { get: (_t, k) => (typeof k === 'string' ? flag(k) : undefined) }) as Record<string, unknown>);
const gameFlag: FlagReader = (name) => (hasGame() ? getGame().flags[name] : undefined);

export const BOSS_GROUP = 'story:boss';
export const ALARM_GROUP = 'story:alarm';
/** Волна тревоги — между входом и глубиной: столько шагов от входа. */
const ALARM_DIST = { min: 6, max: 12 };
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
  flag: FlagReader = gameFlag,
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

  const boss = storyBoss(def.id);
  const placeBoss = (b: StoryBoss): void => {
    // Глубина: дальше всего по пути от входа (при равенстве — по хешу клетки).
    let far = cells.filter((c) => c.d >= maxD * 0.9);
    if (b.when && blocked) {
      // Условный босс просыпается, пока игрок стоит у объекта: не вплотную к объектам и ящикам, если есть где.
      const clear = (c: { p: Point }): boolean => {
        for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (blocked(c.p.x + dx, c.p.y + dy)) return false;
        return true;
      };
      far = [far, cells.filter((c) => c.d >= maxD * 0.6)].map((l) => l.filter(clear)).find((l) => l.length > 0) ?? far;
    }
    // Условный босс — отдельным ГСЧ: его появление не сдвигает броски остальных.
    const r = b.when ? new Rng(hashSeed(map.seed, 'story-boss', def.id)) : rng;
    const center = far[r.int(0, far.length - 1)]!.p;
    placeGroup(center, b.enemy, 1, BOSS_GROUP);
  };
  if (boss && !boss.when) placeBoss(boss);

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

  // Условный босс — после целей квестов: появляется при игроке, не сдвигая индексы врагов.
  if (boss?.when && holds(boss.when, flag)) placeBoss(boss);

  const alarm = storyAlarm(def.id);
  if (alarm && flag(alarm.flag)) {
    // Отдельный ГСЧ: волна не сдвигает броски выше (они уже сделаны) и одинакова при каждом пересчёте.
    const arng = new Rng(hashSeed(map.seed, 'story-alarm', def.id));
    let pool = cells.filter((c) => c.d >= ALARM_DIST.min && c.d <= ALARM_DIST.max && free(c.p.x, c.p.y));
    if (pool.length === 0) pool = cells.filter((c) => free(c.p.x, c.p.y));
    if (pool.length > 0) {
      const center = pool[arng.int(0, pool.length - 1)]!.p;
      for (const enemy of alarm.enemies) placeGroup(center, enemy, 1, ALARM_GROUP);
    }
  }
  return out;
}

export interface StoryEnemyEffects {
  /** Индексы врагов, которых убрать без боя (босс отключён, турели перенацелены). */
  remove: number[];
  /** Потолок HP по индексу (раненый босс). */
  hpCap: { index: number; hp: number }[];
  /** Индексы врагов, которые ушли сами (`calm` в zones.json): ни боя, ни тела на карте. */
  leave?: number[];
  /** Босс глав: начальная фаза, прибавка ОЗ, запрет призыва. */
  boss?: { index: number; phase?: number; hpPct?: number; noSummon?: boolean };
}

/**
 * Что сюжетные флаги делают с врагами локации (`spawns` — полный список: обычный спавн + storySpawns).
 * Идемпотентно: применять при входе и после каждой смены флага.
 */
export function storyEnemyEffects(def: Pick<LocationDef, 'id'>, spawns: readonly EnemySpawn[], flag: FlagReader = gameFlag): StoryEnemyEffects {
  const out: StoryEnemyEffects = { remove: [], hpCap: [] };
  const calm = (storyLocationSpec(def.id)?.calm ?? []).filter((c) => flag(c.flag));
  if (calm.length) out.leave = spawns.flatMap((s, i) => (calm.some((c) => c.enemies.includes(s.enemyDefId)) ? [i] : []));
  const boss = storyBoss(def.id);
  if (!boss) return out;
  const off = (!!boss.offFlag && !!flag(boss.offFlag)) || (!!boss.deadFlag && !!flag(boss.deadFlag));
  const phase = boss.startPhase && holds(boss.startPhase.when, flag) ? boss.startPhase.index : undefined;
  const hpPct = boss.hpBonus && holds(boss.hpBonus.when, flag) ? boss.hpBonus.pct : undefined;
  const noSummon = !!boss.noSummonFlag && !!flag(boss.noSummonFlag);
  const at = spawns.findIndex((s) => s.groupId === BOSS_GROUP);
  if (at >= 0 && !off && (phase !== undefined || hpPct || noSummon))
    out.boss = { index: at, ...(phase !== undefined ? { phase } : {}), ...(hpPct ? { hpPct } : {}), ...(noSummon ? { noSummon } : {}) };
  const wounded = !!boss.woundFlag && !!flag(boss.woundFlag);
  spawns.forEach((s, i) => {
    if (s.groupId === BOSS_GROUP) {
      if (off) out.remove.push(i);
      else if (wounded && boss.woundedHp !== undefined) out.hpCap.push({ index: i, hp: boss.woundedHp });
    } else if (wounded && TURRET_ENEMIES.has(s.enemyDefId) && s.groupId !== ALARM_GROUP) out.remove.push(i);
  });
  return out;
}

/** Квесты, которые могут требовать врагов: все ручные и взятые игроком (процедурные с доски). */
export function knownQuestDefs(): QuestDef[] {
  const taken = hasGame() ? getGame().quests.map((q) => getQuestDef(q.id)).filter((d): d is QuestDef => !!d) : [];
  return [...manualQuestDefs(), ...taken];
}
