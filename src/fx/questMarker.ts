/**
 * Маркер цели отслеживаемого квеста (флаг `trackedQuest`, «ОТМЕТИТЬ НА КАРТЕ» в журнале).
 * На локальной карте — прыгающая стрелка над клеткой цели (NPC, объект, тайник); если цель за
 * краем экрана — стрелка у края, указывающая на неё. Где цель — решает чистая функция questPoint.
 */
import Phaser from 'phaser';
import type { QuestPoi } from '../model/gameState';
import type { QuestTarget } from '../quests/engine';
import { TILE_SIZE, type Point } from '../worldgen/types';

/**
 * Клетка цели квеста в текущей локации: позиция NPC (он может стоять не там, где POI) или
 * размещённого POI. undefined — цель в другой локации или без точки (например, «убить в локации»).
 */
export function questPoint(
  target: QuestTarget | undefined,
  locationId: string | undefined,
  pois: readonly QuestPoi[] | undefined,
  npcCell: (npcId: string) => Point | undefined,
): Point | undefined {
  if (!target || !locationId || target.locationId !== locationId || !target.poi) return undefined;
  const npc = npcCell(target.poi);
  if (npc) return npc;
  const poi = pois?.find((p) => p.id === target.poi || p.npcId === target.poi);
  if (!poi) return undefined;
  if (poi.npcId) {
    const n = npcCell(poi.npcId);
    if (n) return n;
  }
  return poi.x !== undefined && poi.y !== undefined ? { x: poi.x, y: poi.y } : undefined;
}

const COLOR = 0xffb040;
const DARK = 0x3a2006;

export class QuestMarker {
  private readonly gfx: Phaser.GameObjects.Graphics;
  private target?: Point;
  private clock = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    depth: number,
  ) {
    this.gfx = scene.add.graphics().setDepth(depth);
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.tick, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
  }

  set(p: Point | undefined): void {
    this.target = p ? { ...p } : undefined;
    if (!p) this.gfx.clear();
  }

  get point(): Point | undefined {
    return this.target;
  }

  private tick(_t: number, delta: number): void {
    const p = this.target;
    if (!p) return;
    this.clock += delta;
    const g = this.gfx.clear();
    const cam = this.scene.cameras.main;
    const v = cam.worldView;
    const cx = (p.x + 0.5) * TILE_SIZE;
    const cy = p.y * TILE_SIZE;
    const margin = 6;
    const inside = cx >= v.x + margin && cx <= v.right - margin && cy >= v.y + margin && cy <= v.bottom - margin;
    if (inside) {
      // Прыгающая стрелка вниз над клеткой цели.
      const bob = Math.round(Math.abs(Math.sin(this.clock / 260)) * -3);
      const x = Math.round(cx);
      const y = Math.round(cy - 6 + bob);
      g.fillStyle(DARK, 0.9).fillRect(x - 4, y - 5, 9, 7);
      g.fillStyle(COLOR, 1).fillRect(x - 3, y - 4, 7, 1).fillRect(x - 2, y - 3, 5, 1).fillRect(x - 1, y - 2, 3, 1).fillRect(x, y - 1, 1, 1);
      g.lineStyle(1, COLOR, 0.5 + 0.4 * Math.abs(Math.sin(this.clock / 260)));
      g.strokeRect(p.x * TILE_SIZE + 1.5, p.y * TILE_SIZE + 1.5, TILE_SIZE - 3, TILE_SIZE - 3);
      return;
    }
    // Стрелка у края экрана в сторону цели.
    const mx = v.centerX;
    const my = v.centerY;
    const ang = Math.atan2(cy - my, cx - mx);
    const hw = v.width / 2 - margin;
    const hh = v.height / 2 - margin;
    const k = Math.min(hw / Math.abs(Math.cos(ang) || 1e-6), hh / Math.abs(Math.sin(ang) || 1e-6));
    const ex = Math.round(mx + Math.cos(ang) * k);
    const ey = Math.round(my + Math.sin(ang) * k);
    const blink = Math.sin(this.clock / 200) > -0.3;
    if (!blink) return;
    const tip = 5;
    const back = 3;
    const nx = Math.cos(ang);
    const ny = Math.sin(ang);
    g.fillStyle(COLOR, 1).fillTriangle(
      ex + nx * tip,
      ey + ny * tip,
      ex - nx * back - ny * back,
      ey - ny * back + nx * back,
      ex - nx * back + ny * back,
      ey - ny * back - nx * back,
    );
  }

  destroy(): void {
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.tick, this);
    this.gfx.destroy();
  }
}
