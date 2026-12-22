/**
 * Контейнеры локации (spec 4.4, 7): какие объекты карты можно обыскать. Чистый TS, без Phaser.
 * Список выводится детерминированно из карты: тот же сид — те же контейнеры с теми же id,
 * поэтому сохранять (M5) нужно только diff — открытые и опустошённые контейнеры.
 *
 * Здесь же — разбор остовов машин на целые машины (пара клеток по горизонтали или вертикальная
 * одиночная): им пользуются генератор (нормализация), рендер и контейнеры.
 */
import { hashSeed, Rng } from '../core/rng';
import type { ContainerState } from '../model/types';
import { idx, inBounds, Prop, type MapData, type Point } from './types';

/** Машина на карте: левая (или единственная) клетка и ориентация спрайта. */
export interface CarPlacement {
  x: number;
  y: number;
  /** true — горизонтальная машина на клетках (x, y) и (x + 1, y); false — вертикальная на одной клетке. */
  horizontal: boolean;
}

/**
 * Разбирает клетки CarWreck на машины: в каждом ряду слева направо соседние клетки склеиваются
 * парами, оставшаяся одиночная — вертикальная машина. Тот же порядок использует рендер.
 */
export function findCars(map: Pick<MapData, 'width' | 'height' | 'props'>): CarPlacement[] {
  const { width: w, height: h, props } = map;
  const cars: CarPlacement[] = [];
  for (let y = 0; y < h; y++) {
    let x = 0;
    while (x < w) {
      if (props[y * w + x] !== Prop.CarWreck) {
        x++;
        continue;
      }
      if (x + 1 < w && props[y * w + x + 1] === Prop.CarWreck) {
        cars.push({ x, y, horizontal: true });
        x += 2;
      } else {
        cars.push({ x, y, horizontal: false });
        x++;
      }
    }
  }
  return cars;
}

/** Таблица лута по типу объекта; объекты без таблицы — не контейнеры. */
export const CONTAINER_TABLES: Partial<Record<Prop, string>> = {
  [Prop.Crate]: 'crate',
  [Prop.Barrel]: 'barrel',
  [Prop.Bones]: 'remains',
  [Prop.CarWreck]: 'car',
};

export const CONTAINER_NAMES: Partial<Record<Prop, string>> = {
  [Prop.Crate]: 'Ящик',
  [Prop.Barrel]: 'Бочка',
  [Prop.Bones]: 'Останки',
  [Prop.CarWreck]: 'Остов машины',
};

/** Шанс, что объект данного типа — контейнер (остальные пустые декорации). */
const CONTAINER_CHANCE: Partial<Record<Prop, number>> = {
  [Prop.Crate]: 0.85,
  [Prop.Barrel]: 0.45,
  [Prop.Bones]: 0.35,
  [Prop.CarWreck]: 0.7,
};

export const containerId = (x: number, y: number): string => `c:${x}:${y}`;

/** Сид, от которого зависят решения о конкретном объекте: не сдвигается, если меняются соседи. */
const objectRng = (seed: number, x: number, y: number): Rng => new Rng(hashSeed(seed, 'container', x, y));

/**
 * Контейнеры локации по карте и уровню опасности 0..10. Детерминированно: id `c:x:y`
 * (для машины — левая клетка), лут не генерируется (это делает openContainer при первом открытии).
 */
export function locationContainers(map: MapData, danger: number): ContainerState[] {
  const d = Math.max(0, Math.min(10, danger));
  const out: ContainerState[] = [];
  const add = (x: number, y: number, prop: Prop): void => {
    const table = CONTAINER_TABLES[prop];
    const name = CONTAINER_NAMES[prop];
    if (!table || !name) return;
    const rng = objectRng(map.seed, x, y);
    if (!rng.chance(CONTAINER_CHANCE[prop] ?? 0)) return;
    const c: ContainerState = { id: containerId(x, y), x, y, name, lootTable: table };
    // Часть ящиков заперта; сложность растёт с опасностью. Взлом — src/rules/lockpick.ts.
    if (prop === Prop.Crate && rng.chance(0.15 + d * 0.025)) {
      c.locked = { difficulty: Math.min(100, 20 + d * 6 + rng.int(0, 4) * 5) };
    }
    out.push(c);
  };

  const cars = new Set<number>();
  for (const car of findCars(map)) {
    cars.add(idx(map, car.x, car.y));
    if (car.horizontal) cars.add(idx(map, car.x + 1, car.y));
    add(car.x, car.y, Prop.CarWreck);
  }
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const i = idx(map, x, y);
      const p = map.props[i] as Prop;
      if (p === Prop.CarWreck || cars.has(i)) continue;
      add(x, y, p);
    }
  }
  return out;
}

/** Лут зоны главы N (2–10): ящики — `chN_crate`, запертые — `chN_cache`. Остальное и глава 1 — как было. */
export function chapterContainers(list: ContainerState[], chapter: number | undefined): ContainerState[] {
  if (!chapter || chapter < 2) return list;
  return list.map((c) => (c.lootTable === 'crate' ? { ...c, lootTable: c.locked ? `ch${chapter}_cache` : `ch${chapter}_crate` } : c));
}

/** Клетки, которые занимает контейнер (у горизонтальной машины — две). */
export function containerCells(map: MapData, c: Pick<ContainerState, 'x' | 'y'>): Point[] {
  const cells: Point[] = [{ x: c.x, y: c.y }];
  if (
    map.props[idx(map, c.x, c.y)] === Prop.CarWreck &&
    inBounds(map, c.x + 1, c.y) &&
    findCars({ width: map.width, height: 1, props: map.props.subarray(c.y * map.width, (c.y + 1) * map.width) }).some(
      (car) => car.x === c.x && car.horizontal,
    )
  ) {
    cells.push({ x: c.x + 1, y: c.y });
  }
  return cells;
}

/** Индекс «клетка → контейнер» для быстрого поиска по тапу. */
export function indexContainers(map: MapData, containers: readonly ContainerState[]): Map<number, ContainerState> {
  const byCell = new Map<number, ContainerState>();
  for (const c of containers) for (const p of containerCells(map, c)) byCell.set(idx(map, p.x, p.y), c);
  return byCell;
}

/** Контейнер открыт и в нём ничего не осталось (лут сгенерирован и забран). */
export const isEmptied = (c: ContainerState): boolean => c.items !== undefined && c.items.length === 0 && !c.money;
