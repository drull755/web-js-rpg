/**
 * Переходы между локациями и глобальной картой (spec 4.2, 4.4): вход в локацию, выход на карту,
 * автосохранение при смене локации, подсветка выходов на локальной карте и окно подтверждения
 * поверх карты (сцена `Confirm`).
 */
import Phaser from 'phaser';
import { getGame, hasGame, setCurrentLocation } from '../../model/game';
import { fitCamera } from '../../platform/display';
import { autosave } from '../../save';
import { powerOff } from '../../fx/transition';
import { TermDialog, type DialogSpec } from '../../world/dialog';
import { isEncounterId, removeEncounter } from '../../world/travel';
import { TILE_SIZE, type Point } from '../../worldgen/types';

export const WORLD_MAP_SCENE = 'WorldMap';
export const LOCAL_MAP_SCENE = 'LocalMap';
export const CONFIRM_SCENE = 'Confirm';

/** Что LocalMapScene получает при входе. */
export interface EnterLocationData {
  locationId: string;
  /** Пришли с глобальной карты — ставим на вход, а не на сохранённую позицию. */
  fromWorld?: boolean;
}

/** Автосохранение при смене локации; ошибки глотает модуль сохранений. */
export function saveOnTransition(): void {
  void autosave();
}

/** С глобальной карты — в локацию. */
export function enterLocation(scene: Phaser.Scene, locationId: string): void {
  const g = getGame();
  const def = g.world.locations[locationId];
  if (!def) return;
  def.discovered = true;
  def.visited = true;
  setCurrentLocation(locationId);
  saveOnTransition();
  // ЭЛТ гаснет, затем стартует локация (она сама «включит» экран, когда карта готова).
  powerOff(scene, () => scene.scene.start(LOCAL_MAP_SCENE, { locationId, fromWorld: true } satisfies EnterLocationData));
}

/**
 * Из локации — на глобальную карту. Изменения локации записывает вызывающий (LocationPersistence)
 * до этого вызова; временная локация встречи удаляется целиком.
 */
export function leaveToWorld(scene: Phaser.Scene, locationId: string | undefined): void {
  if (hasGame()) {
    const g = getGame();
    if (locationId && isEncounterId(locationId)) removeEncounter(g, locationId);
    setCurrentLocation(undefined);
    saveOnTransition();
  }
  powerOff(scene, () => {
    for (const key of ['UI', 'Pda', 'Container', CONFIRM_SCENE]) if (scene.scene.isActive(key) || scene.scene.isPaused(key)) scene.scene.stop(key);
    scene.scene.start(WORLD_MAP_SCENE);
  });
}

// ── Подсветка выходов ──────────────────────────────────────────────

/** Выходы с локации: пульсирующие стрелки наружу поверх тумана — видно, куда идти, чтобы уйти. */
export class ExitMarks {
  private readonly gfx: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, map: { width: number; height: number }, exits: readonly Point[], depth: number) {
    this.gfx = scene.add.graphics().setDepth(depth);
    const color = 0x7cff9a;
    const g = this.gfx;
    for (const e of exits) {
      const x0 = e.x * TILE_SIZE;
      const y0 = e.y * TILE_SIZE;
      g.lineStyle(1, color, 1).strokeRect(x0 + 0.5, y0 + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
      // Направление стрелки — к ближайшему краю карты.
      const d = [e.x, map.width - 1 - e.x, e.y, map.height - 1 - e.y];
      const side = d.indexOf(Math.min(...d));
      const cx = x0 + TILE_SIZE / 2;
      const cy = y0 + TILE_SIZE / 2;
      const a = 4;
      g.fillStyle(color, 1);
      if (side === 0) g.fillTriangle(cx - a, cy, cx + a / 2, cy - a, cx + a / 2, cy + a);
      else if (side === 1) g.fillTriangle(cx + a, cy, cx - a / 2, cy - a, cx - a / 2, cy + a);
      else if (side === 2) g.fillTriangle(cx, cy - a, cx - a, cy + a / 2, cx + a, cy + a / 2);
      else g.fillTriangle(cx, cy + a, cx - a, cy - a / 2, cx + a, cy - a / 2);
    }
    scene.tweens.add({ targets: g, alpha: 0.35, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  destroy(): void {
    this.gfx.destroy();
  }
}

// ── Окно подтверждения поверх карты ────────────────────────────────

/** Сцены под окном, которые ставим на паузу. */
const UNDERLAY = [LOCAL_MAP_SCENE, 'UI'] as const;

/**
 * Окно подтверждения поверх локальной карты (камера карты зумлена и прокручена, поэтому окно —
 * отдельная сцена с камерой в CSS px). Карта и HUD на паузе; выбранное действие выполняется
 * после того, как окно закрылось и сцены под ним возобновлены.
 */
export class ConfirmScene extends Phaser.Scene {
  private spec?: DialogSpec;
  private paused: string[] = [];

  constructor() {
    super(CONFIRM_SCENE);
  }

  init(data: { spec: DialogSpec }): void {
    this.spec = data.spec;
  }

  create(): void {
    fitCamera(this);
    this.paused = [];
    for (const key of UNDERLAY) {
      if (this.scene.isActive(key)) {
        this.scene.pause(key);
        this.paused.push(key);
      }
    }
    const spec = this.spec!;
    const wrap = (fn: () => void) => () => this.finish(fn);
    new TermDialog(this, {
      title: spec.title,
      text: spec.text,
      options: spec.options.map((o) => ({ label: o.label, action: wrap(o.action) })),
      cancel: spec.cancel ? wrap(spec.cancel) : undefined,
    });
  }

  private finish(fn: () => void): void {
    for (const key of this.paused) if (this.scene.isPaused(key)) this.scene.resume(key);
    this.paused = [];
    this.scene.stop();
    fn();
  }
}

/** Показать окно подтверждения поверх карты. */
export function confirmOverMap(scene: Phaser.Scene, spec: DialogSpec): void {
  if (scene.scene.isActive(CONFIRM_SCENE)) return;
  scene.scene.launch(CONFIRM_SCENE, { spec });
}
