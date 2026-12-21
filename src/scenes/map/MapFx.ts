/**
 * Эффекты локальной карты вне боя (M7): пыль из-под ног, подсветка интерактивных объектов рядом
 * с игроком, маркер цели отслеживаемого квеста. Сцена карты отдаёт сюда клетку игрока при каждом
 * пересчёте поля зрения (`refresh`) и шаге (`step`); остальное модуль берёт через MapFxHost.
 */
import Phaser from 'phaser';
import { gameEvents, hasGame } from '../../model/game';
import { questEvents, TRACKED_FLAG } from '../../quests/engine';
import * as quests from '../../quests';
import { ParticleLayer } from '../../fx/layer';
import { dustPreset } from '../../fx/particles';
import { ProximityHighlight, nearInteractives, type Interactive } from '../../fx/proximity';
import { QuestMarker, questPoint } from '../../fx/questMarker';
import type { LocationDef } from '../../model/gameState';
import { TILE_SIZE, type Point } from '../../worldgen/types';

export interface MapFxHost {
  locationDef(): LocationDef | undefined;
  /** Интерактивные объекты локации (контейнеры, NPC, объекты квестов, выходы). */
  interactives(): Interactive[];
  isVisible(x: number, y: number): boolean;
  /** Клетка NPC по id (undefined — его нет на карте). */
  npcCell(npcId: string): Point | undefined;
  /** Идёт бой — подсветку объектов прячем. */
  inCombat(): boolean;
}

export interface MapFxDepths {
  dust: number;
  highlight: number;
  marker: number;
}

export class MapFx {
  readonly particles: ParticleLayer;
  private readonly highlight: ProximityHighlight;
  private readonly marker: QuestMarker;
  private last?: Point;

  constructor(
    scene: Phaser.Scene,
    private readonly host: MapFxHost,
    depths: MapFxDepths,
  ) {
    this.particles = new ParticleLayer(scene, depths.dust);
    this.highlight = new ProximityHighlight(scene, depths.highlight);
    this.marker = new QuestMarker(scene, depths.marker);
    const offs = [
      gameEvents.on('flagChanged', ({ name }) => name === TRACKED_FLAG && this.syncMarker()),
      questEvents.on('updated', () => this.syncMarker()),
      questEvents.on('completed', () => this.syncMarker()),
      questEvents.on('failed', () => this.syncMarker()),
    ];
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      offs.forEach((off) => off());
      this.highlight.destroy();
    });
    this.syncMarker();
  }

  /** Поле зрения пересчитано из клетки `origin`. */
  refresh(origin: Point): void {
    this.last = { ...origin };
    if (this.host.inCombat()) this.highlight.clear();
    else this.highlight.show(nearInteractives(this.host.interactives(), origin, (x, y) => this.host.isVisible(x, y)));
  }

  /** Шаг игрока из клетки `from`: облачко пыли у ног. */
  step(from: Point): void {
    const x = (from.x + 0.5) * TILE_SIZE;
    const y = (from.y + 0.5) * TILE_SIZE + 6;
    this.particles.emit(dustPreset(x, y));
  }

  /** Пересчитать точку маркера цели квеста (квест сменил стадию, отметку сняли или поставили). */
  syncMarker(): void {
    if (!hasGame()) return this.marker.set(undefined);
    const id = quests.getTrackedQuest();
    const def = this.host.locationDef();
    const target = id ? quests.questTarget(id) : undefined;
    this.marker.set(questPoint(target, def?.id, def?.pois, (n) => this.host.npcCell(n)));
    if (this.last) this.refresh(this.last);
  }
}
