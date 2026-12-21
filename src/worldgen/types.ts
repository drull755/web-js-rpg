/**
 * Контракт данных локальной карты (spec 4). Общий для генераторов (src/worldgen),
 * логики (поиск пути, поле зрения) и рендера (LocalMapScene).
 * Чистый TS, без Phaser. Меняется только по согласованию — от него зависят несколько модулей.
 */

/** Размер тайла в пикселях арта (spec 4.1: 16×16, на экране ×2). */
export const TILE_SIZE = 16;
/** Во сколько раз тайл масштабируется на экране при базовом зуме камеры. */
export const TILE_SCALE = 2;

/** Тип поверхности клетки. Значения — индексы в Uint8Array, не переупорядочивать. */
export enum Ground {
  Sand = 0,
  Dirt = 1,
  CrackedEarth = 2,
  Asphalt = 3,
  Rubble = 4,
  /** Радиоактивная или токсичная лужа — проходима, но опасна (эффект позже). */
  ToxicPuddle = 5,
  /** Глубокая вода / провал — непроходимо, но не загораживает обзор. */
  Chasm = 6,
}

/** Объект на клетке (0 — пусто). Значения — индексы в Uint8Array, не переупорядочивать. */
export enum Prop {
  None = 0,
  Rock = 1,
  BigRock = 2,
  DeadTree = 3,
  Bush = 4,
  CarWreck = 5,
  Barrel = 6,
  ConcreteWall = 7,
  Debris = 8,
  Bones = 9,
  Crate = 10,
}

export interface CellProps {
  /** Нельзя войти в клетку. */
  blocksMove: boolean;
  /** Загораживает линию обзора. */
  blocksSight: boolean;
  /** Даёт укрытие в бою (spec 6.4): 0 — нет, 1 — половинное, 2 — полное. Пока только данные. */
  cover: 0 | 1 | 2;
}

export const GROUND_PROPS: Record<Ground, CellProps> = {
  [Ground.Sand]: { blocksMove: false, blocksSight: false, cover: 0 },
  [Ground.Dirt]: { blocksMove: false, blocksSight: false, cover: 0 },
  [Ground.CrackedEarth]: { blocksMove: false, blocksSight: false, cover: 0 },
  [Ground.Asphalt]: { blocksMove: false, blocksSight: false, cover: 0 },
  [Ground.Rubble]: { blocksMove: false, blocksSight: false, cover: 0 },
  [Ground.ToxicPuddle]: { blocksMove: false, blocksSight: false, cover: 0 },
  [Ground.Chasm]: { blocksMove: true, blocksSight: false, cover: 0 },
};

export const PROP_PROPS: Record<Prop, CellProps> = {
  [Prop.None]: { blocksMove: false, blocksSight: false, cover: 0 },
  [Prop.Rock]: { blocksMove: true, blocksSight: false, cover: 1 },
  [Prop.BigRock]: { blocksMove: true, blocksSight: true, cover: 2 },
  [Prop.DeadTree]: { blocksMove: true, blocksSight: false, cover: 1 },
  [Prop.Bush]: { blocksMove: false, blocksSight: false, cover: 0 },
  [Prop.CarWreck]: { blocksMove: true, blocksSight: true, cover: 2 },
  [Prop.Barrel]: { blocksMove: true, blocksSight: false, cover: 1 },
  [Prop.ConcreteWall]: { blocksMove: true, blocksSight: true, cover: 2 },
  [Prop.Debris]: { blocksMove: false, blocksSight: false, cover: 0 },
  [Prop.Bones]: { blocksMove: false, blocksSight: false, cover: 0 },
  [Prop.Crate]: { blocksMove: true, blocksSight: false, cover: 1 },
};

export interface Point {
  x: number;
  y: number;
}

/** Сгенерированная локальная карта. Сериализуется (structured clone) для передачи из Web Worker. */
export interface MapData {
  width: number;
  height: number;
  seed: number;
  /** Тип генератора, например 'wasteland'. */
  kind: string;
  /** Ground по клеткам, индекс = y * width + x. */
  ground: Uint8Array;
  /** Prop по клеткам, индекс = y * width + x. */
  props: Uint8Array;
  /** Точка появления игрока. Гарантированно проходима. */
  entrance: Point;
  /** Выходы с карты (обычно на краях). Все достижимы из entrance. */
  exits: Point[];
}

/** Генераторы локальных карт (spec 4.3). 'camp' и прочие добавляются по мере реализации. */
export type LocationKind = 'wasteland' | 'ruins' | 'bunker' | 'cave' | 'camp';

export interface GenerateParams {
  kind: LocationKind;
  seed: number;
  width: number;
  height: number;
  /** Уровень опасности 0..10 — влияет на плотность объектов и т.п. Пока может игнорироваться. */
  danger?: number;
  /** Пресет генератора для локаций глав (src/worldgen/presets.ts): wet, mountain, pipe, big, small. */
  preset?: import('./presets').LocationPreset;
}

export const idx = (map: Pick<MapData, 'width'>, x: number, y: number): number => y * map.width + x;

export const inBounds = (map: Pick<MapData, 'width' | 'height'>, x: number, y: number): boolean =>
  x >= 0 && y >= 0 && x < map.width && y < map.height;

export function isWalkable(map: MapData, x: number, y: number): boolean {
  if (!inBounds(map, x, y)) return false;
  const i = idx(map, x, y);
  return !GROUND_PROPS[map.ground[i] as Ground].blocksMove && !PROP_PROPS[map.props[i] as Prop].blocksMove;
}

export function isOpaque(map: MapData, x: number, y: number): boolean {
  if (!inBounds(map, x, y)) return true;
  const i = idx(map, x, y);
  return GROUND_PROPS[map.ground[i] as Ground].blocksSight || PROP_PROPS[map.props[i] as Prop].blocksSight;
}
