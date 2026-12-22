/**
 * Генератор глобальной карты (spec 4.1, 4.2; docs/story/chapters.md §7.3, §8). Чистый TS, без Phaser,
 * детерминированно от сида.
 *
 * Сетка 96×64 разбита на зоны глав (content/world/zones.json, src/world/zones.ts). Биомы клеток —
 * по шуму из набора биомов зоны (горы — по высоте, непроходимы), опасность — из `danger` зоны: растёт
 * от ближнего к старту края зоны к дальнему. Стартовая зона `zone_ch1` (юго-запад) устроена как прежний
 * мир 24×16: старт, хаб «Колодец», сюжетные локации акта 1 и процедурные вокруг. Остальные зоны получают
 * свои сюжетные локации (`storyLocations`) и `proceduralLocations` процедурных внутри прямоугольника.
 *
 * Достижимость ступенчатая: всё, что есть в зонах глав 1..N, достижимо от старта, не заходя в зоны
 * глав старше N (закрытые зоны непроходимы, src/world/zoneState.ts). Недостижимые карманы соединяются
 * перевалами через горы.
 *
 * Старые миры 24×16 встраиваются в zone_ch1 (`embedLegacyWorld`).
 */
import { createNoise2D, type NoiseFunction2D } from 'simplex-noise';
import { hashSeed, Rng } from '../core/rng';
import type { Biome, LocationDef, WorldCell, WorldMap } from '../model/gameState';
import type { LocationKind } from '../worldgen/types';
import { PRESETS } from '../worldgen/presets';
import { cellIndex, isPassable, neighbors, revealAround } from './grid';
import { loadHandmade } from '../maps/handmade';
import { HUB_DIST, HUB_ID, HUB_MAP, HUB_NAME, HUB_SIZE, RESERVED_NAMES, STORY_LOCATIONS } from './story';
import { FIRST_ZONE_ID, getZone, inRect, ZONE_MAP_H, ZONE_MAP_W, ZONES, zoneAtCell, zoneRect, type ZoneRect } from './zones';

export const WORLD_W = ZONE_MAP_W;
export const WORLD_H = ZONE_MAP_H;
/** Прямоугольник стартовой зоны. */
export const CH1_RECT: ZoneRect = getZone(FIRST_ZONE_ID)!.rect!;
/** Сколько процедурных локаций в стартовой зоне (не считая старта, хаба и сюжетных). */
export const MIN_LOCATIONS = 12;
export const MAX_LOCATIONS = 18;
export const START_ID = 'start';

/** Стартовая клетка: юго-западный угол стартовой зоны, чуть отступив от края. */
export const START_POS = { x: CH1_RECT.x + 2, y: CH1_RECT.y + CH1_RECT.h - 3 } as const;

/** Размер мира до зон (M1–M7). */
export const LEGACY_W = 24;
export const LEGACY_H = 16;

/** Размеры локальных карт по типу локации. */
export const KIND_SIZE: Record<LocationKind, { w: number; h: number }> = {
  wasteland: { w: 64, h: 64 },
  ruins: { w: 64, h: 64 },
  bunker: { w: 40, h: 40 },
  cave: { w: 48, h: 48 },
  camp: { w: 48, h: 48 },
};

/** Названия по типу локации; берутся без повторов, при нехватке — с номером. */
export const NAMES: Record<LocationKind, readonly string[]> = {
  wasteland: [
    'Заправка Пыль-7',
    'Кладбище машин',
    'Перекрёсток Висельника',
    'Солончак Белая Соль',
    'Мотель «Закат»',
    'Разбитая трасса М-4',
    'Стоянка дальнобоев',
    'Поле Ржавых Опор',
    'Свалка Ржавая Гора',
    'Сухое озеро',
    'Пустошь Трёх Столбов',
    'Карьер Глотка',
    'Высохший канал',
    'Пыльный брод',
    'Обочина Мертвеца',
    'Пустырь у вышки ЛЭП',
  ],
  ruins: [
    'Руины Нового Оскола',
    'Мёртвый квартал',
    'Руины Заречья',
    'Развалины химзавода',
    'Руины Старого вокзала',
    'Город-призрак Северск',
    'Руины элеватора',
    'Развалины депо',
    'Руины Сосновки',
    'Развалины автобазы',
    'Обгорелый посёлок',
    'Руины Почтамта',
    'Развалины котельной',
    'Мёртвый микрорайон',
  ],
  bunker: [
    'Бункер Сигнал',
    'Убежище-12',
    'Объект «Кедр»',
    'Бункер Глубина',
    'Пост ГО-3',
    'Шахта «Сокол»',
    'Объект «Ольха»',
    'Убежище-40',
    'Склад ГО-7',
    'Бункер Полынь',
    'Узел связи «Тополь»',
  ],
  cave: [
    'Овраг Костей',
    'Пещера Шёпота',
    'Каньон Ржавый Зуб',
    'Грот Слепых',
    'Ущелье Ветров',
    'Нора Падальщиков',
    'Провал Сухой',
    'Пещера Капели',
    'Старая штольня',
    'Расселина Эха',
    'Логово Крыс',
  ],
  camp: [
    'Лагерь Последний Приют',
    'Стоянка Кочевников',
    'Форт Колючка',
    'Рынок у Моста',
    'Лагерь Отшельника',
    'Застава Рубеж',
    'Стан Бродяг',
    'Лагерь Старателей',
    'Хутор Пыльный',
    'Стоянка у Цистерны',
    'Застава Шлак',
  ],
};

export const START_NAME = 'Пустошь у Колодца';

/** Многооктавный шум в [-1, 1]. */
function fbm(noise: NoiseFunction2D, x: number, y: number, octaves = 3): number {
  let sum = 0;
  let amp = 1;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += noise(x * freq, y * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

const chebyshev = (ax: number, ay: number, bx: number, by: number): number => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

/** Порог высоты для гор по умолчанию: естественные хребты в любой зоне. */
const DEFAULT_MOUNTAIN_CUT = 0.42;
/** Порог шума пятна вторичного биома. */
const PATCH_CUT = 0.22;

/** Глава зоны клетки (0 — резерв вне зон: пустошь за «стеной гор», закрыта до глав 11+). */
export function chapterGrid(w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = zoneAtCell(x, y)?.chapter ?? 0;
  return out;
}

/** Клетка резерва граничит с зоной главы (8 направлений). */
function touchesZone(x: number, y: number): boolean {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < WORLD_W && ny < WORLD_H && zoneAtCell(nx, ny)) return true;
    }
  }
  return false;
}

/** Точка отсчёта связности и расстояний: локация старта (в старом мире она сдвинута), иначе START_POS. */
function originOf(world: Pick<WorldMap, 'locations'>): { x: number; y: number } {
  const s = world.locations[START_ID];
  return s ? { x: s.wx, y: s.wy } : START_POS;
}

/** Биомы клеток всей карты по зонам. */
function biomesFor(seed: number): Biome[] {
  const rng = new Rng(hashSeed(seed, 'world-noise'));
  const elev = createNoise2D(() => rng.next());
  const patches = [0, 1, 2, 3].map(() => createNoise2D(() => rng.next()));
  const out: Biome[] = [];
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      const zone = zoneAtCell(x, y);
      const list = zone?.biomes ?? ['wasteland'];
      const flat = list.filter((b) => b !== 'mountains');
      const cut = list.includes('mountains') ? (zone?.mountainCut ?? DEFAULT_MOUNTAIN_CUT) : DEFAULT_MOUNTAIN_CUT;
      const nearStart = chebyshev(x, y, START_POS.x, START_POS.y);
      if (!zone && touchesZone(x, y)) {
        // «стена гор» по краю резерва
        out.push('mountains');
        continue;
      }
      const e = fbm(elev, x * 0.13, y * 0.13);
      let b: Biome = flat[0] ?? 'wasteland';
      for (let k = 1; k < flat.length; k++) {
        const n = patches[(k - 1) % patches.length]!;
        if (fbm(n, x * (0.11 + k * 0.03) + k * 37, y * (0.11 + k * 0.03)) > PATCH_CUT) b = flat[k]!;
      }
      if (nearStart === 0) b = 'wasteland';
      else if (nearStart <= 2) b = b === 'ruins' ? 'ruins' : 'wasteland';
      else if (e > cut) b = 'mountains';
      out.push(b);
    }
  }
  return out;
}

/** Расстояние от старта — ось роста опасности. */
const distStart = (x: number, y: number): number => Math.hypot(x - START_POS.x, y - START_POS.y);

/** Ближнее и дальнее расстояние от старта до клеток зоны. */
const ZONE_SPAN = new Map<string, { near: number; far: number }>();
for (const z of ZONES) {
  if (!z.rect) continue;
  let near = Infinity;
  let far = 0;
  for (let y = z.rect.y; y < z.rect.y + z.rect.h; y++) {
    for (let x = z.rect.x; x < z.rect.x + z.rect.w; x++) {
      const d = distStart(x, y);
      near = Math.min(near, d);
      far = Math.max(far, d);
    }
  }
  ZONE_SPAN.set(z.id, { near, far });
}

/**
 * Опасность клетки: из `danger` зоны, от min у ближнего к старту края до max у дальнего — полосами
 * по `dangerStep` клеток (по умолчанию полосы поровну на всю зону).
 */
export function dangerAt(x: number, y: number): number {
  const z = zoneAtCell(x, y);
  if (!z) return 5;
  const span = ZONE_SPAN.get(z.id)!;
  const bands = z.danger.max - z.danger.min + 1;
  const step = z.dangerStep ?? Math.max(1e-6, (span.far - span.near) / bands);
  const band = Math.floor((distStart(x, y) - span.near) / step);
  return Math.max(0, Math.min(10, z.danger.min + Math.min(bands - 1, Math.max(0, band))));
}

/**
 * Клетки, достижимые от (sx, sy) по проходимым (не горы), 8 направлений. `allowed` — маска клеток,
 * по которым можно идти (нет — все).
 */
export function reachableFrom(
  world: Pick<WorldMap, 'width' | 'height' | 'cells'>,
  sx: number,
  sy: number,
  allowed?: Uint8Array,
): Uint8Array {
  const seen = new Uint8Array(world.width * world.height);
  const start = cellIndex(world, sx, sy);
  if (!isPassable(world, sx, sy) || (allowed && !allowed[start])) return seen;
  seen[start] = 1;
  const queue = [start];
  while (queue.length) {
    const i = queue.pop()!;
    const x = i % world.width;
    const y = (i - x) / world.width;
    for (const n of neighbors(world, x, y)) {
      const j = cellIndex(world, n.x, n.y);
      if (seen[j] || (allowed && !allowed[j])) continue;
      seen[j] = 1;
      queue.push(j);
    }
  }
  return seen;
}

/**
 * Недостижимые проходимые карманы (в пределах `allowed`) соединяются с областью старта: путь
 * прорубается через горы (кратчайший по 4 направлениям, только по разрешённым клеткам).
 */
function connectPockets(world: WorldMap, allowed?: Uint8Array): void {
  const n = world.cells.length;
  for (let guard = 0; guard < 400; guard++) {
    const o = originOf(world);
    const seen = reachableFrom(world, o.x, o.y, allowed);
    let pocket = -1;
    for (let i = 0; i < n; i++) {
      if (!seen[i] && world.cells[i]!.biome !== 'mountains' && (!allowed || allowed[i])) {
        pocket = i;
        break;
      }
    }
    if (pocket < 0) return;
    const prev = new Int32Array(n).fill(-1);
    const visited = new Uint8Array(n);
    visited[pocket] = 1;
    const queue = [pocket];
    let hit = -1;
    for (let qi = 0; qi < queue.length && hit < 0; qi++) {
      const i = queue[qi]!;
      const x = i % world.width;
      const y = (i - x) / world.width;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= world.width || ny >= world.height) continue;
        const j = cellIndex(world, nx, ny);
        if (visited[j] || (allowed && !allowed[j])) continue;
        visited[j] = 1;
        prev[j] = i;
        if (seen[j]) {
          hit = j;
          break;
        }
        queue.push(j);
      }
    }
    if (hit < 0) {
      // Карман не соединить (не должно случаться): засыпаем его, чтобы не мешал.
      world.cells[pocket]!.biome = 'mountains';
      continue;
    }
    for (let i = prev[hit]!; i >= 0 && i !== pocket; i = prev[i]!) {
      const cell = world.cells[i]!;
      if (cell.biome === 'mountains') cell.biome = 'wasteland';
    }
  }
}

/** Маска клеток зон с главой ≤ n (по ним можно идти, пока открыты главы 1..n). */
export function chapterMask(chapters: Uint8Array, n: number): Uint8Array {
  const out = new Uint8Array(chapters.length);
  for (let i = 0; i < chapters.length; i++) out[i] = chapters[i]! > 0 && chapters[i]! <= n ? 1 : 0;
  return out;
}

/** Ступенчатая связность: для каждой главы N всё проходимое в зонах 1..N достижимо в их пределах. */
function connectByChapters(world: WorldMap): void {
  const chapters = chapterGrid(world.width, world.height);
  for (const z of ZONES) {
    if (!z.rect) continue;
    connectPockets(world, chapterMask(chapters, z.chapter));
  }
}

/** Тип локации по биому клетки и соседству с горами. */
function kindFor(rng: Rng, biome: Biome, nearMountains: boolean): LocationKind {
  if (nearMountains && rng.chance(0.6)) return 'cave';
  switch (biome) {
    case 'ruins':
      return rng.chance(0.75) ? 'ruins' : 'bunker';
    case 'radiation':
      return rng.pick(['bunker', 'ruins', 'cave'] as const);
    case 'swamp':
      return rng.pick(['camp', 'wasteland', 'cave'] as const);
    default:
      return rng.pick(['wasteland', 'wasteland', 'camp', 'cave', 'bunker'] as const);
  }
}

function nearMountains(world: WorldMap, x: number, y: number): boolean {
  for (let k = 0; k < 9; k++) {
    const nx = x + (k % 3) - 1;
    const ny = y + Math.floor(k / 3) - 1;
    if (nx >= 0 && ny >= 0 && nx < world.width && ny < world.height && world.cells[cellIndex(world, nx, ny)]!.biome === 'mountains') return true;
  }
  return false;
}

/** Выдача процедурных названий без повторов (порядок — свой для каждого мира). */
function nameSource(rng: Rng, taken: ReadonlySet<string> = new Set()): (kind: LocationKind) => string {
  const names = new Map<LocationKind, string[]>();
  for (const kind of Object.keys(NAMES) as LocationKind[]) {
    const arr = NAMES[kind].filter((n) => !RESERVED_NAMES.has(n));
    for (let i = arr.length - 1; i > 0; i--) {
      const j = rng.int(0, i);
      [arr[i], arr[j]] = [arr[j]!, arr[i]!];
    }
    names.set(kind, arr);
  }
  const used = new Map<LocationKind, number>();
  return (kind) => {
    const list = names.get(kind)!;
    for (;;) {
      const n = used.get(kind) ?? 0;
      used.set(kind, n + 1);
      const name = n < list.length ? list[n]! : `${list[n % list.length]!} ${Math.floor(n / list.length) + 1}`;
      if (!taken.has(name)) return name;
    }
  };
}

function makeLocation(seed: number, id: string, x: number, y: number, kind: LocationKind, name: string, danger: number): LocationDef {
  const size = KIND_SIZE[kind];
  return {
    id,
    name,
    wx: x,
    wy: y,
    kind,
    width: size.w,
    height: size.h,
    danger,
    seed: hashSeed(seed, 'location', id),
    discovered: false,
    visited: false,
  };
}

function putLocation(world: WorldMap, def: LocationDef): LocationDef {
  world.locations[def.id] = def;
  world.cells[cellIndex(world, def.wx, def.wy)]!.locationId = def.id;
  return def;
}

/** Рельеф и опасность всей карты 96×64 со ступенчатой связностью. */
function buildTerrain(seed: number): WorldMap {
  const biomes = biomesFor(seed);
  const cells: WorldCell[] = biomes.map((biome, i) => {
    const x = i % WORLD_W;
    const y = (i - x) / WORLD_W;
    return { biome, danger: dangerAt(x, y), revealed: false };
  });
  const world: WorldMap = { width: WORLD_W, height: WORLD_H, cells, locations: {}, px: START_POS.x, py: START_POS.y };
  connectByChapters(world);
  world.cells[cellIndex(world, START_POS.x, START_POS.y)]!.danger = 1;
  return world;
}

/** Глобальная карта по сиду мира. */
export function generateWorld(seed: number): WorldMap {
  const rng = new Rng(hashSeed(seed, 'world'));
  const world = buildTerrain(seed);
  const nameFor = nameSource(rng);
  const ch1 = (x: number, y: number): boolean => inRect(CH1_RECT, x, y);

  const start = putLocation(world, makeLocation(seed, START_ID, START_POS.x, START_POS.y, 'wasteland', START_NAME, 1));
  start.discovered = true;

  // Кандидаты — достижимые клетки стартовой зоны, перемешанные; ставим с минимальным расстоянием 3 (при нехватке — 2).
  const chapters = chapterGrid(world.width, world.height);
  const reach = reachableFrom(world, START_POS.x, START_POS.y, chapterMask(chapters, 1));
  const candidates: { x: number; y: number }[] = [];
  for (let y = CH1_RECT.y; y < CH1_RECT.y + CH1_RECT.h; y++) {
    for (let x = CH1_RECT.x; x < CH1_RECT.x + CH1_RECT.w; x++) if (reach[cellIndex(world, x, y)]) candidates.push({ x, y });
  }
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [candidates[i], candidates[j]] = [candidates[j]!, candidates[i]!];
  }
  const target = rng.int(MIN_LOCATIONS, MAX_LOCATIONS) - 1;
  const placed: { x: number; y: number }[] = [{ ...START_POS }];

  // Хаб и сюжетные локации акта 1 — до процедурных, чтобы те держали дистанцию от них.
  const story = placeStoryLocations(world, candidates.filter((c) => ch1(c.x, c.y)), placed, rng);
  const hub = putLocation(world, makeLocation(seed, HUB_ID, story.hub.x, story.hub.y, 'camp', HUB_NAME, 1));
  hub.width = HUB_SIZE.w;
  hub.height = HUB_SIZE.h;
  hub.handmadeMap = HUB_MAP;
  hub.story = true;
  hub.discovered = true;
  world.cells[cellIndex(world, hub.wx, hub.wy)]!.danger = 1;
  STORY_LOCATIONS.forEach((spec, i) => {
    const p = story.locations[i]!;
    putLocation(world, makeLocation(seed, spec.id, p.x, p.y, spec.kind, spec.name, spec.danger)).story = true;
  });
  const procedural = placed.length;

  for (const gap of [3, 2]) {
    for (const c of candidates) {
      if (placed.length - procedural >= target) break;
      if (placed.some((p) => chebyshev(p.x, p.y, c.x, c.y) < gap)) continue;
      placed.push(c);
    }
  }

  const defs: LocationDef[] = [];
  placed.slice(procedural).forEach((p, n) => {
    const cell = world.cells[cellIndex(world, p.x, p.y)]!;
    const kind = kindFor(rng, cell.biome, nearMountains(world, p.x, p.y));
    defs.push(putLocation(world, makeLocation(seed, `loc${n + 1}`, p.x, p.y, kind, '', cell.danger)));
  });

  // Все типы должны встретиться: недостающие — у самых частых.
  const kinds: LocationKind[] = ['wasteland', 'ruins', 'bunker', 'cave', 'camp'];
  for (const kind of kinds) {
    if (defs.some((d) => d.kind === kind)) continue;
    const counts = new Map<LocationKind, number>();
    for (const d of defs) counts.set(d.kind, (counts.get(d.kind) ?? 0) + 1);
    const donor = defs.filter((d) => (counts.get(d.kind) ?? 0) > 1).at(-1);
    if (!donor) break;
    donor.kind = kind;
    donor.width = KIND_SIZE[kind].w;
    donor.height = KIND_SIZE[kind].h;
  }
  for (const d of defs) d.name = nameFor(d.kind);

  // Старт открыт с окрестностями; хаб и 1–2 ближайшие локации известны заранее (слухи, карта наставника).
  revealAround(world, START_POS.x, START_POS.y, 1);
  world.cells[cellIndex(world, hub.wx, hub.wy)]!.revealed = true;
  const nearest = [...defs].sort(
    (a, b) => Math.hypot(a.wx - START_POS.x, a.wy - START_POS.y) - Math.hypot(b.wx - START_POS.x, b.wy - START_POS.y),
  );
  const known = rng.int(1, 2);
  for (const d of nearest.slice(0, known)) {
    d.discovered = true;
    world.cells[cellIndex(world, d.wx, d.wy)]!.revealed = true;
  }

  placeZoneLocations(world, seed, nameFor);
  return world;
}

/**
 * Локации зон глав 2–10 (и слоя гл. 8 внутри zone_ch1): сюжетные и процедурные внутри прямоугольника,
 * на клетках, достижимых от старта через зоны глав ≤ N. Входные (`revealedOnUnlock`) — ближе к уже
 * открытой части мира, остальные — глубже. Локации, которые уже есть в мире, не трогаются.
 */
function placeZoneLocations(world: WorldMap, seed: number, nameFor: (kind: LocationKind) => string): string[] {
  const chapters = chapterGrid(world.width, world.height);
  const added: string[] = [];
  const all = Object.values(world.locations).filter((l) => !l.id.includes(':'));
  const placed = all.map((l) => ({ x: l.wx, y: l.wy }));
  for (const z of ZONES) {
    if (z.id === FIRST_ZONE_ID) continue;
    const rng = new Rng(hashSeed(seed, 'zone', z.id));
    const rect = zoneRect(z);
    const dist = bfsDistance(world, chapterMask(chapters, z.chapter));
    const cands: { x: number; y: number; d: number }[] = [];
    for (let y = rect.y; y < rect.y + rect.h; y++) {
      for (let x = rect.x; x < rect.x + rect.w; x++) {
        const i = cellIndex(world, x, y);
        if (dist[i]! < 0 || world.cells[i]!.locationId) continue;
        if (x === START_POS.x && y === START_POS.y) continue;
        cands.push({ x, y, d: dist[i]! });
      }
    }
    if (cands.length === 0) continue;
    // перемешать, затем устойчиво отсортировать по расстоянию: равные — в случайном порядке
    for (let i = cands.length - 1; i > 0; i--) {
      const j = rng.int(0, i);
      [cands[i], cands[j]] = [cands[j]!, cands[i]!];
    }
    cands.sort((a, b) => a.d - b.d);
    const near = cands.slice(0, Math.max(1, Math.ceil(cands.length * 0.35)));
    const far = cands.slice(Math.floor(cands.length * 0.35));
    // в слое гл. 8 держимся подальше от старых локаций zone_ch1 только на 1 клетку
    const gaps = z.rect ? [3, 2, 1] : [2, 1];
    const pick = (pool: readonly { x: number; y: number }[]): { x: number; y: number } | undefined => {
      for (const gap of gaps) {
        const ok = pool.filter((c) => !world.cells[cellIndex(world, c.x, c.y)]!.locationId && placed.every((p) => chebyshev(p.x, p.y, c.x, c.y) >= gap));
        if (ok.length) return ok[rng.int(0, ok.length - 1)]!;
      }
      return undefined;
    };
    for (const spec of z.storyLocations) {
      if (world.locations[spec.id]) continue;
      const c = pick(spec.revealedOnUnlock ? near : far) ?? pick(cands);
      if (!c) throw new Error(`Нет места для ${spec.id}`);
      placed.push(c);
      const def = makeLocation(seed, spec.id, c.x, c.y, spec.kind, spec.name, spec.danger);
      def.story = true;
      if (spec.handmadeMap) useHandmade(def, spec.handmadeMap);
      if (spec.preset) {
        def.preset = spec.preset;
        const size = PRESETS[spec.preset].size;
        if (size) {
          def.width = size.w;
          def.height = size.h;
        }
      }
      putLocation(world, def);
      added.push(spec.id);
    }
    let n = 0;
    for (const gap of [3, 2]) {
      for (const c of cands) {
        if (n >= z.proceduralLocations) break;
        const id = `${z.id}_loc${n + 1}`;
        if (world.locations[id]) {
          n++;
          continue;
        }
        if (world.cells[cellIndex(world, c.x, c.y)]!.locationId) continue;
        if (placed.some((p) => chebyshev(p.x, p.y, c.x, c.y) < gap)) continue;
        placed.push(c);
        const cell = world.cells[cellIndex(world, c.x, c.y)]!;
        const kind = kindFor(rng, cell.biome, nearMountains(world, c.x, c.y));
        putLocation(world, makeLocation(seed, id, c.x, c.y, kind, nameFor(kind), cell.danger));
        added.push(id);
        n++;
      }
    }
  }
  return added;
}

/** Расстояние в шагах от старта по разрешённым проходимым клеткам (−1 — недостижимо). */
function bfsDistance(world: WorldMap, allowed: Uint8Array): Int32Array {
  const dist = new Int32Array(world.cells.length).fill(-1);
  const o = originOf(world);
  const s = cellIndex(world, o.x, o.y);
  if (!allowed[s] || !isPassable(world, o.x, o.y)) return dist;
  dist[s] = 0;
  const queue = [s];
  for (let qi = 0; qi < queue.length; qi++) {
    const i = queue[qi]!;
    const x = i % world.width;
    const y = (i - x) / world.width;
    for (const nb of neighbors(world, x, y)) {
      const j = cellIndex(world, nb.x, nb.y);
      if (dist[j]! >= 0 || !allowed[j]) continue;
      dist[j] = dist[i]! + 1;
      queue.push(j);
    }
  }
  return dist;
}

/**
 * Клетки хаба и сюжетных локаций: хаб — в HUB_DIST от старта, сюжетные — в своём кольце расстояний,
 * не ближе 3 (при нехватке 2, затем 1) к уже поставленным. Если кольцо пусто, оно расширяется.
 * Кандидаты — достижимые клетки в перемешанном порядке; выбранные добавляются в `placed`.
 */
function placeStoryLocations(
  world: WorldMap,
  candidates: readonly { x: number; y: number }[],
  placed: { x: number; y: number }[],
  rng: Rng,
): { hub: { x: number; y: number }; locations: { x: number; y: number }[] } {
  const o = originOf(world);
  const pick = (min: number, max: number, preferWaste: boolean): { x: number; y: number } => {
    for (let grow = 0; grow < WORLD_W; grow++) {
      for (const gap of [3, 2, 1]) {
        const ok = candidates.filter((c) => {
          const d = chebyshev(c.x, c.y, o.x, o.y);
          if (d < Math.max(1, min - grow) || d > max + grow) return false;
          return placed.every((p) => chebyshev(p.x, p.y, c.x, c.y) >= gap);
        });
        if (ok.length === 0) continue;
        const waste = preferWaste ? ok.filter((c) => world.cells[cellIndex(world, c.x, c.y)]!.biome === 'wasteland') : [];
        const list = waste.length > 0 ? waste : ok;
        const c = list[rng.int(0, list.length - 1)]!;
        placed.push(c);
        return c;
      }
    }
    throw new Error('Нет места для сюжетной локации');
  };
  const hub = pick(HUB_DIST.min, HUB_DIST.max, true);
  const locations = STORY_LOCATIONS.map((s) => pick(s.dist.min, s.dist.max, false));
  return { hub, locations };
}

/**
 * Дописать в мир старого сохранения (до M6) хаб «Колодец» и сюжетные локации акта 1, если их нет,
 * а в мир 96×64 — недостающие локации зон глав. Детерминированно от сида мира; существующие локации
 * не трогает. Возвращает id добавленных.
 */
export function upgradeWorld(world: WorldMap, seed: number): string[] {
  const added: string[] = [];
  const missingHub = !world.locations[HUB_ID];
  const missingStory = STORY_LOCATIONS.filter((s) => !world.locations[s.id]);
  if (missingHub || missingStory.length > 0) {
    const rng = new Rng(hashSeed(seed, 'world-upgrade-m6'));
    const zoned = world.width === WORLD_W && world.height === WORLD_H;
    const allowed = zoned ? chapterMask(chapterGrid(world.width, world.height), 1) : undefined;
    const o = originOf(world);
    const reach = reachableFrom(world, o.x, o.y, allowed);
    const candidates: { x: number; y: number }[] = [];
    for (let y = 0; y < world.height; y++) {
      for (let x = 0; x < world.width; x++) {
        const i = cellIndex(world, x, y);
        if (reach[i] && !world.cells[i]!.locationId) candidates.push({ x, y });
      }
    }
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = rng.int(0, i);
      [candidates[i], candidates[j]] = [candidates[j]!, candidates[i]!];
    }
    const placed = Object.values(world.locations).map((l) => ({ x: l.wx, y: l.wy }));
    const story = placeStoryLocations(world, candidates, placed, rng);
    const add = (id: string, p: { x: number; y: number }, kind: LocationKind, name: string, danger: number): LocationDef => {
      const def = makeLocation(seed, id, p.x, p.y, kind, name, danger);
      def.story = true;
      return putLocation(world, def);
    };
    if (missingHub) {
      const hub = add(HUB_ID, story.hub, 'camp', HUB_NAME, 1);
      hub.width = HUB_SIZE.w;
      hub.height = HUB_SIZE.h;
      hub.handmadeMap = HUB_MAP;
      hub.discovered = true;
      const cell = world.cells[cellIndex(world, hub.wx, hub.wy)]!;
      cell.danger = 1;
      cell.revealed = true;
      added.push(HUB_ID);
    }
    STORY_LOCATIONS.forEach((spec, i) => {
      if (world.locations[spec.id]) return;
      add(spec.id, story.locations[i]!, spec.kind, spec.name, spec.danger);
      added.push(spec.id);
    });
  }
  // Ручная карта появилась позже мира: ставим её, пока игрок в локации не был.
  for (const z of ZONES)
    for (const s of z.storyLocations) {
      const def = world.locations[s.id];
      if (s.handmadeMap && def && !def.handmadeMap && !def.visited) useHandmade(def, s.handmadeMap);
    }
  if (world.width === WORLD_W && world.height === WORLD_H && missingZoneLocations(world)) {
    const taken = new Set(Object.values(world.locations).map((l) => l.name));
    added.push(...placeZoneLocations(world, seed, nameSource(new Rng(hashSeed(seed, 'world-upgrade-zones')), taken)));
  }
  return added;
}

/** Локация главы на ручной карте: размер — из файла карты. */
function useHandmade(def: LocationDef, id: string): void {
  const { map } = loadHandmade(id);
  def.handmadeMap = id;
  def.width = map.width;
  def.height = map.height;
}

function missingZoneLocations(world: WorldMap): boolean {
  return ZONES.some((z) => z.storyLocations.some((l) => !world.locations[l.id]));
}

/** Мир сохранён до зон (меньше 96×64) — его надо встроить в zone_ch1. */
export function isLegacyWorld(world: Pick<WorldMap, 'width' | 'height'>): boolean {
  return world.width > 1 && (world.width !== WORLD_W || world.height !== WORLD_H) && world.width <= CH1_RECT.w && world.height <= CH1_RECT.h;
}

/**
 * Сдвиг старого мира в новом: в северо-западный угол zone_ch1, то есть (0, +44) по chapters.md §7.3.
 * Старый старт (2, 13) ложится на (2, 57); новые игры стартуют в START_POS (2, 61).
 */
export function legacyOffset(_world?: Pick<WorldMap, 'width' | 'height'>): { x: number; y: number } {
  return { x: CH1_RECT.x, y: CH1_RECT.y };
}

/**
 * Встроить мир старого сохранения (24×16) в карту 96×64 как часть zone_ch1: его клетки (биомы, туман,
 * опасность), локации и позиция игрока сдвигаются на `legacyOffset`, вокруг — рельеф нового мира
 * по тому же сиду, в остальных зонах — их локации. Меняет `world` на месте (ссылку держит GameState).
 * Возвращает false, если встраивать нечего.
 */
export function embedLegacyWorld(world: WorldMap, seed: number): boolean {
  if (!isLegacyWorld(world)) return false;
  const off = legacyOffset(world);
  const fresh = buildTerrain(seed);
  for (let y = 0; y < world.height; y++) {
    for (let x = 0; x < world.width; x++) {
      const old = world.cells[y * world.width + x];
      if (!old) continue;
      fresh.cells[cellIndex(fresh, x + off.x, y + off.y)] = { ...old };
    }
  }
  const locations: Record<string, LocationDef> = {};
  for (const [id, def] of Object.entries(world.locations)) locations[id] = { ...def, wx: def.wx + off.x, wy: def.wy + off.y };
  world.width = fresh.width;
  world.height = fresh.height;
  world.cells = fresh.cells;
  world.locations = locations;
  world.px += off.x;
  world.py += off.y;
  // Старый мир со всех сторон окружён новым рельефом: связываем заново (горы старого мира могут стать перевалами).
  connectByChapters(world);
  upgradeWorld(world, seed);
  return true;
}
