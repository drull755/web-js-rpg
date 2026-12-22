/**
 * Расстановка врагов на локации (spec 4.3, 6.1). Чистый TS, без Phaser.
 * Детерминированно от сида: та же карта и опасность — те же враги на тех же клетках.
 * Группы ставятся на проходимые клетки, достижимые от входа, не ближе MIN_ENTRANCE_DIST ко входу
 * и не ближе MIN_GROUP_GAP друг к другу; участники группы — кучкой вокруг центра.
 *
 * Таблица спавна — `content/enemies/spawns.json` (формат см. SpawnTable). Можно передать свою (тесты).
 * Для локаций зон глав 2–10 группы берутся из `zoneTables` (см. zoneSpawnTable), для zone_ch1 и мира
 * без зон — из старых `tables` по опасности.
 */
import { hashSeed, Rng } from '../core/rng';
import { idx, isWalkable, type MapData, type Point } from './types';

export interface SpawnMember {
  enemy: string;
  count?: { min: number; max: number };
  /** zoneTables: при истинном выражении над флагами их на `add` больше. */
  more?: { when: string; add: number };
}

export interface SpawnGroupDef {
  id: string;
  /** Группа появляется при опасности в [minDanger, maxDanger]. */
  minDanger?: number;
  maxDanger?: number;
  weight?: number;
  /** Только в локациях этих типов (`map.kind`: bunker, cave…). Нет поля — везде. */
  kinds?: string[];
  /** Не появляется в локациях этих типов. */
  notKinds?: string[];
  /** zoneTables: группа доступна, только если выражение над флагами истинно (см. evalFlagExpr). */
  requiresFlags?: string;
  /** zoneTables: при истинном выражении группа не появляется (сюжет усмирил врагов). */
  peacefulWhen?: string;
  /** zoneTables: при истинном выражении вес группы удваивается. */
  boostFlags?: string;
  /** zoneTables: подсказка, где ставить группу, — части названий локаций («везде» — где угодно). */
  locations?: string[];
  members: SpawnMember[];
}

/** Подходит ли группа для типа локации. */
export function groupFitsKind(g: { kinds?: string[]; notKinds?: string[] }, kind: string): boolean {
  if (g.kinds && !g.kinds.includes(kind)) return false;
  if (g.notKinds && g.notKinds.includes(kind)) return false;
  return true;
}

export interface SpawnTable {
  /** Число групп на локации в зависимости от опасности: base + perDanger·danger, ±1. */
  groups?: { base: number; perDanger: number; max?: number };
  entries: SpawnGroupDef[];
}

export interface EnemySpawn {
  enemyDefId: string;
  pos: Point;
  groupId: string;
}

/** Не ближе стольких клеток (по Чебышёву) ко входу — игрок не начинает в бою. */
export const MIN_ENTRANCE_DIST = 14;
/** Расстояние между центрами групп. */
export const MIN_GROUP_GAP = 9;
/** Участники группы — в радиусе от центра. */
const GROUP_RADIUS = 3;

const spawnFiles = import.meta.glob('../../content/enemies/spawns.json', { eager: true, import: 'default' });

/** Разбор spawns.json: принимает { entries | groups: [...] } или просто массив групп. */
export function parseSpawnTable(raw: unknown): SpawnTable {
  const obj = (raw ?? {}) as Record<string, unknown>;
  // Формат движка: { tables: [{ danger, groups: [...] }] } — берётся последняя таблица с danger <= опасности.
  if (!Array.isArray(raw) && Array.isArray(obj.tables)) {
    const tables = (obj.tables as Record<string, unknown>[])
      .map((t) => ({ danger: Number(t.danger ?? 0), groups: (t.groups ?? []) as Record<string, unknown>[] }))
      .sort((a, b) => a.danger - b.danger);
    const flat: Record<string, unknown>[] = [];
    tables.forEach((t, ti) => {
      const next = tables[ti + 1];
      t.groups.forEach((g, gi) =>
        flat.push({
          ...g,
          id: g.id ?? `d${t.danger}g${gi}`,
          minDanger: t.danger,
          maxDanger: next ? next.danger - 0.001 : 10,
        }),
      );
    });
    const parsed = parseSpawnTable(flat);
    const groups = obj.groupsPerLocation && typeof obj.groupsPerLocation === 'object' ? (obj.groupsPerLocation as SpawnTable['groups']) : undefined;
    return { ...parsed, groups };
  }
  const list = Array.isArray(raw) ? raw : Array.isArray(obj.entries) ? obj.entries : Array.isArray(obj.groups) ? obj.groups : [];
  const entries: SpawnGroupDef[] = [];
  (list as Record<string, unknown>[]).forEach((g, i) => {
    const membersRaw = (g.members ?? g.enemies ?? []) as unknown[];
    const members: SpawnMember[] = membersRaw.flatMap((m): SpawnMember[] => {
      if (typeof m === 'string') return [{ enemy: m }];
      const r = m as Record<string, unknown>;
      const enemy = (r.enemy ?? r.id ?? r.enemyDefId) as string | undefined;
      if (!enemy) return [];
      const count = r.count as SpawnMember['count'] | number | undefined;
      const more = r.more as SpawnMember['more'];
      return [{ enemy, count: typeof count === 'number' ? { min: count, max: count } : count, ...(more ? { more } : {}) }];
    });
    if (members.length === 0) return;
    const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v : undefined);
    entries.push({
      requiresFlags: str(g.requiresFlags),
      peacefulWhen: str(g.peacefulWhen),
      boostFlags: str(g.boostFlags),
      locations: Array.isArray(g.locations) ? (g.locations as unknown[]).filter((x): x is string => typeof x === 'string') : undefined,
      id: String(g.id ?? `group${i}`),
      minDanger: g.minDanger as number | undefined,
      maxDanger: g.maxDanger as number | undefined,
      weight: g.weight as number | undefined,
      kinds: Array.isArray(g.kinds) ? (g.kinds as string[]) : undefined,
      notKinds: Array.isArray(g.notKinds) ? (g.notKinds as string[]) : undefined,
      members,
    });
  });
  const groups =
    !Array.isArray(raw) && obj.groupsPerLocation && typeof obj.groupsPerLocation === 'object'
      ? (obj.groupsPerLocation as SpawnTable['groups'])
      : undefined;
  return { entries, groups };
}

/** Таблица зоны: группы для локаций в любой из `zones` (zone_chN). */
export interface ZoneSpawnTable {
  zones: string[];
  entries: SpawnGroupDef[];
}

/** Разбор `zoneTables` из spawns.json (id групп — `<zone>g<n>`). */
export function parseZoneTables(raw: unknown): ZoneSpawnTable[] {
  const obj = (raw ?? {}) as Record<string, unknown>;
  if (!Array.isArray(obj.zoneTables)) return [];
  return (obj.zoneTables as Record<string, unknown>[]).flatMap((t) => {
    const zones = Array.isArray(t.zones) ? (t.zones as unknown[]).filter((z): z is string => typeof z === 'string') : [];
    if (zones.length === 0) return [];
    const groups = ((t.groups ?? []) as Record<string, unknown>[]).map((g, gi) => ({ ...g, id: g.id ?? `${zones[0]}g${gi}` }));
    return [{ zones, entries: parseSpawnTable(groups).entries }];
  });
}

type Flags = Readonly<Record<string, unknown>>;

/** Флаг «есть»: не undefined/null/false/0/''. */
const truthy = (v: unknown): boolean => v !== undefined && v !== null && v !== false && v !== 0 && v !== '';

/** Одно условие: `flag`, `flag = v`, `flag != v`, `flag < n` (<=, >, >=), `flag in {a, b}`, `NOT …`. */
function evalAtom(src: string, flags: Flags): boolean {
  const a = src.trim();
  const not = /^(?:NOT\s+|!(?!=))(.+)$/i.exec(a);
  if (not) return !evalAtom(not[1]!, flags);
  const inSet = /^([A-Za-z_][\w.]*)\s+in\s+\{([^}]*)\}$/i.exec(a);
  if (inSet) {
    const v = flags[inSet[1]!];
    return inSet[2]!.split(',').some((x) => String(v) === x.trim());
  }
  const cmp = /^([A-Za-z_][\w.]*)\s*(!=|<=|>=|=|<|>)\s*(.+)$/.exec(a);
  if (cmp) {
    const v = flags[cmp[1]!];
    const rhs = cmp[3]!.trim();
    const op = cmp[2]!;
    if (op === '=' || op === '!=') {
      const eq = rhs === 'true' ? v === true : rhs === 'false' ? !truthy(v) : String(v ?? '') === rhs;
      return op === '=' ? eq : !eq;
    }
    const n = Number(v ?? 0);
    const r = Number(rhs);
    if (!Number.isFinite(n) || !Number.isFinite(r)) return false;
    return op === '<' ? n < r : op === '<=' ? n <= r : op === '>' ? n > r : n >= r;
  }
  if (/^[A-Za-z_][\w.]*$/.test(a)) return truthy(flags[a]);
  // Описание словами («Голос враждебен») — условие движку не понятно: считаем ложным.
  return false;
}

/** Выражение над флагами: условия через AND/OR (AND связывает сильнее). Непонятное — ложь. */
export function evalFlagExpr(expr: string, flags: Flags): boolean {
  return expr.split(/\s+OR\s+/i).some((part) => part.split(/\s+AND\s+/i).every((atom) => evalAtom(atom, flags)));
}

/** Подходит ли подсказка `locations` группы к названию локации («везде» — к любой). */
export function groupFitsLocation(g: Pick<SpawnGroupDef, 'locations'>, name: string): boolean {
  if (!g.locations?.length) return true;
  const n = name.toLowerCase();
  return g.locations.some((hint) => {
    const h = hint.toLowerCase().replace(/\s*\(.*\)\s*/g, '').replace(/[«»"]/g, '').trim();
    if (h.startsWith('везде')) return true;
    const plain = n.replace(/[«»"]/g, '');
    return h.length > 0 && (plain.includes(h) || h.includes(plain));
  });
}

export interface ZoneSpawnContext {
  /** Зона главы локации (zone_chN). zone_ch1 и нет зоны — старые таблицы по опасности. */
  zoneId?: string;
  /** Русское название локации — для подсказок `locations`. */
  locationName?: string;
  flags?: Flags;
}

/** Состав с поправкой `more` по флагам. */
function moreMembers(m: SpawnMember, flags: Flags): SpawnMember {
  if (!m.more || !evalFlagExpr(m.more.when, flags)) return m;
  const c = m.count ?? { min: 1, max: 1 };
  return { ...m, count: { min: c.min + m.more.add, max: c.max + m.more.add } };
}

/**
 * Таблица спавна для локации зоны главы или undefined (тогда — старые `tables`). Группы фильтруются
 * по requiresFlags/peacefulWhen; boostFlags удваивает вес, `more` у врага добавляет бойцов. Если подсказкам `locations` отвечает хотя бы
 * одна группа — берутся только такие, иначе все доступные (процедурные локации зоны).
 */
export function zoneSpawnTable(ctx: ZoneSpawnContext, base: SpawnTable = defaultSpawnTable(), zones: ZoneSpawnTable[] = defaultZoneTables()): SpawnTable | undefined {
  if (!ctx.zoneId || ctx.zoneId === 'zone_ch1') return undefined;
  const table = zones.find((t) => t.zones.includes(ctx.zoneId!));
  if (!table) return undefined;
  const flags = ctx.flags ?? {};
  const open = table.entries
    .filter((e) => (!e.requiresFlags || evalFlagExpr(e.requiresFlags, flags)) && !(e.peacefulWhen && evalFlagExpr(e.peacefulWhen, flags)))
    .map((e) => (e.boostFlags && evalFlagExpr(e.boostFlags, flags) ? { ...e, weight: (e.weight ?? 1) * 2 } : e))
    .map((e) => (e.members.some((m) => m.more) ? { ...e, members: e.members.map((m) => moreMembers(m, flags)) } : e));
  const name = ctx.locationName ?? '';
  const named = name ? open.filter((e) => e.locations?.length && groupFitsLocation(e, name)) : [];
  const entries = (named.length ? named : open).map((e) => ({ ...e, minDanger: undefined, maxDanger: undefined }));
  return { groups: base.groups, entries };
}

let defaultZones: ZoneSpawnTable[] | undefined;
export function defaultZoneTables(): ZoneSpawnTable[] {
  defaultZones ??= parseZoneTables(Object.values(spawnFiles)[0]);
  return defaultZones;
}

let defaultTable: SpawnTable | undefined;
export function defaultSpawnTable(): SpawnTable {
  if (!defaultTable) {
    const raw = Object.values(spawnFiles)[0];
    defaultTable = parseSpawnTable(raw);
  }
  return defaultTable;
}

const cheb = (a: Point, b: Point): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/** Клетки, достижимые от входа (8 направлений, без срезания углов). */
function reachable(map: MapData): Uint8Array {
  const seen = new Uint8Array(map.width * map.height);
  const queue: number[] = [];
  const start = map.entrance;
  if (!isWalkable(map, start.x, start.y)) return seen;
  seen[idx(map, start.x, start.y)] = 1;
  queue.push(idx(map, start.x, start.y));
  for (let h = 0; h < queue.length; h++) {
    const i = queue[h]!;
    const x = i % map.width;
    const y = (i - x) / map.width;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (!isWalkable(map, nx, ny)) continue;
        if (dx && dy && (!isWalkable(map, nx, y) || !isWalkable(map, x, ny))) continue;
        const j = idx(map, nx, ny);
        if (seen[j]) continue;
        seen[j] = 1;
        queue.push(j);
      }
    }
  }
  return seen;
}

function pickGroup(rng: Rng, entries: SpawnGroupDef[]): SpawnGroupDef | undefined {
  const total = entries.reduce((s, e) => s + (e.weight ?? 1), 0);
  if (total <= 0) return undefined;
  let r = rng.next() * total;
  for (const e of entries) {
    r -= e.weight ?? 1;
    if (r < 0) return e;
  }
  return entries[entries.length - 1];
}

/**
 * Враги локации. `danger` 0..10, `seed` — обычно сид карты.
 * groupId — `<id группы>#<номер>`, уникален в пределах локации.
 */
export function locationSpawns(map: MapData, danger: number, seed: number, table: SpawnTable = defaultSpawnTable()): EnemySpawn[] {
  const d = Math.max(0, Math.min(10, danger));
  const entries = table.entries.filter((e) => (e.minDanger ?? 0) <= d && d <= (e.maxDanger ?? 10) && groupFitsKind(e, map.kind));
  if (entries.length === 0) return [];
  const rng = new Rng(hashSeed(seed, 'spawn', d));
  const cfg = table.groups ?? { base: 1, perDanger: 0.5, max: 7 };
  const want = Math.min(cfg.max ?? 8, Math.max(0, Math.round(cfg.base + cfg.perDanger * d) + rng.int(-1, 1)));

  const ok = reachable(map);
  const candidates: Point[] = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (ok[idx(map, x, y)] && cheb({ x, y }, map.entrance) >= MIN_ENTRANCE_DIST) candidates.push({ x, y });
    }
  }

  const occupied = new Set<number>();
  const centers: Point[] = [];
  const out: EnemySpawn[] = [];
  for (let g = 0; g < want && candidates.length > 0; g++) {
    let center: Point | undefined;
    for (let tries = 0; tries < 40; tries++) {
      const c = rng.pick(candidates);
      if (centers.every((o) => cheb(o, c) >= MIN_GROUP_GAP)) {
        center = c;
        break;
      }
    }
    if (!center) break;
    centers.push(center);
    const def = pickGroup(rng, entries);
    if (!def) break;
    const groupId = `${def.id}#${g}`;
    // Свободные клетки вокруг центра, ближние первыми (порядок перемешан детерминированно).
    const near: Point[] = [];
    for (let dy = -GROUP_RADIUS; dy <= GROUP_RADIUS; dy++) {
      for (let dx = -GROUP_RADIUS; dx <= GROUP_RADIUS; dx++) {
        const p = { x: center.x + dx, y: center.y + dy };
        if (p.x < 0 || p.y < 0 || p.x >= map.width || p.y >= map.height) continue;
        if (!ok[idx(map, p.x, p.y)] || cheb(p, map.entrance) < MIN_ENTRANCE_DIST) continue;
        near.push(p);
      }
    }
    const keyed = near.map((p) => ({ p, k: cheb(p, center) + rng.next() }));
    keyed.sort((a, b) => a.k - b.k);
    let slot = 0;
    for (const m of def.members) {
      const n = m.count ? rng.int(m.count.min, m.count.max) : 1;
      for (let k = 0; k < n; k++) {
        while (slot < keyed.length && occupied.has(idx(map, keyed[slot]!.p.x, keyed[slot]!.p.y))) slot++;
        const cell = keyed[slot];
        if (!cell) break;
        occupied.add(idx(map, cell.p.x, cell.p.y));
        out.push({ enemyDefId: m.enemy, pos: { ...cell.p }, groupId });
        slot++;
      }
    }
  }
  return out;
}
