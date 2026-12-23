import Phaser from 'phaser';
import { t } from '../core/i18n';
import { pushBackHandler } from '../platform/back';
import { containerName } from '../world/names';
import { cssSize, fitCamera, getDpr, getSafeArea } from '../platform/display';
import { addXp, newCharacter, skillValue } from '../model/character';
import { findItemDef } from '../model/content';
import { openContainer } from '../model/loot';
import { getPlayer, hasPlayer, notifyPlayerChanged, playerEvents, setPlayer, startingKit } from '../model/session';
import { countItem } from '../model/inventory';
import { skillCheckXp } from '../model/leveling';
import { attemptLockpick, LOCKPICK_MINUTES } from '../rules/lockpick';
import { setRestGate } from '../rules/rest';
import type { ContainerState } from '../model/types';
import { findPath, findPathToNearest } from '../rules/pathfinding';
import { log } from '../ui/events';
import { generateLocationAsync } from '../worldgen';
import { chapterContainers, containerCells, findCars, indexContainers, isEmptied, locationContainers } from '../worldgen/containers';
import { type MapData, type Point, Ground, Prop, TILE_SIZE, idx, inBounds, isWalkable } from '../worldgen/types';
import { defaultSpawnTable, locationSpawns, zoneSpawnTable } from '../worldgen/spawn';
import { locationZone } from '../world/zoneState';
import { storyLocationSpec } from '../world/zones';
import { CombatController } from './map/CombatController';
import type { CorpseLoot } from './map/combatApi';
import { ContainerMarks } from './map/ContainerMarks';
import { MapEnemies, type MapEnemy } from './map/Enemies';
import { spawnAllies as placeAllies } from './map/Allies';
import { MapNpcs, NPC_OVERLAYS, currentLocationId, type MapNpc } from './map/Npcs';
import {
  DEFAULT_DANGER,
  DEFAULT_ZOOM_INDEX,
  HUD_HEIGHT_RATIO,
  MOVE_SPEED,
  NEW_GAME_MAP_SIZE,
  ZOOM_LEVELS,
} from './map/constants';
import { FogOfWar } from './map/FogOfWar';
import { applyContainerDiff, exploredMask, killedSet, spawnKillId, writeLocationDiff } from './map/LocationPersistence';
import { ExitMarks, confirmOverMap, leaveToWorld } from './map/Transitions';
import { advanceTime, gameEvents, getGame, hasGame, locationDiff, setCurrentLocation } from '../model/game';
import { combatEvents } from '../ui/combatEvents';
import { mapInsets } from '../ui/combat/layout';
import { isEncounterId } from '../world/travel';
import { WORLD_STRINGS } from '../world/strings';
import type { GenerateParams } from '../worldgen/types';
import { MapInput } from './map/MapInput';
import { loadHandmade, type HandmadeMap } from '../maps/handmade';
import { locationSpawnsEnemies, pendingObjects, placeLocationPois, poiContainers } from '../world/pois';
import { MapFx } from './map/MapFx';
import { powerOn } from '../fx/transition';
import type { Interactive } from '../fx/proximity';
import { isStoryEnemyFlag, knownQuestDefs, storySpawns } from '../world/storySpawns';
import { syncStoryEnemies } from './map/StoryEnemies';
import { MapForces } from './map/StoryForces';
import { MapScenario } from './map/Scenario';
import { applyScenarioProps, scenarioFor } from '../world/scenarios';
import { StormFx } from './map/StormFx';
import { getWeather } from '../rules/weather';
import { DEFAULT_FOV_RADIUS } from '../rules/fov';
import { STORM_SIGHT } from '../rules/combat/abilities';
import { stormSightOf } from '../model/effects';
import { isForceFlag } from '../world/storyForces';
import { questEvents } from '../quests/engine';
import { MapPois, MapSigns } from './map/Pois';
import type { LocationDef } from '../model/gameState';
import type { TutorialMapApi } from '../tutorial/mapApi';
import { GROUND_DESCRIPTIONS, MAP_STRINGS, PROP_DESCRIPTIONS, fmt } from './map/strings';
import {
  CAR_H_KEYS,
  CAR_V_KEY,
  GROUND_VARIANTS,
  MARKER_KEY,
  playerTextureKey,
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
  /** Локация из getGame().world (M5): карта строится по её kind/seed/size/danger, поверх — LocationDiff. */
  locationId?: string;
  /** Пришли с глобальной карты — на вход; иначе («Продолжить») — на сохранённую позицию. */
  fromWorld?: boolean;
}

/** Ключ сцены окна контейнера (сессия экранов); если её нет — найденное пишется в лог. */
const CONTAINER_SCENE = 'Container';

interface Step {
  from: Point;
  to: Point;
  elapsed: number;
  duration: number;
}

const DEPTH = { ground: 0, props: 1, cars: 1.5, corpses: 1.75, marks: 1.8, enemies: 1.95, player: 2, fog: 3, signs: 3.5, marker: 4 } as const;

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
  /** Поверх карты лежит интерфейс боя (очередь, кнопки). */
  private combatUi = false;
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
  /** Сюжетные отряды главы (zones.json → forces/allies). */
  private forces?: MapForces;
  /** NPC локации (M4) и действие, которое выполнить, когда подойдём к NPC. */
  private npcs?: MapNpcs;
  private pendingNpc?: { npc: MapNpc; run: (n: MapNpc) => void };
  /** Локация глобальной карты (M5); undefined — карта без мира (dev). */
  private locationId?: string;
  private fromWorld = false;
  /** Сколько врагов дал спавн локации (дальше в списке — NPC, ставшие врагами). */
  private spawnCount = 0;
  /** Выход, к которому идём: по прибытии спрашиваем «Покинуть локацию?». */
  private pendingExit?: Point;
  /** Ручная карта локации (хаб M6) — вместо генератора. */
  private handmade?: HandmadeMap;
  /** Квестовые объекты (проверки навыка) и вывески ручной карты (M6). */
  private pois?: MapPois;
  private signs?: MapSigns;
  /** Объект, к которому идём: по прибытии — проверка навыка. */
  private pendingPoi?: Point;
  /** Слой объектов карты: сюда ставятся тайники квестов, взятых прямо на карте. */
  private propsLayer?: Phaser.Tilemaps.TilemapLayer;
  /** Эффекты карты (M7): пыль, подсветка объектов рядом, маркер цели квеста. */
  private mapFx?: MapFx;

  constructor() {
    super('LocalMap');
  }

  init(data: LocalMapData): void {
    // Сид новой игры — единственное место, где нужна «настоящая» случайность; дальше всё от сида.
    this.seed = data.seed ?? crypto.getRandomValues(new Uint32Array(1))[0]!;
    this.danger = data.danger ?? DEFAULT_DANGER;
    this.locationId = data.locationId;
    this.fromWorld = !!data.fromWorld;
    this.spawnCount = 0;
    this.pendingExit = undefined;
    this.handmade = undefined;
    this.pois = undefined;
    this.signs = undefined;
    this.pendingPoi = undefined;
    this.propsLayer = undefined;
    this.mapFx = undefined;
    this.containers = [];
    this.containerAt = new Map();
    this.marks = undefined;
    this.pendingOpen = undefined;
    this.enemies = undefined;
    this.combat = undefined;
    this.forces = undefined;
    this.npcs = undefined;
    this.pendingNpc = undefined;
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

    this.loading = this.add.text(0, 0, t('map.generating'), {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '18px',
      color: '#e8d8b8',
    });
    this.loading.setOrigin(0.5).setResolution(getDpr());
    this.layout();

    const params = this.resolveLocation();
    const seed = this.seed;
    (this.handmade ? Promise.resolve(this.handmade.map) : generateLocationAsync(params))
      .then((map) => {
        // Сцену могли закрыть («Назад») или перезапустить, пока карта генерировалась.
        if (!this.sys.isActive() || this.seed !== seed || this.map) return;
        this.build(map);
      })
      .catch((e: unknown) => {
        console.error('Генерация карты не удалась', e);
        this.loading?.setText(t('map.genFailed'));
      });
  }

  private build(map: MapData): void {
    this.map = map;
    // Квестовые POI (M6): координаты при первом входе, тайники — ящики на карте (до отрисовки).
    const def = this.locationDef();
    if (hasGame()) applyScenarioProps(this.locationId, map, getGame().flags);
    if (def) placeLocationPois(def, map);
    const poiBoxes = def ? poiContainers(def, map) : [];
    this.loading?.destroy();
    this.loading = undefined;
    ensureMapTextures(this);

    const tilemap = this.make.tilemap({ tileWidth: TILE_SIZE, tileHeight: TILE_SIZE, width: map.width, height: map.height });
    const tiles = tilemap.addTilesetImage('tiles', TILESET_KEY, TILE_SIZE, TILE_SIZE, TILE_MARGIN, TILE_SPACING);
    if (!tiles) throw new Error('Тайлсет не создан');
    const ground = tilemap.createBlankLayer('ground', tiles)!.setDepth(DEPTH.ground);
    const props = tilemap.createBlankLayer('props', tiles)!.setDepth(DEPTH.props);
    this.propsLayer = props;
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
    this.player = this.add.image(0, 0, playerTextureKey(getPlayer().character.gender)).setDepth(DEPTH.player);
    this.placePlayer(this.cell.x, this.cell.y);
    this.marker = this.add.image(0, 0, MARKER_KEY).setDepth(DEPTH.marker).setVisible(false);
    this.tweens.add({ targets: this.marker, alpha: 0.35, duration: 500, yoyo: true, repeat: -1 });

    this.fog = new FogOfWar(map, fogLayer);
    if (getWeather() === 'storm') {
      new StormFx(this, DEPTH.fog + 0.2);
      log(t('map.storm'));
    }
    const boxCells = new Set(poiBoxes.map((c) => idx(map, c.x, c.y)));
    const base = [...chapterContainers(locationContainers(map, this.danger), def && hasGame() ? locationZone(getGame().world, def)?.chapter : undefined).filter((c) => !boxCells.has(idx(map, c.x, c.y))), ...poiBoxes];
    this.containers = applyContainerDiff(base, this.savedDiff());
    this.containerAt = indexContainers(map, this.containers);
    this.marks = new ContainerMarks(this, map, this.containers, DEPTH.marks);
    // Зоны глав 2–10 — свои таблицы (zoneTables в spawns.json), zone_ch1 — старые по опасности.
    const spawnTable =
      (def && hasGame() && zoneSpawnTable({ zoneId: locationZone(getGame().world, def)?.id, locationName: def.name, flags: getGame().flags })) ||
      defaultSpawnTable();
    const ordinary = locationSpawnsEnemies(def, this.handmade?.spawns) ? locationSpawns(map, this.danger, map.seed, spawnTable) : [];
    // Сюжетный босс и враги под цели kill квестов (если обычный спавн их не дал) — в конце списка.
    const extra =
      def && locationSpawnsEnemies(def, this.handmade?.spawns)
        ? storySpawns(def, map, ordinary, knownQuestDefs(), (x, y) => this.containerAt.has(idx(map, x, y)) || !!def.pois?.some((p) => p.x === x && p.y === y))
        : [];
    const spawns = [...ordinary, ...extra];
    this.enemies = new MapEnemies(this, map, spawns, DEPTH.enemies, DEPTH.corpses);
    this.pois = new MapPois(this, def, map, DEPTH.marks);
    if (this.handmade) this.signs = new MapSigns(this, this.handmade.signs, DEPTH.signs);
    this.restoreLocation(map, this.enemies);
    // Сон из КПК: нельзя, пока в поле зрения живой враг (или идёт бой).
    setRestGate(() =>
      this.combat?.engaged || this.enemies?.list.some((e) => e.c.alive && e.c.faction === 'hostile' && this.fog?.isVisible(e.c.pos.x, e.c.pos.y))
        ? 'pda.sleep.enemies'
        : null,
    );
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => setRestGate(null));
    // Сюжетные флаги (пульт охраны, тревога в бункере): босс, турели, волна охраны — сразу и при смене флага.
    if (def && locationSpawnsEnemies(def, this.handmade?.spawns)) {
      const enemies = this.enemies;
      const blocked = (x: number, y: number): boolean => this.containerAt.has(idx(map, x, y)) || !!def.pois?.some((p) => p.x === x && p.y === y);
      const syncStory = (): void => {
        this.spawnCount = syncStoryEnemies({ def, map, enemies, ordinary, spawnCount: this.spawnCount, blocked });
        if (this.fog) enemies.updateVisibility(this.fog);
      };
      syncStory();
      const offStory = gameEvents.on('flagChanged', ({ name }) => isStoryEnemyFlag(name) && syncStory());
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, offStory);
    }
    this.npcs = this.createNpcs(map, this.enemies);
    this.combat = this.createCombat(map, this.enemies);
    this.mapFx = this.createMapFx(map);
    this.forces = this.createForces(map, this.enemies);
    this.createScenario(map, this.enemies);
    this.updateFov(this.cell);
    this.time.addEvent({ delay: WANDER_TICK_MS, loop: true, callback: () => this.wander() });
    // Окно контейнера забирает предметы и сообщает об этом — обновляем пометки «пусто».
    const offPlayer = playerEvents.on('changed', () => this.refreshMarks());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, offPlayer);
    // В бою поверх карты лежат очередь и кнопки — границы камеры другие.
    const offMode = combatEvents.on('combatMode', (on) => {
      this.combatUi = on;
      this.layout();
    });
    this.combatUi = false;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, offMode);
    // Квест, взятый прямо здесь (дверь бункера → терминал, Расти → насос), сразу ставит свои POI.
    const offQuest = questEvents.on('started', () => this.syncQuestPois());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, offQuest);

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
    powerOn(this);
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
      if (this.occupiedAt(to.x, to.y)) return false;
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
    if (!isWalkable(map, next.x, next.y) || this.occupiedAt(next.x, next.y)) {
      // Карта могла измениться (двери, NPC — позже): перестраиваем путь к той же цели.
      this.path = [];
      const pending = this.pendingOpen;
      const pendingNpc = this.pendingNpc;
      if (pending) this.approach(pending);
      else if (pendingNpc) this.approachNpc(pendingNpc.npc, pendingNpc.run);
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
    this.mapFx?.step(this.cell);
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
      const npcAct = this.pendingNpc;
      this.clearPath();
      const pending = this.pendingOpen;
      this.pendingOpen = undefined;
      if (pending && this.isNear(pending, this.cell)) this.openAt(pending);
      const exit = this.pendingExit;
      this.pendingExit = undefined;
      if (exit && exit.x === this.cell.x && exit.y === this.cell.y) this.askLeave();
      if (npcAct && this.npcs?.list.includes(npcAct.npc) && this.npcs.isNear(npcAct.npc, this.cell)) this.actOnNpc(npcAct.npc, npcAct.run);
      const poiAt = this.pendingPoi;
      this.pendingPoi = undefined;
      const poi = poiAt && this.pois?.at(poiAt);
      if (poi && Math.max(Math.abs(poi.x - this.cell.x), Math.abs(poi.y - this.cell.y)) <= 1) this.pois!.check(poi);
    }
  }

  private updateFov(origin: Point): void {
    if (!this.fog) return;
    // Буря (гл. 5) режет обзор и вне боя; очки бури смягчают.
    this.fog.radius = DEFAULT_FOV_RADIUS - (getWeather() === 'storm' && hasGame() ? stormSightOf(getPlayer().inventory, STORM_SIGHT) : 0);
    this.fog.flares = this.combat?.exposed() ?? [];
    this.fog.update(origin);
    this.mapFx?.refresh(origin);
    this.marks?.redraw(this.fog);
    this.enemies?.updateVisibility(this.fog, origin);
    this.npcs?.updateVisibility(this.fog, origin);
    this.pois?.updateVisibility(this.fog);
    if (this.map) this.signs?.updateVisibility(this.fog.explored, this.map.width);
  }

  /**
   * Новые POI текущей локации (квест взят, пока игрок на карте): координаты, тайники на карту,
   * маркеры объектов. NPC из таких POI встанут при следующем входе.
   */
  private syncQuestPois(): void {
    const def = this.locationDef();
    const map = this.map;
    // Сцена может стоять на паузе под окном диалога — это не мешает: рисуем сразу, увидим после.
    if (!def || !map || !this.fog) return;
    const placed = placeLocationPois(
      def,
      map,
      (x, y) => this.containerAt.has(idx(map, x, y)) || this.occupiedAt(x, y) || (x === this.cell.x && y === this.cell.y),
    );
    if (placed.length === 0) return;
    for (const box of poiContainers({ ...def, pois: placed }, map)) {
      if (this.containers.some((c) => c.id === box.id)) continue;
      this.propsLayer?.putTileAt(propFrame(Prop.Crate), box.x, box.y);
      this.containers.push(box);
      this.containerAt.set(idx(map, box.x, box.y), box);
    }
    this.pois?.sync(map);
    this.updateFov(this.step ? this.step.to : this.cell);
  }

  /** Клетка занята врагом или NPC (для пути игрока). */
  private occupiedAt(x: number, y: number): boolean {
    return !!this.enemies?.occupied(x, y) || !!this.npcs?.occupied(x, y);
  }

  private refreshMarks(): void {
    if (this.fog) this.marks?.redraw(this.fog);
    this.mapFx?.refresh(this.step ? this.step.to : this.cell);
  }

  /** Поверх карты открыто окно (контейнер) — карта не реагирует на ввод и не двигает игрока. */
  private overlayOpen(): boolean {
    return this.scene.isActive(CONTAINER_SCENE) || NPC_OVERLAYS.some((k) => this.scene.isActive(k));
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

  /**
   * Союзный отряд (§5.10 allyUnit) рядом с клеткой `near` (по умолчанию — с игроком). API для глав:
   * id врагов из content/enemies (`allyUnit: true`), фракция `player_ally`, ИИ по профилю, без приказов.
   */
  spawnAllies(defIds: readonly string[], near?: Point): MapEnemy[] {
    const map = this.map;
    if (!map || !this.enemies) return [];
    const at = near ?? (this.step ? this.step.to : this.cell);
    const here = this.step ? this.step.to : this.cell;
    const out = placeAllies(this.enemies, map, defIds, at, (x, y) => (x === here.x && y === here.y) || this.occupiedAt(x, y) || this.containerAt.has(idx(map, x, y)));
    if (this.fog) this.enemies.updateVisibility(this.fog, here);
    return out;
  }

  /** Только dev: перехватчик тапа по клетке (телепорт из debug-меню); true — тап поглощён. */
  debugTapHook?: (cell: Point) => boolean;

  /** Только dev: доступ к внутренностям сцены для src/debug (карта, туман, враги, бой, телепорт). */
  debugApi() {
    if (!import.meta.env.DEV) return undefined;
    return {
      map: this.map,
      fog: this.fog,
      enemies: this.enemies,
      combat: this.combat,
      locationId: this.locationId,
      cell: () => ({ ...this.cell }),
      /** Мгновенно переставить игрока в клетку и пересчитать туман. */
      teleport: (p: Point): boolean => {
        const map = this.map;
        if (!map || !inBounds(map, p.x, p.y) || !isWalkable(map, p.x, p.y)) return false;
        this.step = undefined;
        this.clearPath();
        this.pendingOpen = undefined;
        this.cell = { ...p };
        this.placePlayer(p.x, p.y);
        this.updateFov(p);
        this.resumeFollow();
        return true;
      },
      refreshFov: () => this.updateFov(this.step ? this.step.to : this.cell),
      saveLocation: () => this.saveLocation(),
    };
  }

  /**
   * Туториал (src/tutorial): где на экране клетки, NPC, выходы и враги; поставить ящик POI и
   * учебного врага. undefined — карта ещё строится. Координаты экрана — CSS px (как у сцен HUD).
   */
  tutorialApi(): TutorialMapApi | undefined {
    const map = this.map;
    if (!map || !this.fog || !this.enemies || !this.npcs) return undefined;
    const cam = this.cameras.main;
    const here = (): Point => (this.step ? this.step.to : this.cell);
    return {
      mapRef: map,
      locationId: this.locationId,
      playerCell: () => ({ ...here() }),
      moving: () => !!this.step || this.path.length > 0,
      // engaged, а не active: после смерти врага, пока доигрывается бой, туториал не должен спавнить новую крысу.
      inCombat: () => !!this.combat?.engaged,
      cellRect: (p) => {
        const dpr = getDpr();
        const k = cam.zoom / dpr;
        return {
          x: (p.x * TILE_SIZE - cam.worldView.x) * k + cam.x / dpr,
          y: (p.y * TILE_SIZE - cam.worldView.y) * k + cam.y / dpr,
          w: TILE_SIZE * k,
          h: TILE_SIZE * k,
        };
      },
      viewRect: () => ({ x: cam.x / getDpr(), y: cam.y / getDpr(), w: cam.width / getDpr(), h: cam.height / getDpr() }),
      npcCell: (id) => {
        const n = this.npcs?.byId(id);
        return n ? { ...n.place } : undefined;
      },
      nearestExit: () => {
        const from = here();
        let best: Point | undefined;
        let bestD = Infinity;
        for (const e of map.exits) {
          const d = Math.max(Math.abs(e.x - from.x), Math.abs(e.y - from.y));
          if (d < bestD) [best, bestD] = [e, d];
        }
        return best ? { ...best } : undefined;
      },
      enemyCell: (groupId) => {
        const e = this.enemies?.list.find((x) => x.groupId === groupId && x.c.alive);
        return e ? { ...e.c.pos } : undefined;
      },
      containerCell: (id) => {
        const c = this.containers.find((x) => x.id === id);
        return c ? { x: c.x, y: c.y } : undefined;
      },
      freeCellNear: (minD, maxD) => {
        const from = here();
        const seen = new Set<number>([idx(map, from.x, from.y)]);
        let ring: Point[] = [from];
        const out: Point[] = [];
        for (let d = 1; d <= maxD && ring.length; d++) {
          const next: Point[] = [];
          for (const c of ring)
            for (let dy = -1; dy <= 1; dy++)
              for (let dx = -1; dx <= 1; dx++) {
                const x = c.x + dx;
                const y = c.y + dy;
                if (!inBounds(map, x, y) || seen.has(idx(map, x, y)) || !isWalkable(map, x, y)) continue;
                seen.add(idx(map, x, y));
                next.push({ x, y });
                const free =
                  !this.containerAt.has(idx(map, x, y)) && !this.occupiedAt(x, y) && !this.isExit({ x, y }) && !(x === map.entrance.x && y === map.entrance.y);
                if (d >= minD && free) out.push({ x, y });
              }
          ring = next;
        }
        // Ближе к середине диапазона, на экране и в поле зрения — первыми.
        const mid = (minD + maxD) / 2;
        const v = cam.worldView;
        const onScreen = (p: Point) =>
          p.x * TILE_SIZE >= v.x + TILE_SIZE && (p.x + 1) * TILE_SIZE <= v.right - TILE_SIZE && p.y * TILE_SIZE >= v.y + TILE_SIZE && (p.y + 1) * TILE_SIZE <= v.bottom - TILE_SIZE;
        const score = (p: Point) => {
          const d = Math.max(Math.abs(p.x - from.x), Math.abs(p.y - from.y));
          // У края карты камера не центрирует клетку: её закроют HUD и очередь ходов.
          const edge = Math.min(p.x, p.y, map.width - 1 - p.x, map.height - 1 - p.y) < 3 ? 8 : 0;
          return Math.abs(d - mid) + (this.fog?.isVisible(p.x, p.y) ? 0 : 3) + (onScreen(p) ? 0 : 6) + edge;
        };
        out.sort((a, b) => score(a) - score(b));
        return out[0];
      },
      spawnPoiCrate: (poi) => {
        const def = this.locationDef();
        if (!def || poi.x === undefined || poi.y === undefined) return false;
        const id = `poi:${poi.id}`;
        if (this.containers.some((c) => c.id === id)) return true;
        const [box] = poiContainers({ ...def, pois: [poi] }, map);
        if (!box) return false;
        this.propsLayer?.putTileAt(propFrame(Prop.Crate), box.x, box.y);
        this.containers.push(box);
        this.containerAt.set(idx(map, box.x, box.y), box);
        this.updateFov(here());
        return true;
      },
      spawnEnemy: (enemyDefId, at, groupId) => {
        const e = this.enemies?.add({ enemyDefId, pos: { ...at }, groupId }, groupId);
        if (!e) return false;
        if (this.fog) this.enemies?.updateVisibility(this.fog);
        return true;
      },
    };
  }

  private onTap(screenX: number, screenY: number): void {
    if (this.overlayOpen()) return;
    this.pendingPoi = undefined;
    const at = this.cellAt(screenX, screenY);
    if (!at) return;
    if (import.meta.env.DEV && this.debugTapHook?.(at)) return;
    const map = this.map!;
    if (this.combat?.active || this.combat?.inputLocked) {
      // Тап по NPC в бою — нападение на него (essential — отказ в лог).
      const npcHit = this.combat.active && !this.combat.inputLocked ? this.npcs?.at(at) : undefined;
      if (npcHit && this.fog?.isVisible(at.x, at.y)) this.npcs!.attack(npcHit);
      else this.combat.onTap(at);
      return;
    }
    const enemy = this.enemies?.at(at);
    // Союзный отряд (allyUnit) — не цель: тап по нему ничего не делает.
    if (enemy?.c.faction === 'player_ally') return;
    if (enemy && this.fog?.isVisible(at.x, at.y) && !enemy.c.hidden) {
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
    const npc = this.npcs?.at(at);
    if (npc && this.fog?.isVisible(at.x, at.y)) {
      this.approachNpc(npc, (n) => this.npcs?.interact(n));
      return;
    }
    // Квестовый объект (M6): тап, как и долгий тап, — подойти и взаимодействовать.
    const poi = this.fog?.explored[idx(map, at.x, at.y)] ? this.pois?.at(at) : undefined;
    if (poi) {
      this.approachPoi(poi);
      return;
    }
    this.pendingExit = undefined;
    if (this.isExit(at)) {
      this.approachExit(at);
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
    const npc = this.npcs?.at(at);
    if (npc && this.fog?.isVisible(at.x, at.y) && !this.combat?.active) {
      this.npcs!.openMenu(npc, (run) => this.approachNpc(npc, run));
      return;
    }
    const poi = this.fog?.explored[idx(this.map!, at.x, at.y)] ? this.pois?.at(at) : undefined;
    if (poi && !this.combat?.active) {
      log(this.pois!.describe(poi));
      this.approachPoi(poi);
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
          if (this.occupiedAt(x, y)) continue;
          const path = x === from.x && y === from.y ? [] : findPath(map, from, { x, y }, { passable: (px, py) => !this.occupiedAt(px, py) });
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
    this.pendingNpc = undefined;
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

    if (c.locked && !this.tryUnlock(c)) return;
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

  /** Взлом запертого контейнера навыком Взлом или ключом. true — открыт, можно заглянуть. */
  private tryUnlock(c: ContainerState): boolean {
    const lock = c.locked!;
    const player = getPlayer();
    const skill = skillValue(player.character, 'lockpick');
    const res = attemptLockpick(lock, skill, (id) => countItem(player.inventory, id) > 0, {
      location: this.map!.seed,
      container: c.id,
    });
    if (res.kind === 'retryLater') {
      log(t('map.lockpickRetry', { chance: res.chance }));
      return false;
    }
    if (hasGame()) advanceTime(LOCKPICK_MINUTES);
    if (res.kind === 'failed') {
      log(t('map.lockpickFail', { chance: res.chance }));
      this.persistLock(c);
      return false;
    }
    delete c.locked;
    if (res.kind === 'key') {
      log(t('map.lockpickKey', { key: findItemDef(lock.keyId!)?.name ?? lock.keyId! }));
    } else {
      const xp = skillCheckXp(lock.difficulty);
      const { levelsGained } = addXp(player.character, xp);
      log(t('map.lockpickOk', { chance: res.chance, xp }));
      if (levelsGained > 0) notifyPlayerChanged();
    }
    this.persistLock(c);
    this.refreshMarks();
    return true;
  }

  /** Состояние замка (открыт / неудачная попытка) — в изменения локации, чтобы пережить уход. */
  private persistLock(c: ContainerState): void {
    if (!hasGame() || !this.locationId) return;
    locationDiff(this.locationId).containers[c.id] = structuredClone(c);
  }

  /** Запасной вариант без окна контейнера: генерируем лут и перечисляем найденное. */
  private searchToLog(c: ContainerState): string {
    try {
      openContainer(c, this.map!.seed, this.danger);
    } catch (e) {
      console.warn('Не удалось сгенерировать лут', c.lootTable, e);
      return fmt(MAP_STRINGS.searchFailed, { name: containerName(c.name) });
    }
    const parts = (c.items ?? []).map((s) => {
      const name = findItemDef(s.defId)?.name ?? s.defId;
      return s.count > 1 ? `${name} ×${s.count}` : name;
    });
    if (c.money) parts.push(fmt(MAP_STRINGS.money, { n: c.money }));
    return parts.length ? fmt(MAP_STRINGS.found, { name: containerName(c.name), list: parts.join(', ') }) : fmt(MAP_STRINGS.foundEmpty, { name: containerName(c.name) });
  }

  /** Строит путь к клетке (или к ближайшей достижимой рядом) от клетки, где персонаж окажется после шага. */
  private goTo(goal: Point): void {
    const map = this.map!;
    this.pendingOpen = undefined;
    this.pendingNpc = undefined;
    this.pendingPoi = undefined;
    const from = this.step ? this.step.to : this.cell;
    if (from.x === goal.x && from.y === goal.y) {
      this.clearPath();
      return;
    }
    const passable = (x: number, y: number) => !this.occupiedAt(x, y);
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
    this.pendingNpc = undefined;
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

  /** Подойти к квестовому объекту и проверить навык (рядом — сразу). */
  private approachPoi(at: Point): void {
    const from = this.step ? this.step.to : this.cell;
    if (!this.step && Math.max(Math.abs(at.x - from.x), Math.abs(at.y - from.y)) <= 1) {
      this.clearPath();
      const poi = this.pois?.at(at);
      if (poi) this.pois!.check(poi);
      return;
    }
    this.goTo(at);
    if (this.target) this.pendingPoi = { ...at };
    else log(MAP_STRINGS.noPath);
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

  /** Сценарий по флагам (осада Колодца): волны с союзниками, пересборка карты, когда он кончился. */
  private createScenario(map: MapData, enemies: MapEnemies): void {
    const locationId = this.locationId;
    if (!locationId || !hasGame() || !scenarioFor(locationId)) return;
    new MapScenario(this, {
      locationId,
      map,
      enemies,
      playerCell: () => ({ ...(this.step ? this.step.to : this.cell) }),
      blocked: (x, y) => this.containerAt.has(idx(map, x, y)) || this.occupiedAt(x, y),
      spawnAllies: (ids, near) => this.spawnAllies(ids, near),
      engaged: () => !!this.combat?.engaged,
      overlayOpen: () => this.overlayOpen(),
      ambush: (list) => {
        // Игрок мог быть посреди шага: бой начинается с клетки, куда он шёл.
        if (this.step) {
          this.cell = this.step.to;
          this.step = undefined;
          this.placePlayer(this.cell.x, this.cell.y);
        }
        this.clearPath();
        this.pendingOpen = undefined;
        this.combat?.ambush(list);
      },
      refreshFov: () => this.updateFov(this.step ? this.step.to : this.cell),
      rebuild: () => {
        this.saveLocation();
        this.scene.restart({ locationId, fromWorld: false } satisfies LocalMapData);
      },
    });
  }

  /** Сюжетные отряды главы: выходят и уходят по флагам, разбитые — ставят свой флаг (docs/story/forces.md). */
  private createForces(map: MapData, enemies: MapEnemies): MapForces | undefined {
    const def = this.locationDef();
    const spec = def && storyLocationSpec(def.id);
    if (!def || !(spec?.forces || spec?.allies || spec?.forceMods)) return undefined;
    const forces = new MapForces({
      def,
      map,
      enemies,
      killed: killedSet(this.savedDiff()),
      corpses: () => this.containers,
      blocked: (x, y) =>
        this.containerAt.has(idx(map, x, y)) ||
        !!this.npcs?.occupied(x, y) ||
        (x === this.cell.x && y === this.cell.y) ||
        !!def.pois?.some((p) => p.x === x && p.y === y),
      spawnAllies: (ids, near) => this.spawnAllies(ids, near),
      inCombat: () => !!this.combat?.active,
    });
    const sync = (): void => {
      forces.sync();
      if (this.fog) enemies.updateVisibility(this.fog);
    };
    const offs = [gameEvents.on('flagChanged', ({ name }) => isForceFlag(name) && sync()), combatEvents.on('combatEnd', sync)];
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => offs.forEach((off) => off()));
    return forces;
  }

  /** Эффекты карты (M7, src/scenes/map/MapFx.ts). */
  private createMapFx(map: MapData): MapFx {
    return new MapFx(
      this,
      {
        locationDef: () => this.locationDef(),
        interactives: () => {
          const out: Interactive[] = [];
          for (const c of this.containers) if (!isEmptied(c)) out.push({ x: c.x, y: c.y, w: containerCells(map, c).length, kind: 'container' });
          for (const n of this.npcs?.list ?? []) out.push({ x: n.place.x, y: n.place.y, kind: 'npc' });
          const def = this.locationDef();
          if (def) for (const p of pendingObjects(def, map)) out.push({ x: p.x, y: p.y, kind: 'poi' });
          if (this.locationId) for (const e of map.exits) out.push({ x: e.x, y: e.y, kind: 'exit' });
          return out;
        },
        isVisible: (x, y) => !!this.fog?.isVisible(x, y),
        npcCell: (id) => {
          const n = this.npcs?.byId(id);
          return n ? { x: n.place.x, y: n.place.y } : undefined;
        },
        inCombat: () => !!this.combat?.active,
      },
      { dust: DEPTH.player - 0.02, highlight: DEPTH.marks + 0.05, marker: DEPTH.marker + 0.1 },
    );
  }

  /** NPC локации (M4): размещение, спрайты, разговор/торговля/нападение — src/scenes/map/Npcs.ts. */
  private createNpcs(map: MapData, enemies: MapEnemies): MapNpcs {
    return new MapNpcs(
      this,
      {
        map,
        locationId: this.locationId ?? currentLocationId(),
        enemies,
        blocked: (x, y) => this.containerAt.has(idx(map, x, y)) || enemies.occupied(x, y),
        playerCell: () => ({ ...this.cell }),
        attack: (e) => this.combat?.attackFromPeace(e),
        inCombat: () => !!this.combat?.active,
        refreshFov: () => this.updateFov(this.step ? this.step.to : this.cell),
      },
      DEPTH.enemies,
    );
  }

  /** Подойти к NPC и, оказавшись рядом, выполнить действие (разговор, торговля, доска). */
  private approachNpc(npc: MapNpc, run: (n: MapNpc) => void): void {
    if (!this.npcs) return;
    const from = this.step ? this.step.to : this.cell;
    if (!this.step && this.npcs.isNear(npc, from)) {
      this.clearPath();
      this.pendingOpen = undefined;
      this.actOnNpc(npc, run);
      return;
    }
    const res = this.npcs.pathTo(npc, from, (x, y) => !this.occupiedAt(x, y));
    if (!res) {
      this.clearPath();
      this.flashMarker(npc.place);
      log(MAP_STRINGS.noPath);
      return;
    }
    this.pendingOpen = undefined;
    this.path = res.path;
    this.target = res.goal;
    this.pendingNpc = { npc, run };
    if (res.path.length > 0) this.marker.setPosition((npc.place.x + 0.5) * TILE_SIZE, (npc.place.y + 0.5) * TILE_SIZE).setTint(0x90e070).setVisible(true);
  }

  private actOnNpc(npc: MapNpc, run: (n: MapNpc) => void): void {
    this.marker.setVisible(false);
    if (npc.place.x !== this.cell.x) this.player.setFlipX(npc.place.x < this.cell.x);
    this.npcs?.face(npc, this.cell);
    run(npc);
  }

  /** Брожение врагов вне боя; сдвинувшийся враг может заметить игрока. */
  private wander(): void {
    const enemies = this.enemies;
    if (!enemies || !this.combat || this.combat.active || this.combat.inputLocked || this.overlayOpen()) return;
    const player = this.step ? this.step.to : this.cell;
    enemies.wanderStep(
      (x, y) => (x === player.x && y === player.y) || (x === this.cell.x && y === this.cell.y) || !!this.npcs?.occupied(x, y),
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

  /** Камера карты: область над HUD, зум = DPR × уровень, границы — края карты с запасом под интерфейс. */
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
    // Запас за краем карты: крайние клетки можно вывести из-под очереди ходов и боевых кнопок.
    const k = getDpr() / cam.zoom;
    const inset = mapInsets(this.combatUi, getSafeArea());
    cam.setBounds(
      -inset.left * k,
      -inset.top * k,
      this.map.width * TILE_SIZE + (inset.left + inset.right) * k,
      this.map.height * TILE_SIZE + (inset.top + inset.bottom) * k,
    );
    if (this.following) cam.centerOn(this.player.x, this.player.y);
  }

  // ── Локация глобальной карты и переходы (M5) ───────────────────

  /** Параметры генерации: из LocationDef текущей локации мира или запасные (dev без мира). */
  private resolveLocation(): GenerateParams {
    const g = hasGame() ? getGame() : undefined;
    const id = this.locationId ?? g?.currentLocation;
    const def = g && id ? g.world.locations[id] : undefined;
    if (!g || !def) {
      this.locationId = undefined;
      return { kind: 'wasteland', seed: this.seed, width: NEW_GAME_MAP_SIZE, height: NEW_GAME_MAP_SIZE, danger: this.danger };
    }
    this.locationId = def.id;
    if (def.handmadeMap) {
      try {
        this.handmade = loadHandmade(def.handmadeMap);
      } catch (e) {
        console.error('Ручная карта не загрузилась, генерируем', def.handmadeMap, e);
      }
    }
    def.discovered = true;
    def.visited = true;
    if (g.currentLocation !== def.id) setCurrentLocation(def.id);
    this.seed = def.seed;
    this.danger = def.danger;
    // def.pois размещаются после генерации (build → placeLocationPois), ручная карта — this.handmade.
    return { kind: def.kind, seed: def.seed, width: def.width, height: def.height, danger: def.danger, ...(def.preset ? { preset: def.preset } : {}) };
  }

  /** LocationDef текущей локации мира (undefined — dev-карта без мира). */
  private locationDef(): LocationDef | undefined {
    if (!this.locationId || !hasGame()) return undefined;
    return getGame().world.locations[this.locationId];
  }

  /** Сохранённые изменения локации (у временных встреч их нет). */
  private savedDiff() {
    if (!this.locationId || !hasGame() || isEncounterId(this.locationId)) return undefined;
    return getGame().locations[this.locationId];
  }

  /**
   * Поверх свежей карты — сохранённое: убитые враги лежат трупами, туман войны, позиция игрока
   * («Продолжить»; с глобальной карты — вход). Подсветка выходов, сохранение по таймеру и при уходе,
   * бегство с края в бою уводит на глобальную карту.
   */
  private restoreLocation(map: MapData, enemies: MapEnemies): void {
    this.spawnCount = enemies.list.length;
    const diff = this.savedDiff();
    const killed = killedSet(diff);
    enemies.list.forEach((e, i) => {
      if (!killed.has(spawnKillId(e.groupId, i))) return;
      e.c.alive = false;
      e.c.hp = 0;
      const corpse = this.containers.find((c) => c.id === `corpse:${e.c.id}`);
      if (corpse) e.c.pos = { x: corpse.x, y: corpse.y };
      e.sprite.setAngle(e.sprite.flipX ? -90 : 90).setAlpha(0.85);
      enemies.snap(e);
    });
    if (diff?.explored) this.fog?.explored.set(exploredMask(diff, map.width * map.height));
    const pos = diff?.playerPos;
    if (!this.fromWorld && pos && isWalkable(map, pos.x, pos.y)) {
      this.cell = { ...pos };
      this.placePlayer(pos.x, pos.y);
    }
    if (!this.locationId) return;
    new ExitMarks(this, map, map.exits, DEPTH.marker - 0.5);
    this.time.addEvent({ delay: 5000, loop: true, callback: () => this.saveLocation() });
    const offCombat = combatEvents.on('combatEnd', ({ outcome }) => {
      if (outcome !== 'fled') return;
      log(WORLD_STRINGS.fled);
      this.time.delayedCall(600, () => this.leaveLocation());
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      offCombat();
      this.saveLocation();
    });
  }

  /** Записать изменения локации в GameState (уход, автосохранение, таймер). */
  saveLocation(): void {
    const map = this.map;
    if (!map || !this.fog || !this.locationId || !hasGame() || isEncounterId(this.locationId)) return;
    if (!getGame().world.locations[this.locationId]) return;
    const killed: string[] = [];
    this.enemies?.list.forEach((e, i) => {
      if (i < this.spawnCount && !e.c.alive) killed.push(spawnKillId(e.groupId, i));
    });
    if (this.forces) killed.push(...this.forces.killedIds());
    const pos = this.step ? this.step.to : this.cell;
    writeLocationDiff(locationDiff(this.locationId), { containers: this.containers, killed, explored: this.fog.explored, playerPos: pos });
  }

  private isExit(p: Point): boolean {
    return !!this.locationId && !!this.map?.exits.some((e) => e.x === p.x && e.y === p.y);
  }

  /** Тап по выходу: подойти, по прибытии — «Покинуть локацию?». */
  private approachExit(at: Point): void {
    const from = this.step ? this.step.to : this.cell;
    if (!this.step && from.x === at.x && from.y === at.y) {
      this.clearPath();
      this.askLeave();
      return;
    }
    this.goTo(at);
    if (this.target && this.target.x === at.x && this.target.y === at.y) this.pendingExit = { ...at };
    else log(MAP_STRINGS.noPath);
  }

  private askLeave(): void {
    if (this.combat?.active) {
      log(WORLD_STRINGS.leaveCombat);
      return;
    }
    confirmOverMap(this, {
      title: WORLD_STRINGS.leaveTitle,
      text: WORLD_STRINGS.leaveConfirm,
      options: [
        { label: WORLD_STRINGS.stay, action: () => undefined },
        { label: WORLD_STRINGS.leave, action: () => this.leaveLocation() },
      ],
      cancel: () => undefined,
    });
  }

  /** Уйти на глобальную карту: записать изменения, автосохранение, сцена карты мира. */
  private leaveLocation(): void {
    if (!this.sys.isActive() && !this.sys.isPaused()) return;
    this.saveLocation();
    const id = this.locationId;
    // Уже записано — при SHUTDOWN не перезаписывать (встреча к тому времени удалена).
    this.locationId = undefined;
    leaveToWorld(this, id);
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
    const character = newCharacter(t('create.defaultName'));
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
