/** Debug-оверлеи локальной карты: сетка клеток и линии огня до врагов с укрытиями. Только dev. */
import Phaser from 'phaser';
import { lineOfFire } from '../rules/los';
import { combatMap } from '../scenes/map/combatApi';
import { TILE_SIZE } from '../worldgen/types';

export const overlayState = { grid: false, lof: false };

type LocalMapLike = Phaser.Scene & { debugApi(): { map?: import('../worldgen/types').MapData; cell(): { x: number; y: number }; enemies?: { list: { c: { alive: boolean; pos: { x: number; y: number }; name: string } }[] }; fog?: { isVisible(x: number, y: number): boolean } } | undefined };

export function installOverlays(game: Phaser.Game, local: () => unknown): void {
  let gfx: Phaser.GameObjects.Graphics | undefined;
  let labels: Phaser.GameObjects.Text[] = [];
  let scene: Phaser.Scene | undefined;

  const clear = (): void => {
    gfx?.clear();
    for (const l of labels) l.destroy();
    labels = [];
  };

  game.events.on(Phaser.Core.Events.POST_STEP, () => {
    const s = local() as LocalMapLike | undefined;
    if (!s || (!overlayState.grid && !overlayState.lof)) {
      if (gfx) clear();
      return;
    }
    const api = s.debugApi();
    if (!api?.map) return;
    if (scene !== s || !gfx || !gfx.scene) {
      scene = s;
      gfx = s.add.graphics().setDepth(4.5);
      labels = [];
    }
    const map = api.map;
    gfx.clear();
    if (overlayState.grid) {
      gfx.lineStyle(1, 0xffffff, 0.18);
      for (let x = 0; x <= map.width; x++) gfx.lineBetween(x * TILE_SIZE, 0, x * TILE_SIZE, map.height * TILE_SIZE);
      for (let y = 0; y <= map.height; y++) gfx.lineBetween(0, y * TILE_SIZE, map.width * TILE_SIZE, y * TILE_SIZE);
    }
    for (const l of labels) l.destroy();
    labels = [];
    if (overlayState.lof) {
      const cmap = combatMap(map);
      const me = api.cell();
      for (const e of api.enemies?.list ?? []) {
        if (!e.c.alive || !api.fog?.isVisible(e.c.pos.x, e.c.pos.y)) continue;
        const lf = lineOfFire(cmap, me, e.c.pos);
        const color = !lf.clear ? 0xff3030 : lf.cover === 2 ? 0xffa030 : lf.cover === 1 ? 0xffe030 : 0x40ff60;
        gfx.lineStyle(1.5, color, 0.9);
        gfx.lineBetween((me.x + 0.5) * TILE_SIZE, (me.y + 0.5) * TILE_SIZE, (e.c.pos.x + 0.5) * TILE_SIZE, (e.c.pos.y + 0.5) * TILE_SIZE);
        for (const c of lf.cells) {
          gfx.fillStyle(color, 0.25);
          gfx.fillRect(c.x * TILE_SIZE, c.y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
          if (cmap.coverAt(c.x, c.y) > 0 && !(c.x === e.c.pos.x && c.y === e.c.pos.y)) {
            labels.push(
              s.add
                .text((c.x + 0.5) * TILE_SIZE, (c.y + 0.5) * TILE_SIZE, String(cmap.coverAt(c.x, c.y)), { fontSize: '6px', color: '#ffffff' })
                .setOrigin(0.5)
                .setDepth(4.6)
                .setResolution(8),
            );
          }
        }
        labels.push(
          s.add
            .text((e.c.pos.x + 0.5) * TILE_SIZE, (e.c.pos.y - 0.2) * TILE_SIZE, !lf.clear ? 'нет линии' : lf.cover ? `укрытие ${lf.cover}` : 'чисто', { fontSize: '6px', color: '#ffffff', backgroundColor: '#000000a0' })
              .setOrigin(0.5, 1)
              .setDepth(4.6)
              .setResolution(8),
        );
      }
    }
  });
}
