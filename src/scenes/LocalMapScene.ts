import Phaser from 'phaser';
import { pushBackHandler } from '../platform/back';
import { cssSize, fitCamera, getDpr } from '../platform/display';
import { findPathToNearest } from '../rules/pathfinding';
import { generateLocationAsync } from '../worldgen';
import { type MapData, type Point, Prop, TILE_SIZE, idx, isWalkable } from '../worldgen/types';
import { DEFAULT_ZOOM_INDEX, HUD_HEIGHT_RATIO, MOVE_SPEED, NEW_GAME_MAP_SIZE, ZOOM_LEVELS } from './map/constants';
import { FogOfWar } from './map/FogOfWar';
import { MapInput } from './map/MapInput';
import {
  CAR_H_KEYS,
  CAR_V_KEY,
  GROUND_VARIANTS,
  MARKER_KEY,
  PLAYER_KEY,
  TILESET_KEY,
  TILE_MARGIN,
  TILE_SPACING,
  ensureMapTextures,
  hasCarSprites,
  groundFrame,
  preloadMapAssets,
  propFrame,
} from './map/tileset';

export interface LocalMapData {
  /** Сид карты; если не задан — случайный (новая игра). */
  seed?: number;
}

interface Step {
  from: Point;
  to: Point;
  elapsed: number;
  duration: number;
}

const DEPTH = { ground: 0, props: 1, cars: 1.5, player: 2, fog: 3, marker: 4 } as const;

/** Камера после перетаскивания возвращается к игроку плавно, затем держит его жёстко. */
const REFOLLOW_LERP = 0.15;
const REFOLLOW_MS = 450;

/**
 * Основная игровая сцена (spec 3.2): локальная карта, движение по тапу (A*), поле зрения и туман войны.
 * Камера карты занимает экран над HUD (нижние HUD_HEIGHT_RATIO), единица мира — пиксель арта 16×16.
 */
export class LocalMapScene extends Phaser.Scene {
  private map?: MapData;
  private fog?: FogOfWar;
  private player!: Phaser.GameObjects.Image;
  private marker!: Phaser.GameObjects.Image;
  private mapInput!: MapInput;
  private loading?: Phaser.GameObjects.Text;

  /** Логическая клетка игрока (во время шага — клетка, из которой он вышел). */
  private cell: Point = { x: 0, y: 0 };
  private step?: Step;
  private path: Point[] = [];
  private target?: Point;
  private zoomIndex: number = DEFAULT_ZOOM_INDEX;
  private following = true;
  private seed = 0;

  constructor() {
    super('LocalMap');
  }

  init(data: LocalMapData): void {
    // Сид новой игры — единственное место, где нужна «настоящая» случайность; дальше всё от сида.
    this.seed = data.seed ?? crypto.getRandomValues(new Uint32Array(1))[0]!;
    this.map = undefined;
    this.fog = undefined;
    this.step = undefined;
    this.path = [];
    this.target = undefined;
    this.zoomIndex = DEFAULT_ZOOM_INDEX;
    this.following = true;
  }

  preload(): void {
    preloadMapAssets(this);
  }

  create(): void {
    this.scene.launch('UI');

    // Пока нет меню паузы — «Назад» возвращает в главное меню.
    const removeBack = pushBackHandler(() => this.toMenu());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, removeBack);

    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this));

    this.loading = this.add.text(0, 0, 'Генерация местности…', {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '18px',
      color: '#e8d8b8',
    });
    this.loading.setOrigin(0.5).setResolution(getDpr());
    this.layout();

    const size = NEW_GAME_MAP_SIZE;
    const seed = this.seed;
    generateLocationAsync({ kind: 'wasteland', seed, width: size, height: size })
      .then((map) => {
        // Сцену могли закрыть («Назад») или перезапустить, пока карта генерировалась.
        if (!this.sys.isActive() || this.seed !== seed || this.map) return;
        this.build(map);
      })
      .catch((e: unknown) => {
        console.error('Генерация карты не удалась', e);
        this.loading?.setText('Не удалось создать карту');
      });
  }

  private build(map: MapData): void {
    this.map = map;
    this.loading?.destroy();
    this.loading = undefined;
    ensureMapTextures(this);

    const tilemap = this.make.tilemap({ tileWidth: TILE_SIZE, tileHeight: TILE_SIZE, width: map.width, height: map.height });
    const tiles = tilemap.addTilesetImage('tiles', TILESET_KEY, TILE_SIZE, TILE_SIZE, TILE_MARGIN, TILE_SPACING);
    if (!tiles) throw new Error('Тайлсет не создан');
    const ground = tilemap.createBlankLayer('ground', tiles)!.setDepth(DEPTH.ground);
    const props = tilemap.createBlankLayer('props', tiles)!.setDepth(DEPTH.props);
    const fogLayer = tilemap.createBlankLayer('fog', tiles)!.setDepth(DEPTH.fog);

    const carSprites = hasCarSprites(this);
    const groundRows: number[][] = [];
    const propRows: number[][] = [];
    for (let y = 0; y < map.height; y++) {
      const gRow: number[] = [];
      const pRow: number[] = [];
      for (let x = 0; x < map.width; x++) {
        const i = idx(map, x, y);
        gRow.push(groundFrame(map.ground[i]!, variantAt(map.seed, x, y)));
        const prop = map.props[i]! as Prop;
        pRow.push(carSprites && prop === Prop.CarWreck ? -1 : propFrame(prop));
      }
      groundRows.push(gRow);
      propRows.push(pRow);
    }
    ground.putTilesAt(groundRows, 0, 0, false);
    props.putTilesAt(propRows, 0, 0, false);
    for (const layer of [ground, props, fogLayer]) layer.setCullPadding(2, 2);

    if (carSprites) this.placeCars(map);

    this.cell = { ...map.entrance };
    this.player = this.add.image(0, 0, PLAYER_KEY).setDepth(DEPTH.player);
    this.placePlayer(this.cell.x, this.cell.y);
    this.marker = this.add.image(0, 0, MARKER_KEY).setDepth(DEPTH.marker).setVisible(false);
    this.tweens.add({ targets: this.marker, alpha: 0.35, duration: 500, yoyo: true, repeat: -1 });

    this.fog = new FogOfWar(map, fogLayer);
    this.fog.update(this.cell);

    this.mapInput = new MapInput(this, {
      onTap: (sx, sy) => this.onTap(sx, sy),
      onDragStart: () => this.stopFollow(),
      onDrag: (dx, dy) => {
        const cam = this.cameras.main;
        cam.scrollX -= dx / cam.zoom;
        cam.scrollY -= dy / cam.zoom;
      },
      onZoomStep: (dir) => this.zoomStep(dir),
    });

    this.layout();
    this.cameras.main.startFollow(this.player, true, 1, 1);
  }

  /**
   * Остовы машин — спрайты крупнее клетки: пара соседних по горизонтали клеток CarWreck даёт
   * горизонтальную машину на две клетки, одиночная — вертикальную. Выбор модели — по хешу клетки.
   */
  private placeCars(map: MapData): void {
    const used = new Uint8Array(map.width * map.height);
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const i = idx(map, x, y);
        if (used[i] || map.props[i] !== Prop.CarWreck) continue;
        used[i] = 1;
        const cy = (y + 0.5) * TILE_SIZE;
        if (x + 1 < map.width && map.props[i + 1] === Prop.CarWreck && !used[i + 1]) {
          used[i + 1] = 1;
          const key = CAR_H_KEYS[variantAt(map.seed, x, y) % CAR_H_KEYS.length]!;
          this.add.image((x + 1) * TILE_SIZE, cy, key).setDepth(DEPTH.cars);
        } else {
          this.add.image((x + 0.5) * TILE_SIZE, cy, CAR_V_KEY).setDepth(DEPTH.cars);
        }
      }
    }
  }

  override update(_time: number, delta: number): void {
    if (!this.map) return;
    let left = delta;
    // Несколько шагов за кадр возможны при длинном кадре; остаток времени переносится, движение ровное.
    for (let guard = 0; guard < 4; guard++) {
      if (!this.step && !this.beginNextStep()) break;
      const step = this.step!;
      const need = step.duration - step.elapsed;
      if (left < need) {
        step.elapsed += left;
        const k = step.elapsed / step.duration;
        this.placePlayer(
          Phaser.Math.Linear(step.from.x, step.to.x, k),
          Phaser.Math.Linear(step.from.y, step.to.y, k),
        );
        return;
      }
      left -= need;
      this.arrive();
    }
  }

  /** Начинает следующий шаг: по пути или по удерживаемой клавише. Возвращает false, если стоим. */
  private beginNextStep(): boolean {
    const map = this.map!;
    const key = this.mapInput.heldDirection();
    if (key) {
      this.clearPath();
      const { dx, dy } = key;
      const to = { x: this.cell.x + dx, y: this.cell.y + dy };
      const diagonalOk = dx === 0 || dy === 0 || (isWalkable(map, to.x, this.cell.y) && isWalkable(map, this.cell.x, to.y));
      if (isWalkable(map, to.x, to.y) && diagonalOk) return this.startStep(to);
      // Диагональ упёрлась — пробуем скользнуть вдоль препятствия по одной из осей.
      if (dx !== 0 && dy !== 0) {
        if (isWalkable(map, to.x, this.cell.y)) return this.startStep({ x: to.x, y: this.cell.y });
        if (isWalkable(map, this.cell.x, to.y)) return this.startStep({ x: this.cell.x, y: to.y });
      }
      return false;
    }

    const next = this.path.shift();
    if (!next) return false;
    if (!isWalkable(map, next.x, next.y)) {
      // Карта могла измениться (двери, NPC — позже): перестраиваем путь к той же цели.
      this.path = [];
      if (this.target) this.goTo(this.target);
      return false;
    }
    return this.startStep(next);
  }

  private startStep(to: Point): boolean {
    const diagonal = to.x !== this.cell.x && to.y !== this.cell.y;
    this.step = {
      from: { ...this.cell },
      to,
      elapsed: 0,
      duration: (1000 / MOVE_SPEED) * (diagonal ? Math.SQRT2 : 1),
    };
    if (!this.following) this.resumeFollow();
    // Поле зрения считаем сразу для клетки назначения: туман открывается по ходу шага, без запаздывания.
    this.fog?.update(to);
    return true;
  }

  private arrive(): void {
    const step = this.step!;
    this.step = undefined;
    this.cell = step.to;
    this.placePlayer(step.to.x, step.to.y);
    if (this.path.length === 0) this.clearPath();
  }

  private onTap(screenX: number, screenY: number): void {
    const map = this.map;
    if (!map) return;
    const world = this.cameras.main.getWorldPoint(screenX, screenY);
    const x = Math.floor(world.x / TILE_SIZE);
    const y = Math.floor(world.y / TILE_SIZE);
    if (x < 0 || y < 0 || x >= map.width || y >= map.height) return;
    this.goTo({ x, y });
  }

  /** Строит путь к клетке (или к ближайшей достижимой рядом) от клетки, где персонаж окажется после шага. */
  private goTo(goal: Point): void {
    const map = this.map!;
    const from = this.step ? this.step.to : this.cell;
    if (from.x === goal.x && from.y === goal.y) {
      this.clearPath();
      return;
    }
    const res = findPathToNearest(map, from, goal);
    if (!res || res.path.length === 0) {
      this.clearPath();
      this.flashMarker(goal);
      return;
    }
    this.path = res.path;
    this.target = res.goal;
    this.marker.setPosition((res.goal.x + 0.5) * TILE_SIZE, (res.goal.y + 0.5) * TILE_SIZE).setTint(0xffffff).setVisible(true);
  }

  private clearPath(): void {
    this.path = [];
    this.target = undefined;
    this.marker.setVisible(false);
  }

  /** Короткая красная вспышка маркера: туда не пройти. */
  private flashMarker(at: Point): void {
    this.marker.setPosition((at.x + 0.5) * TILE_SIZE, (at.y + 0.5) * TILE_SIZE).setTint(0xc04030).setVisible(true);
    this.time.delayedCall(350, () => {
      if (!this.target) this.marker.setVisible(false);
    });
  }

  private placePlayer(x: number, y: number): void {
    this.player.setPosition((x + 0.5) * TILE_SIZE, (y + 0.5) * TILE_SIZE);
  }

  private stopFollow(): void {
    this.following = false;
    this.cameras.main.stopFollow();
  }

  private resumeFollow(): void {
    this.following = true;
    const cam = this.cameras.main;
    cam.startFollow(this.player, true, REFOLLOW_LERP, REFOLLOW_LERP);
    this.time.delayedCall(REFOLLOW_MS, () => {
      if (this.following) cam.setLerp(1, 1);
    });
  }

  private zoomStep(dir: 1 | -1): void {
    const next = Phaser.Math.Clamp(this.zoomIndex + dir, 0, ZOOM_LEVELS.length - 1);
    if (next === this.zoomIndex) return;
    this.zoomIndex = next;
    this.layout();
  }

  /** Камера карты: область над HUD, зум = DPR × уровень, границы — края карты. */
  private layout(): void {
    const cam = this.cameras.main;
    if (!this.map) {
      fitCamera(this);
      const { width, height } = cssSize(this);
      this.loading?.setPosition(width / 2, (height * (1 - HUD_HEIGHT_RATIO)) / 2);
      return;
    }
    const viewHeight = Math.round(this.scale.height * (1 - HUD_HEIGHT_RATIO));
    cam.setOrigin(0.5, 0.5);
    cam.setViewport(0, 0, this.scale.width, viewHeight);
    cam.setZoom(getDpr() * ZOOM_LEVELS[this.zoomIndex]!);
    cam.setBounds(0, 0, this.map.width * TILE_SIZE, this.map.height * TILE_SIZE);
    if (this.following) cam.centerOn(this.player.x, this.player.y);
  }

  private toMenu(): void {
    this.scene.stop('UI');
    this.scene.start('MainMenu');
  }
}

/** Детерминированный вариант рисунка земли для клетки (хеш координат и сида). */
function variantAt(seed: number, x: number, y: number): number {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ seed;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) % GROUND_VARIANTS;
}
