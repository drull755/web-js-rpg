import Phaser from 'phaser';
import { pushBackHandler } from '../platform/back';
import { cssSize, fitCamera, getDpr } from '../platform/display';
import { newCharacter } from '../model/character';
import { findItemDef } from '../model/content';
import { openContainer } from '../model/loot';
import { hasPlayer, playerEvents, setPlayer, startingKit } from '../model/session';
import type { ContainerState } from '../model/types';
import { findPath, findPathToNearest } from '../rules/pathfinding';
import { log } from '../ui/events';
import { generateLocationAsync } from '../worldgen';
import { containerCells, findCars, indexContainers, isEmptied, locationContainers } from '../worldgen/containers';
import { type MapData, type Point, Ground, Prop, TILE_SIZE, idx, inBounds, isWalkable } from '../worldgen/types';
import { locationSpawns } from '../worldgen/spawn';
import { CombatController } from './map/CombatController';
import type { CorpseLoot } from './map/combatApi';
import { ContainerMarks } from './map/ContainerMarks';
import { MapEnemies, type MapEnemy } from './map/Enemies';
import {
  DEFAULT_DANGER,
  DEFAULT_ZOOM_INDEX,
  HUD_HEIGHT_RATIO,
  MOVE_SPEED,
  NEW_GAME_MAP_SIZE,
  ZOOM_LEVELS,
} from './map/constants';
import { FogOfWar } from './map/FogOfWar';
import { MapInput } from './map/MapInput';
import { GROUND_DESCRIPTIONS, MAP_STRINGS, PROP_DESCRIPTIONS, fmt } from './map/strings';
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
  chasmFrame,
  CHASM_E,
  CHASM_N,
  CHASM_S,
  CHASM_W,
  preloadMapAssets,
  propFrame,
} from './map/tileset';

export interface LocalMapData {
  /** Сид карты; если не задан — случайный (новая игра). */
  seed?: number;
  /** Уровень опасности 0..10 (плотность объектов, лут). */
  danger?: number;
}

/** Ключ сцены окна контейнера (сессия экранов); если её нет — найденное пишется в лог. */
const CONTAINER_SCENE = 'Container';

interface Step {
  from: Point;
  to: Point;
  elapsed: number;
  duration: number;
}

const DEPTH = { ground: 0, props: 1, cars: 1.5, corpses: 1.75, marks: 1.8, enemies: 1.95, player: 2, fog: 3, marker: 4 } as const;

/** Раз в столько мс один из врагов может сделать шаг (брожение вне боя). */
const WANDER_TICK_MS = 600;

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
  private danger = DEFAULT_DANGER;
  /** Контейнеры локации; состояние (открыт, что осталось) живёт здесь до конца сессии (сохранения — M5). */
  private containers: ContainerState[] = [];
  private containerAt = new Map<number, ContainerState>();
  private marks?: ContainerMarks;
  /** Контейнер, к которому идём: по прибытии открываем. */
  private pendingOpen?: ContainerState;
  private enemies?: MapEnemies;
  private combat?: CombatController;

  constructor() {
    super('LocalMap');
  }

  init(data: LocalMapData): void {
    // Сид новой игры — единственное место, где нужна «настоящая» случайность; дальше всё от сида.
    this.seed = data.seed ?? crypto.getRandomValues(new Uint32Array(1))[0]!;
    this.danger = data.danger ?? DEFAULT_DANGER;
    this.containers = [];
    this.containerAt = new Map();
    this.marks = undefined;
    this.pendingOpen = undefined;
    this.enemies = undefined;
    this.combat = undefined;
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
    ensurePlayer();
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
    generateLocationAsync({ kind: 'wasteland', seed, width: size, height: size, danger: this.danger })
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
        const g = map.ground[i]! as Ground;
        gRow.push(g === Ground.Chasm ? chasmFrame(chasmOpenMask(map, x, y)) : groundFrame(g, variantAt(map.seed, x, y)));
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
    this.containers = locationContainers(map, this.danger);
    this.containerAt = indexContainers(map, this.containers);
    this.marks = new ContainerMarks(this, map, this.containers, DEPTH.marks);
    this.enemies = new MapEnemies(this, map, locationSpawns(map, this.danger, map.seed), DEPTH.enemies, DEPTH.corpses);
    this.combat = this.createCombat(map, this.enemies);
    this.updateFov(this.cell);
    this.time.addEvent({ delay: WANDER_TICK_MS, loop: true, callback: () => this.wander() });
    // Окно контейнера забирает предметы и сообщает об этом — обновляем пометки «пусто».
    const offPlayer = playerEvents.on('changed', () => this.refreshMarks());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, offPlayer);

    this.mapInput = new MapInput(this, {
      onTap: (sx, sy) => this.onTap(sx, sy),
      onLongPress: (sx, sy) => this.onLongPress(sx, sy),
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
    // Отладка в dev-сборке: доступ к сцене из консоли браузера.
    if (import.meta.env.DEV) (globalThis as Record<string, unknown>).__localMap = this;
  }

  /**
   * Остовы машин — спрайты крупнее клетки: пара соседних по горизонтали клеток CarWreck даёт
   * горизонтальную машину на две клетки, одиночная — вертикальную. Выбор модели — по хешу клетки.
   */
  private placeCars(map: MapData): void {
    for (const { x, y, horizontal } of findCars(map)) {
      const cy = (y + 0.5) * TILE_SIZE;
      if (horizontal) {
        const key = CAR_H_KEYS[variantAt(map.seed, x, y) % CAR_H_KEYS.length]!;
        this.add.image((x + 1) * TILE_SIZE, cy, key).setDepth(DEPTH.cars);
      } else {
        this.add.image((x + 0.5) * TILE_SIZE, cy, CAR_V_KEY).setDepth(DEPTH.cars);
      }
    }
  }

  override update(_time: number, delta: number): void {
    if (!this.map) return;
    // В бою движение — только действиями через контроллер.
    if (this.combat?.active || this.combat?.inputLocked) return;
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
    if (this.overlayOpen()) return false;
    const key = this.mapInput.heldDirection();
    if (key) {
      this.clearPath();
      this.pendingOpen = undefined;
      const { dx, dy } = key;
      const to = { x: this.cell.x + dx, y: this.cell.y + dy };
      const diagonalOk = dx === 0 || dy === 0 || (isWalkable(map, to.x, this.cell.y) && isWalkable(map, this.cell.x, to.y));
      if (this.enemies?.occupied(to.x, to.y)) return false;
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
    if (!isWalkable(map, next.x, next.y) || this.enemies?.occupied(next.x, next.y)) {
      // Карта могла измениться (двери, NPC — позже): перестраиваем путь к той же цели.
      this.path = [];
      const pending = this.pendingOpen;
      if (pending) this.approach(pending);
      else if (this.target) this.goTo(this.target);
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
    if (to.x !== this.cell.x) this.player.setFlipX(to.x < this.cell.x);
    // Поле зрения считаем сразу для клетки назначения: туман открывается по ходу шага, без запаздывания.
    this.updateFov(to);
    return true;
  }

  private arrive(): void {
    const step = this.step!;
    this.step = undefined;
    this.cell = step.to;
    this.placePlayer(step.to.x, step.to.y);
    if (this.combat?.checkNoticed()) {
      this.clearPath();
      this.pendingOpen = undefined;
      return;
    }
    if (this.path.length === 0) {
      this.clearPath();
      const pending = this.pendingOpen;
      this.pendingOpen = undefined;
      if (pending && this.isNear(pending, this.cell)) this.openAt(pending);
    }
  }

  private updateFov(origin: Point): void {
    if (!this.fog) return;
    this.fog.update(origin);
    this.marks?.redraw(this.fog);
    this.enemies?.updateVisibility(this.fog);
  }

  private refreshMarks(): void {
    if (this.fog) this.marks?.redraw(this.fog);
  }

  /** Поверх карты открыто окно (контейнер) — карта не реагирует на ввод и не двигает игрока. */
  private overlayOpen(): boolean {
    return this.scene.isActive(CONTAINER_SCENE);
  }

  /** Клетка карты под точкой экрана или null. */
  private cellAt(screenX: number, screenY: number): Point | null {
    const map = this.map;
    if (!map) return null;
    const world = this.cameras.main.getWorldPoint(screenX, screenY);
    const x = Math.floor(world.x / TILE_SIZE);
    const y = Math.floor(world.y / TILE_SIZE);
    return inBounds(map, x, y) ? { x, y } : null;
  }

  private onTap(screenX: number, screenY: number): void {
    if (this.overlayOpen()) return;
    const at = this.cellAt(screenX, screenY);
    if (!at) return;
    const map = this.map!;
    if (this.combat?.active || this.combat?.inputLocked) {
      this.combat.onTap(at);
      return;
    }
    const enemy = this.enemies?.at(at);
    if (enemy && this.fog?.isVisible(at.x, at.y)) {
      // Тап по врагу — атака. Если персонаж посреди шага, начинаем бой из клетки, куда он пришёл.
      this.clearPath();
      this.pendingOpen = undefined;
      if (this.step) {
        const s = this.step;
        this.step = undefined;
        this.cell = s.to;
        this.placePlayer(s.to.x, s.to.y);
        this.updateFov(s.to);
      }
      this.combat?.attackFromPeace(enemy);
      return;
    }
    const container = this.containerAt.get(idx(map, at.x, at.y));
    // Контейнер, который игрок видит или видел, — подойти и открыть; неисследованный — просто идти.
    if (container && this.fog?.explored[idx(map, at.x, at.y)]) {
      this.approach(container);
      return;
    }
    this.goTo(at);
  }

  /** Долгий тап / ПКМ: осмотр клетки — описание в лог. */
  private onLongPress(screenX: number, screenY: number): void {
    if (this.overlayOpen()) return;
    const at = this.cellAt(screenX, screenY);
    if (!at) return;
    const enemy = this.enemies?.at(at);
    if (enemy && this.fog?.isVisible(at.x, at.y)) {
      log(`${enemy.c.name}. HP ${enemy.c.hp}/${enemy.c.maxHp}.`);
      return;
    }
    log(this.describe(at));
    if (!this.target) {
      this.marker.setPosition((at.x + 0.5) * TILE_SIZE, (at.y + 0.5) * TILE_SIZE).setTint(0xffd060).setVisible(true);
      this.time.delayedCall(400, () => {
        if (!this.target) this.marker.setVisible(false);
      });
    }
  }

  private describe(at: Point): string {
    const map = this.map!;
    const i = idx(map, at.x, at.y);
    if (!this.fog?.explored[i]) return MAP_STRINGS.unexplored;
    const prop = map.props[i] as Prop;
    if (prop === Prop.None) return GROUND_DESCRIPTIONS[map.ground[i] as Ground];
    let text: string = PROP_DESCRIPTIONS[prop];
    const c = this.containerAt.get(i);
    if (c && isEmptied(c)) text += ' ' + MAP_STRINGS.emptied;
    else if (c?.locked) text += ' ' + MAP_STRINGS.lockedHint;
    return text;
  }

  /** Игрок в клетке `p` может дотянуться до контейнера: стоит на нём или рядом (8 направлений). */
  private isNear(c: ContainerState, p: Point): boolean {
    return containerCells(this.map!, c).some((q) => Math.abs(q.x - p.x) <= 1 && Math.abs(q.y - p.y) <= 1);
  }

  /** Идти к ближайшей проходимой клетке рядом с контейнером и открыть его по прибытии. */
  private approach(c: ContainerState): void {
    const map = this.map!;
    const from = this.step ? this.step.to : this.cell;
    if (!this.step && this.isNear(c, from)) {
      this.clearPath();
      this.pendingOpen = undefined;
      this.openAt(c);
      return;
    }
    let best: { path: Point[]; goal: Point } | undefined;
    if (this.isNear(c, from)) best = { path: [], goal: from };
    const cells = containerCells(map, c);
    const seen = new Set<number>();
    for (const q of cells) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const x = q.x + dx;
          const y = q.y + dy;
          if (!isWalkable(map, x, y) || seen.has(idx(map, x, y))) continue;
          seen.add(idx(map, x, y));
          if (best && best.path.length === 0) continue;
          if (this.enemies?.occupied(x, y)) continue;
          const path = x === from.x && y === from.y ? [] : findPath(map, from, { x, y }, { passable: (px, py) => !this.enemies?.occupied(px, py) });
          if (path && (!best || path.length < best.path.length)) best = { path, goal: { x, y } };
        }
      }
    }
    if (!best) {
      this.clearPath();
      this.pendingOpen = undefined;
      this.flashMarker(cells[0]!);
      log(MAP_STRINGS.noPath);
      return;
    }
    this.path = best.path;
    this.target = best.goal;
    this.pendingOpen = c;
    if (best.path.length > 0) {
      this.marker.setPosition((c.x + cells.length / 2) * TILE_SIZE, (c.y + 0.5) * TILE_SIZE).setTint(0xffc850).setVisible(true);
    }
  }

  /** Повернуться к контейнеру и открыть: окно контейнера или, если его ещё нет, запись в лог. */
  private openAt(c: ContainerState): void {
    const map = this.map!;
    const cells = containerCells(map, c);
    const cx = c.x + (cells.length - 1) / 2;
    if (cx !== this.cell.x) this.player.setFlipX(cx < this.cell.x);
    this.marker.setVisible(false);

    if (c.locked) {
      log(MAP_STRINGS.locked);
      return;
    }
    if (this.scene.manager.getScene(CONTAINER_SCENE)) {
      this.scene.launch(CONTAINER_SCENE, { container: c, locationSeed: map.seed, danger: this.danger });
      const win = this.scene.get(CONTAINER_SCENE);
      const done = (): void => {
        win.events.off(Phaser.Scenes.Events.SHUTDOWN, done);
        win.events.off(Phaser.Scenes.Events.SLEEP, done);
        if (this.sys.isActive()) this.refreshMarks();
      };
      win.events.once(Phaser.Scenes.Events.SHUTDOWN, done);
      win.events.once(Phaser.Scenes.Events.SLEEP, done);
      return;
    }
    log(this.searchToLog(c));
    this.refreshMarks();
  }

  /** Запасной вариант без окна контейнера: генерируем лут и перечисляем найденное. */
  private searchToLog(c: ContainerState): string {
    try {
      openContainer(c, this.map!.seed, this.danger);
    } catch (e) {
      console.warn('Не удалось сгенерировать лут', c.lootTable, e);
      return fmt(MAP_STRINGS.searchFailed, { name: c.name });
    }
    const parts = (c.items ?? []).map((s) => {
      const name = findItemDef(s.defId)?.name ?? s.defId;
      return s.count > 1 ? `${name} ×${s.count}` : name;
    });
    if (c.money) parts.push(fmt(MAP_STRINGS.money, { n: c.money }));
    return parts.length ? fmt(MAP_STRINGS.found, { name: c.name, list: parts.join(', ') }) : fmt(MAP_STRINGS.foundEmpty, { name: c.name });
  }

  /** Строит путь к клетке (или к ближайшей достижимой рядом) от клетки, где персонаж окажется после шага. */
  private goTo(goal: Point): void {
    const map = this.map!;
    this.pendingOpen = undefined;
    const from = this.step ? this.step.to : this.cell;
    if (from.x === goal.x && from.y === goal.y) {
      this.clearPath();
      return;
    }
    const passable = (x: number, y: number) => !this.enemies?.occupied(x, y);
    const res = findPathToNearest(map, from, goal, 6, { passable });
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

  /** Связка карты с контроллером боя. */
  private createCombat(map: MapData, enemies: MapEnemies): CombatController {
    return new CombatController(this, {
      map,
      danger: this.danger,
      enemies,
      playerSprite: this.player,
      playerCell: () => ({ ...this.cell }),
      setPlayerCell: (p) => {
        this.cell = { ...p };
      },
      updateFov: (p) => this.updateFov(p),
      isVisible: (p) => !!this.fog?.isVisible(p.x, p.y),
      followPlayer: (on) => {
        if (on) {
          this.placePlayer(this.cell.x, this.cell.y);
          this.resumeFollow();
        } else this.stopFollow();
      },
      addCorpse: (e, loot) => this.addCorpse(e, loot),
    });
  }

  /** Брожение врагов вне боя; сдвинувшийся враг может заметить игрока. */
  private wander(): void {
    const enemies = this.enemies;
    if (!enemies || !this.combat || this.combat.active || this.combat.inputLocked || this.overlayOpen()) return;
    const player = this.step ? this.step.to : this.cell;
    enemies.wanderStep(
      (x, y) => (x === player.x && y === player.y) || (x === this.cell.x && y === this.cell.y),
      (e) => {
        if (this.fog) enemies.updateVisibility(this.fog);
        // Пока игрок в шаге, проверка будет в arrive().
        if (!this.step) this.combat?.checkNoticed(e);
      },
    );
  }

  /**
   * Тело врага становится контейнером (снаряжение + лут уже в items): тот же механизм пометок и окна контейнера.
   * Звери без лута контейнера не дают — остаётся только спрайт трупа.
   */
  private addCorpse(e: MapEnemy, loot: CorpseLoot | undefined): void {
    if (!loot) return;
    const map = this.map!;
    this.containers.push(loot);
    this.containerAt.set(idx(map, e.c.pos.x, e.c.pos.y), loot);
    this.refreshMarks();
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

/**
 * Если персонаж не создан (карта запущена в dev мимо экрана создания) — игрок по умолчанию,
 * чтобы окна инвентаря и контейнера было с чем работать.
 */
function ensurePlayer(): void {
  if (hasPlayer()) return;
  try {
    const character = newCharacter('Странник');
    setPlayer({ character, inventory: startingKit(character) });
  } catch (e) {
    console.warn('Не удалось создать игрока по умолчанию', e);
  }
}

/** Детерминированный вариант рисунка земли для клетки (хеш координат и сида). */
function variantAt(seed: number, x: number, y: number): number {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ seed;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) % GROUND_VARIANTS;
}

/** Маска сторон, где рядом с провалом не провал (край карты считается провалом — без кромки). */
function chasmOpenMask(map: MapData, x: number, y: number): number {
  const open = (nx: number, ny: number) =>
    nx >= 0 && ny >= 0 && nx < map.width && ny < map.height && map.ground[idx(map, nx, ny)] !== Ground.Chasm;
  return (
    (open(x, y - 1) ? CHASM_N : 0) |
    (open(x + 1, y) ? CHASM_E : 0) |
    (open(x, y + 1) ? CHASM_S : 0) |
    (open(x - 1, y) ? CHASM_W : 0)
  );
}
