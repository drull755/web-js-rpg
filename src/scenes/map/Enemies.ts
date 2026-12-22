/**
 * Враги на карте вне боя и их спрайты (spec 4.5, 6.1). Состояние каждого врага — Combatant движка:
 * HP и статусы переживают бой (раненый, но сбежавший враг остаётся раненым).
 * Спрайт виден только в поле зрения игрока; трупы — на исследованных клетках.
 * Вне боя враги стоят у точки появления и иногда делают шаг-другой (бродят).
 */
import Phaser from 'phaser';
import { hashSeed, Rng } from '../../core/rng';
import { concealedOutside } from '../../rules/combat/abilities';
import { findEnemyDef } from '../../rules/combat/enemies';
import type { Combatant } from '../../rules/combat/types';
import type { EnemySpawn } from '../../worldgen/spawn';
import { idx, isWalkable, type MapData, type Point } from '../../worldgen/types';
import { cellCenter } from './CombatFx';
import type { FogOfWar } from './FogOfWar';
import { enemyFromSpawn, enemySpriteCrop } from './combatApi';
import { ensureSheetSprite } from './tileset';

export interface MapEnemy {
  c: Combatant;
  groupId: string;
  home: Point;
  sprite: Phaser.GameObjects.Image;
  /** Идёт шаг брожения (твин). */
  moving: boolean;
}

/** Как далеко от точки появления может уйти бродящий враг. */
const WANDER_RADIUS = 2;
const WANDER_MS = 420;
/** Светящиеся враги вне поля зрения — над туманом (слой тумана — 3, см. DEPTH в LocalMapScene). */
const GLOW_DEPTH = 3.1;

/**
 * Текстура с оттенком (§5.10 `tint`): кадр, умноженный на цвет (как setTint), в отдельной текстуре —
 * вспышки попадания и подсветка цели (clearTint) оттенок не сбрасывают.
 */
export function tintedTexture(scene: Phaser.Scene, baseKey: string, tint: string | undefined): string {
  if (!tint) return baseKey;
  const key = `${baseKey}~${tint}`;
  if (scene.textures.exists(key)) return key;
  const src = scene.textures.get(baseKey).getSourceImage() as HTMLCanvasElement | HTMLImageElement;
  const canvas = document.createElement('canvas');
  canvas.width = src.width;
  canvas.height = src.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return baseKey;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(src, 0, 0);
  scene.textures.addCanvas(key, canvas);
  return key;
}

export class MapEnemies {
  readonly list: MapEnemy[] = [];
  private readonly rng: Rng;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly map: MapData,
    spawns: readonly EnemySpawn[],
    private readonly depth: number,
    /** Глубина трупов: ниже пометок контейнеров. */
    private readonly corpseDepth = depth - 0.2,
  ) {
    this.rng = new Rng(hashSeed(map.seed, 'wander'));
    spawns.forEach((s, i) => this.add(s, `e${i}`));
  }

  /**
   * Добавить врага (спавн локации; позже — учебная крыса туториала). Враги, добавленные после
   * создания карты, в учёт убитых не попадают (см. LocalMapScene.spawnCount).
   */
  add(s: EnemySpawn, id = `e${this.list.length}`): MapEnemy | undefined {
    let c: Combatant;
    try {
      c = enemyFromSpawn(s.enemyDefId, s.pos, id);
    } catch (e) {
      console.warn('Не удалось создать врага', s.enemyDefId, e);
      return undefined;
    }
    return this.addCombatant(c, s.groupId);
  }

  /** Добавить готового участника (призванный в бою, союзный отряд). */
  addCombatant(c: Combatant, groupId: string): MapEnemy {
    const p = cellCenter(c.pos);
    const sprite = this.scene.add.image(p.x, p.y, this.textureFor(c)).setDepth(this.depth).setVisible(false);
    const def = c.enemyDefId ? findEnemyDef(c.enemyDefId) : undefined;
    if (def?.scale) sprite.setScale(def.scale);
    if (def?.alpha) sprite.setAlpha(def.alpha);
    const e: MapEnemy = { c, groupId, home: { ...c.pos }, sprite, moving: false };
    this.list.push(e);
    return e;
  }

  private textureFor(c: Combatant): string {
    const { key, crop, color } = enemySpriteCrop(c);
    return tintedTexture(this.scene, ensureSheetSprite(this.scene, key, crop, color), c.tint);
  }

  /** Обновить кадр и оттенок (смена фазы босса). */
  restyle(e: MapEnemy): void {
    const tex = this.textureFor(e.c);
    if (e.sprite.texture.key !== tex) e.sprite.setTexture(tex);
  }

  alive(): MapEnemy[] {
    return this.list.filter((e) => e.c.alive);
  }

  byId(id: string): MapEnemy | undefined {
    return this.list.find((e) => e.c.id === id);
  }

  /** Живой враг в клетке. */
  at(p: Point): MapEnemy | undefined {
    return this.list.find((e) => e.c.alive && e.c.pos.x === p.x && e.c.pos.y === p.y);
  }

  /** Клетка занята живым врагом (для пути игрока). */
  occupied(x: number, y: number): boolean {
    return this.list.some((e) => e.c.alive && e.c.pos.x === x && e.c.pos.y === y);
  }

  /** Клетка игрока для засад и невидимости вне боя (§5.10 ambush/stealth). */
  playerCell?: Point;

  /** Видимость спрайтов по туману; скрытые (засада, невидимость, под землёй) и рассеявшиеся копии не видны. */
  updateVisibility(fog: FogOfWar, player: Point | undefined = this.playerCell): void {
    if (player) this.playerCell = { ...player };
    for (const e of this.list) {
      const { x, y } = e.c.pos;
      const glow = e.c.alive && !!e.c.enemyDefId && findEnemyDef(e.c.enemyDefId)?.glow === true;
      const concealed = e.c.hidden === true || (!!player && concealedOutside(e.c, player));
      const vis = e.c.alive
        ? (fog.isVisible(x, y) || glow) && !concealed
        : !e.c.ab?.decoyOf && fog.explored[idx(this.map, x, y)] === 1;
      e.sprite.setVisible(vis);
      // Светящийся зверь виден и в тумане: его спрайт — над слоем тумана.
      if (glow) e.sprite.setDepth(fog.isVisible(x, y) ? this.depth : GLOW_DEPTH);
      // Труп — под пометками контейнеров (уголки рисуются по краям клетки и иначе скрыты спрайтом).
      if (!e.c.alive) e.sprite.setDepth(this.corpseDepth);
    }
  }

  /** Поставить спрайт точно в клетку врага (после боя, после мгновенных анимаций). */
  snap(e: MapEnemy): void {
    const p = cellCenter(e.c.pos);
    e.sprite.setPosition(p.x, p.y);
  }

  /**
   * Брожение вне боя: случайный враг делает шаг в соседнюю свободную клетку недалеко от дома.
   * `blocked` — клетки, куда нельзя (игрок). Возвращает true, если кто-то пошёл.
   */
  wanderStep(blocked: (x: number, y: number) => boolean, onMoved: (e: MapEnemy) => void): void {
    const idle = this.list.filter((e) => e.c.alive && !e.moving);
    if (idle.length === 0) return;
    const e = this.rng.pick(idle);
    if (!this.rng.chance(0.5)) return;
    const dx = this.rng.int(-1, 1);
    const dy = this.rng.int(-1, 1);
    if (!dx && !dy) return;
    const to = { x: e.c.pos.x + dx, y: e.c.pos.y + dy };
    if (Math.max(Math.abs(to.x - e.home.x), Math.abs(to.y - e.home.y)) > WANDER_RADIUS) return;
    if (!isWalkable(this.map, to.x, to.y) || this.occupied(to.x, to.y) || blocked(to.x, to.y)) return;
    if (dx && dy && (!isWalkable(this.map, to.x, e.c.pos.y) || !isWalkable(this.map, e.c.pos.x, to.y))) return;
    e.c.pos = to;
    e.moving = true;
    const p = cellCenter(to);
    if (dx) e.sprite.setFlipX(dx < 0);
    onMoved(e);
    this.scene.tweens.add({
      targets: e.sprite,
      x: p.x,
      y: p.y,
      duration: WANDER_MS,
      onComplete: () => {
        e.moving = false;
      },
    });
  }

  destroy(): void {
    for (const e of this.list) e.sprite.destroy();
    this.list.length = 0;
  }
}
