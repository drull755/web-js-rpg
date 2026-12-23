/**
 * Туман войны (spec 4.5): неисследованное — чёрное, исследованное, но невидимое — затемнено,
 * видимое — как есть. Хранит маски видимости и исследованности; слой тумана — тайловый слой
 * поверх карты, меняются только клетки, чьё состояние поменялось.
 */
import Phaser from 'phaser';
import { DEFAULT_FOV_RADIUS, computeFov } from '../../rules/fov';
import type { MapData, Point } from '../../worldgen/types';
import { FOG_BLACK, FOG_DIM } from './tileset';

const enum FogState {
  Hidden = 0,
  Dim = 1,
  Clear = 2,
}

export class FogOfWar {
  /** 1 — клетка видна сейчас. */
  visible: Uint8Array;
  /** 1 — клетка когда-либо была видна (для сохранения, spec 4.4). */
  readonly explored: Uint8Array;
  private readonly state: Uint8Array;
  /** Debug (только dev): показать всю карту, туман снят. */
  debugRevealAll = false;
  /** Клетки за пределом обзора, открытые вспышкой выстрела. */
  flares: readonly Point[] = [];

  constructor(
    private readonly map: MapData,
    private readonly layer: Phaser.Tilemaps.TilemapLayer,
    public radius = DEFAULT_FOV_RADIUS,
  ) {
    const size = map.width * map.height;
    this.visible = new Uint8Array(size);
    this.explored = new Uint8Array(size);
    this.state = new Uint8Array(size); // всё Hidden
    layer.fill(FOG_BLACK);
  }

  isVisible(x: number, y: number): boolean {
    return this.visible[y * this.map.width + x] === 1;
  }

  /** Пересчитывает поле зрения из точки и обновляет только изменившиеся клетки слоя. */
  update(origin: Point): void {
    const { map, layer, explored, state } = this;
    const visible = (this.visible = computeFov(map, origin, this.radius, this.visible));
    for (const f of this.flares) visible[f.y * map.width + f.x] = 1;
    if (import.meta.env.DEV && this.debugRevealAll) visible.fill(1);
    const w = map.width;
    for (let i = 0; i < visible.length; i++) {
      let next: FogState;
      if (visible[i]) {
        explored[i] = 1;
        next = FogState.Clear;
      } else {
        next = explored[i] ? FogState.Dim : FogState.Hidden;
      }
      if (next === state[i]) continue;
      state[i] = next;
      const x = i % w;
      const y = (i - x) / w;
      if (next === FogState.Clear) layer.removeTileAt(x, y);
      else layer.putTileAt(next === FogState.Dim ? FOG_DIM : FOG_BLACK, x, y);
    }
  }
}
