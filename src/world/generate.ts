/**
 * Генератор глобальной карты (spec 4.1, 4.2). Чистый TS, без Phaser, детерминированно от сида.
 *
 * Сетка WORLD_W×WORLD_H: биомы по шуму (горы непроходимы для путешествия), опасность растёт от
 * стартового угла (юго-запад). 12–18 локаций разных типов с русскими названиями, все достижимы
 * от старта по проходимым клеткам. Стартовая `start` открыта, 2–3 ближайшие — помечены discovered.
 */
import { createNoise2D, type NoiseFunction2D } from 'simplex-noise';
import { hashSeed, Rng } from '../core/rng';
import type { Biome, LocationDef, WorldCell, WorldMap } from '../model/gameState';
import type { LocationKind } from '../worldgen/types';
import { cellIndex, isPassable, neighbors, revealAround } from './grid';
import { HUB_DIST, HUB_ID, HUB_MAP, HUB_NAME, HUB_SIZE, RESERVED_NAMES, STORY_LOCATIONS } from './story';

export const WORLD_W = 24;
export const WORLD_H = 16;
export const MIN_LOCATIONS = 12;
export const MAX_LOCATIONS = 18;
export const START_ID = 'start';

/** Стартовый угол: юго-запад, чуть отступив от края. */
export const START_POS = { x: 2, y: WORLD_H - 3 } as const;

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
  ],
  bunker: ['Бункер Сигнал', 'Убежище-12', 'Объект «Кедр»', 'Бункер Глубина', 'Пост ГО-3', 'Шахта «Сокол»'],
  cave: ['Овраг Костей', 'Пещера Шёпота', 'Каньон Ржавый Зуб', 'Грот Слепых', 'Ущелье Ветров', 'Нора Падальщиков'],
  camp: [
    'Лагерь Последний Приют',
    'Стоянка Кочевников',
    'Форт Колючка',
    'Рынок у Моста',
    'Лагерь Отшельника',
    'Застава Рубеж',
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

/** Самая дальняя клетка от старта — для нормировки опасности. */
const MAX_DIST = Math.hypot(WORLD_W - 1 - START_POS.x, START_POS.y);

function biomesFor(seed: number): Biome[] {
  const rng = new Rng(hashSeed(seed, 'world-noise'));
  const elev = createNoise2D(() => rng.next());
  const wet = createNoise2D(() => rng.next());
  const rad = createNoise2D(() => rng.next());
  const city = createNoise2D(() => rng.next());
  const out: Biome[] = [];
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      const d = chebyshev(x, y, START_POS.x, START_POS.y);
      const e = fbm(elev, x * 0.13, y * 0.13);
      const m = fbm(wet, x * 0.11 + 40, y * 0.11);
      const r = fbm(rad, x * 0.12, y * 0.12 + 70);
      const c = fbm(city, x * 0.16 + 13, y * 0.16 + 29);
      let b: Biome = 'wasteland';
      if (d === 0) b = 'wasteland';
      else if (d <= 2) b = c > 0.35 ? 'ruins' : 'wasteland';
      else if (e > 0.42) b = 'mountains';
      else if (r > 0.38 && d >= 6) b = 'radiation';
      else if (m > 0.35 && e < 0.1) b = 'swamp';
      else if (c > 0.25) b = 'ruins';
      out.push(b);
    }
  }
  return out;
}

const BIOME_DANGER: Record<Biome, number> = { wasteland: 0, ruins: 1, radiation: 2, swamp: 1, mountains: 1 };

/**
 * Опасность клетки: 1 у старта, до 9 на краю карты, плюс надбавка биома. Надбавка набирается к середине
 * пути (M7): радиация в паре шагов от лагеря не должна давать опасность 4 в первые полчаса игры.
 */
function dangerAt(x: number, y: number, biome: Biome): number {
  const t = Math.hypot(x - START_POS.x, y - START_POS.y) / MAX_DIST;
  return Math.max(0, Math.min(10, Math.round(1 + t * 8 + BIOME_DANGER[biome] * Math.min(1, t * 2))));
}

/** Клетки, достижимые от старта по проходимым (не горы), 8 направлений. */
export function reachableFrom(world: Pick<WorldMap, 'width' | 'height' | 'cells'>, sx: number, sy: number): Uint8Array {
  const seen = new Uint8Array(world.width * world.height);
  const start = cellIndex(world, sx, sy);
  if (!isPassable(world, sx, sy)) return seen;
  seen[start] = 1;
  const queue = [start];
  while (queue.length) {
    const i = queue.pop()!;
    const x = i % world.width;
    const y = (i - x) / world.width;
    for (const n of neighbors(world, x, y)) {
      const j = cellIndex(world, n.x, n.y);
      if (seen[j]) continue;
      seen[j] = 1;
      queue.push(j);
    }
  }
  return seen;
}

/**
 * Гарантирует, что проходимая область вокруг старта достаточно велика: недостижимые проходимые
 * карманы соединяются со стартовой областью, прорубая перевал через горы (кратчайший путь по горам).
 */
function connectPockets(world: WorldMap): void {
  for (let guard = 0; guard < 64; guard++) {
    const seen = reachableFrom(world, START_POS.x, START_POS.y);
    let pocket = -1;
    for (let i = 0; i < world.cells.length; i++) {
      if (!seen[i] && world.cells[i]!.biome !== 'mountains') {
        pocket = i;
        break;
      }
    }
    if (pocket < 0) return;
    // BFS от кармана до достижимой области через любые клетки, прорубаем путь.
    const prev = new Int32Array(world.cells.length).fill(-1);
    const visited = new Uint8Array(world.cells.length);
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
        if (visited[j]) continue;
        visited[j] = 1;
        prev[j] = i;
        if (seen[j]) {
          hit = j;
          break;
        }
        queue.push(j);
      }
    }
    if (hit < 0) return;
    for (let i = prev[hit]!; i >= 0 && i !== pocket; i = prev[i]!) {
      const cell = world.cells[i]!;
      if (cell.biome === 'mountains') cell.biome = 'wasteland';
    }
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

/** Глобальная карта по сиду мира. */
export function generateWorld(seed: number): WorldMap {
  const rng = new Rng(hashSeed(seed, 'world'));
  const biomes = biomesFor(seed);
  const cells: WorldCell[] = biomes.map((biome, i) => {
    const x = i % WORLD_W;
    const y = (i - x) / WORLD_W;
    return { biome, danger: dangerAt(x, y, biome), revealed: false };
  });
  const world: WorldMap = { width: WORLD_W, height: WORLD_H, cells, locations: {}, px: START_POS.x, py: START_POS.y };
  connectPockets(world);
  // Опасность пересчитываем после прорубки перевалов (биом мог смениться).
  world.cells.forEach((c, i) => {
    const x = i % WORLD_W;
    c.danger = dangerAt(x, (i - x) / WORLD_W, c.biome);
  });
  const startCell = world.cells[cellIndex(world, START_POS.x, START_POS.y)]!;
  startCell.danger = 1;

  // Порядок названий внутри типа — свой для каждого мира.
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
  const nameFor = (kind: LocationKind): string => {
    const list = names.get(kind)!;
    const n = used.get(kind) ?? 0;
    used.set(kind, n + 1);
    return n < list.length ? list[n]! : `${list[n % list.length]!} ${Math.floor(n / list.length) + 1}`;
  };

  const addLocation = (id: string, x: number, y: number, kind: LocationKind, name: string, danger: number): LocationDef => {
    const size = KIND_SIZE[kind];
    const def: LocationDef = {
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
    world.locations[id] = def;
    world.cells[cellIndex(world, x, y)]!.locationId = id;
    return def;
  };

  const start = addLocation(START_ID, START_POS.x, START_POS.y, 'wasteland', START_NAME, 1);
  start.discovered = true;

  // Кандидаты — достижимые клетки, перемешанные; ставим с минимальным расстоянием 3 (при нехватке — 2).
  const reach = reachableFrom(world, START_POS.x, START_POS.y);
  const candidates: { x: number; y: number }[] = [];
  for (let y = 0; y < WORLD_H; y++) for (let x = 0; x < WORLD_W; x++) if (reach[cellIndex(world, x, y)]) candidates.push({ x, y });
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [candidates[i], candidates[j]] = [candidates[j]!, candidates[i]!];
  }
  const target = rng.int(MIN_LOCATIONS, MAX_LOCATIONS) - 1;
  const placed: { x: number; y: number }[] = [{ ...START_POS }];

  // Хаб и сюжетные локации (M6) — до процедурных, чтобы те держали дистанцию от них.
  const story = placeStoryLocations(world, candidates, placed, rng);
  const hub = addLocation(HUB_ID, story.hub.x, story.hub.y, 'camp', HUB_NAME, 1);
  hub.width = HUB_SIZE.w;
  hub.height = HUB_SIZE.h;
  hub.handmadeMap = HUB_MAP;
  hub.story = true;
  hub.discovered = true;
  world.cells[cellIndex(world, hub.wx, hub.wy)]!.danger = 1;
  STORY_LOCATIONS.forEach((spec, i) => {
    const p = story.locations[i]!;
    const def = addLocation(spec.id, p.x, p.y, spec.kind, spec.name, spec.danger);
    def.story = true;
  });
  const procedural = placed.length;

  for (const gap of [3, 2]) {
    for (const c of candidates) {
      if (placed.length > target) break;
      if (placed.some((p) => chebyshev(p.x, p.y, c.x, c.y) < gap)) continue;
      placed.push(c);
    }
  }

  const defs: LocationDef[] = [];
  placed.slice(procedural).forEach((p, n) => {
    const cell = world.cells[cellIndex(world, p.x, p.y)]!;
    const nearMountains = [...Array(9).keys()].some((k) => {
      const nx = p.x + (k % 3) - 1;
      const ny = p.y + Math.floor(k / 3) - 1;
      return nx >= 0 && ny >= 0 && nx < WORLD_W && ny < WORLD_H && world.cells[cellIndex(world, nx, ny)]!.biome === 'mountains';
    });
    const kind = kindFor(rng, cell.biome, nearMountains);
    defs.push(addLocation(`loc${n + 1}`, p.x, p.y, kind, '', cell.danger));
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
  return world;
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
  const pick = (min: number, max: number, preferWaste: boolean): { x: number; y: number } => {
    for (let grow = 0; grow < WORLD_W; grow++) {
      for (const gap of [3, 2, 1]) {
        const ok = candidates.filter((c) => {
          const d = chebyshev(c.x, c.y, START_POS.x, START_POS.y);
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
 * Дописать в мир старого сохранения (до M6) хаб «Колодец» и сюжетные локации акта 1, если их нет.
 * Детерминированно от сида мира; существующие локации не трогает. Возвращает id добавленных.
 */
export function upgradeWorld(world: WorldMap, seed: number): string[] {
  const missingHub = !world.locations[HUB_ID];
  const missingStory = STORY_LOCATIONS.filter((s) => !world.locations[s.id]);
  if (!missingHub && missingStory.length === 0) return [];
  const rng = new Rng(hashSeed(seed, 'world-upgrade-m6'));
  const reach = reachableFrom(world, START_POS.x, START_POS.y);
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
    const size = KIND_SIZE[kind];
    const def: LocationDef = {
      id, name, wx: p.x, wy: p.y, kind, width: size.w, height: size.h, danger,
      seed: hashSeed(seed, 'location', id), discovered: false, visited: false, story: true,
    };
    world.locations[id] = def;
    world.cells[cellIndex(world, p.x, p.y)]!.locationId = id;
    return def;
  };
  const added: string[] = [];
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
  return added;
}
