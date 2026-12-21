/**
 * Что туториал берёт у локальной карты (LocalMapScene.tutorialApi()). Отдельный файл, чтобы сцена
 * и туториал не тянули друг друга целиком. Экранные координаты — CSS px.
 */
import type { QuestPoi } from '../model/gameState';
import type { Point } from '../worldgen/types';

export interface ScreenRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TutorialMapApi {
  /** Объект карты: меняется, когда карта построена заново (вход в локацию). */
  mapRef: unknown;
  locationId?: string;
  playerCell(): Point;
  /** Игрок идёт (шаг или путь). */
  moving(): boolean;
  inCombat(): boolean;
  /** Клетка карты на экране. */
  cellRect(p: Point): ScreenRect;
  /** Область карты на экране (над HUD). */
  viewRect(): ScreenRect;
  npcCell(npcId: string): Point | undefined;
  nearestExit(): Point | undefined;
  /** Живой враг группы. */
  enemyCell(groupId: string): Point | undefined;
  containerCell(containerId: string): Point | undefined;
  /** Свободная проходимая клетка в minD..maxD шагах от игрока (лучше — в поле зрения). */
  freeCellNear(minD: number, maxD: number): Point | undefined;
  /** Поставить ящик POI (POI уже с координатами в LocationDef.pois). */
  spawnPoiCrate(poi: QuestPoi): boolean;
  /** Добавить врага (вне учёта убитых локации). */
  spawnEnemy(enemyDefId: string, at: Point, groupId: string): boolean;
}
