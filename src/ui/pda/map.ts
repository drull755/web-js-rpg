/**
 * Вкладка КАРТА в КПК (spec 10.3): мини-версия глобальной карты, только просмотр. Сверху —
 * где игрок и время, снизу — легенда.
 */
import { getGame, hasGame } from '../../model/game';
import { theme } from '../theme';
import { drawPlayer, drawWorld, fitWorld } from '../../world/render';
import { BIOME_NAMES, WORLD_STRINGS, formatTime } from '../../world/strings';
import { termText, type TabCtx } from './tab';
import { locName } from '../../world/names';
import { lockedCellMask } from '../../world/zoneState';

/** Рисует вкладку; false — игры нет (сцена показывает свою заглушку «нет сигнала»). */
export function buildMapTab(ctx: TabCtx): boolean {
  const { r, scene } = ctx;
  const p = theme.phosphor;
  if (!hasGame()) return false;
  const g = getGame();
  const w = g.world;
  const here = g.currentLocation ? w.locations[g.currentLocation] : undefined;
  const cell = w.cells[w.py * w.width + w.px];
  const where = here ? locName(here) : cell ? BIOME_NAMES[cell.biome] : WORLD_STRINGS.unknown;
  termText(ctx, r.x, r.y, `> ${where}`, { color: p.bright.css });
  termText(ctx, r.x + r.w, r.y, formatTime(g.time), { color: p.dim.css }).setOrigin(1, 0);

  const top = r.y + 26;
  const bottom = r.y + r.h - 22;
  const size = fitWorld(w, r.w, bottom - top - 4);
  const view = { cell: size, x: Math.round(r.x + (r.w - size * w.width) / 2), y: top };
  const gfx = ctx.own(scene.add.graphics());
  drawWorld(gfx, w, view, { locked: lockedCellMask(w, g.flags) });
  const pg = ctx.own(scene.add.graphics());
  drawPlayer(pg, view, w.px, w.py);
  const blink = scene.tweens.add({ targets: pg, alpha: 0.4, duration: 520, yoyo: true, repeat: -1 });
  ctx.own({ destroy: () => blink.remove() });
  ctx.own(scene.add.rectangle(view.x - 1, view.y - 1, size * w.width + 2, size * w.height + 2).setOrigin(0).setStrokeStyle(1, p.dim.num));

  const known = Object.values(w.locations).filter((l) => l.discovered && !l.id.includes(':')).length;
  termText(ctx, r.x, bottom + 4, `${WORLD_STRINGS.mapLegendYou}   ${WORLD_STRINGS.mapLegendLoc}: ${known}`, { color: p.dim.css });
  return true;
}
