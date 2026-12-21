/**
 * Рисование глобальной карты люминофором (сцена WorldMapScene и вкладка КАРТА в КПК):
 * клетки с туманом, значки биомов, тень опасности, открытые локации и игрок. Один Graphics
 * на сетку; рисуются только клетки в `clip` (карта 96×64 двигается и масштабируется), на мелком
 * масштабе — без значков и рамок клеток. Закрытые зоны глав — чёрные.
 */
import type Phaser from 'phaser';
import type { WorldMap } from '../model/gameState';
import { theme } from '../ui/theme';
import { cellIndex } from './grid';

export interface WorldView {
  /** Левый верхний угол сетки, CSS px. */
  x: number;
  y: number;
  /** Сторона клетки, CSS px. */
  cell: number;
}

export interface DrawOpts {
  /** Выделенная клетка (тап). */
  selected?: { x: number; y: number };
  /** Путь (без стартовой клетки). */
  path?: readonly { x: number; y: number }[];
  /** Видимая область, CSS px: клетки вне неё не рисуются. */
  clip?: { x: number; y: number; w: number; h: number };
  /** Закрытые клетки (src/world/zoneState.ts): 1 — зона главы, чёрная клетка; 2 — резерв, приглушённый рельеф. */
  locked?: Uint8Array;
  /** Рассеивание тумана над открытой зоной: клетки прямоугольника ещё в тумане с долей 1 − progress. */
  fogFade?: { rect: { x: number; y: number; w: number; h: number }; progress: number };
  /** Контуры зон глав (тонкая линия по границе прямоугольников). */
  zones?: readonly { x: number; y: number; w: number; h: number }[];
}

/** Мельче — клетки без значков биомов и рамок (карта целиком на экране телефона). */
export const DETAIL_CELL = 9;

/** Детерминированный шум клетки для «помех» в тумане. */
function hash(x: number, y: number): number {
  let h = Math.imul(x + 1, 0x27d4eb2d) ^ Math.imul(y + 7, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return (h ^ (h >>> 13)) >>> 0;
}

/** Размер клетки, при котором сетка мира влезает в прямоугольник. */
export function fitWorld(world: Pick<WorldMap, 'width' | 'height'>, w: number, h: number): number {
  const exact = Math.min(w / world.width, h / world.height);
  // мелкие клетки — дробные (мир 96×64 целиком во вкладке КПК), крупные — целые (чёткие линии)
  return exact >= 4 ? Math.floor(exact) : Math.max(1, exact);
}

/** Шум клетки в [0, 1) для порядка рассеивания тумана. */
export const fogOrder = (x: number, y: number): number => (hash(x, y) % 1000) / 1000;

export function drawWorld(g: Phaser.GameObjects.Graphics, world: WorldMap, v: WorldView, opts: DrawOpts = {}): void {
  const p = theme.phosphor;
  const s = v.cell;
  const detail = s >= DETAIL_CELL;
  g.clear();
  const clip = opts.clip;
  const x0 = clip ? Math.max(0, Math.floor((clip.x - v.x) / s)) : 0;
  const y0 = clip ? Math.max(0, Math.floor((clip.y - v.y) / s)) : 0;
  const x1 = clip ? Math.min(world.width - 1, Math.floor((clip.x + clip.w - v.x) / s)) : world.width - 1;
  const y1 = clip ? Math.min(world.height - 1, Math.floor((clip.y + clip.h - v.y) / s)) : world.height - 1;
  const inView = (x: number, y: number): boolean => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  g.fillStyle(p.screen.num, 1).fillRect(v.x + x0 * s, v.y + y0 * s, (x1 - x0 + 1) * s, (y1 - y0 + 1) * s);
  const fade = opts.fogFade;
  const fogged = (x: number, y: number): boolean =>
    !!fade && x >= fade.rect.x && y >= fade.rect.y && x < fade.rect.x + fade.rect.w && y < fade.rect.y + fade.rect.h && fogOrder(x, y) >= fade.progress;

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = cellIndex(world, x, y);
      const c = world.cells[i]!;
      const cx = v.x + x * s;
      const cy = v.y + y * s;
      if (opts.locked?.[i] === 2) {
        // резерв вне зон (главы 11+): рельеф виден приглушённо, без опасности и тумана
        g.fillStyle(p.dark.num, 0.25).fillRect(cx, cy, s, s);
        if (c.biome === 'mountains') g.fillStyle(p.dim.num, 0.35).fillRect(cx, cy, s, s);
        else if (detail && (x + y) % 3 === 0) g.fillStyle(p.dark.num, 1).fillRect(cx + s / 2, cy + s / 2, 1, 1);
        continue;
      }
      if (opts.locked?.[i]) {
        // закрытая зона главы: чёрная клетка, редкая точка-узел сетки
        g.fillStyle(0x000000, 0.7).fillRect(cx, cy, s, s);
        if (detail && (x + y) % 4 === 0) g.fillStyle(p.dark.num, 1).fillRect(cx, cy, 1, 1);
        continue;
      }
      if (!c.revealed || fogged(x, y)) {
        if (!detail) {
          if ((hash(x, y) & 3) === 0) g.fillStyle(p.dark.num, 1).fillRect(cx + s / 2, cy + s / 2, 1, 1);
          continue;
        }
        // Туман: точка-узел сетки и редкие точки-помехи.
        const h = hash(x, y);
        g.fillStyle(p.dark.num, 1);
        g.fillRect(cx, cy, 1, 1);
        for (let k = 0; k < 3; k++) {
          const px = ((h >>> (k * 8)) & 0xff) % Math.max(1, s - 2);
          const py = ((h >>> (k * 8 + 4)) & 0xff) % Math.max(1, s - 2);
          g.fillRect(cx + 1 + px, cy + 1 + py, 1, 1);
        }
        continue;
      }
      // Тень опасности: чем опаснее, тем плотнее заливка.
      g.fillStyle(p.dark.num, 0.15 + (c.danger / 10) * 0.55).fillRect(cx, cy, s, s);
      if (!detail) {
        if (c.biome === 'mountains') g.fillStyle(p.dim.num, 0.55).fillRect(cx, cy, s, s);
        else if (c.biome !== 'wasteland') g.fillStyle(p.dim.num, c.biome === 'radiation' ? 0.35 : 0.2).fillRect(cx + s * 0.25, cy + s * 0.25, s * 0.5, s * 0.5);
        continue;
      }
      g.lineStyle(1, p.dark.num, 1).strokeRect(cx + 0.5, cy + 0.5, s - 1, s - 1);
      drawBiome(g, c.biome, cx, cy, s, hash(x, y));
    }
  }

  // Границы зон глав.
  if (opts.zones) {
    g.lineStyle(1, p.dim.num, 0.45);
    for (const r of opts.zones) g.strokeRect(v.x + r.x * s + 0.5, v.y + r.y * s + 0.5, r.w * s - 1, r.h * s - 1);
  }

  // Путь.
  if (opts.path?.length) {
    g.fillStyle(p.main.num, 1);
    const d = Math.max(2, Math.round(s / 6));
    for (const c of opts.path) if (inView(c.x, c.y)) g.fillRect(v.x + c.x * s + (s - d) / 2, v.y + c.y * s + (s - d) / 2, d, d);
  }

  // Локации.
  for (const def of Object.values(world.locations)) {
    if (!def.discovered || def.id.includes(':') || !inView(def.wx, def.wy) || fogged(def.wx, def.wy)) continue;
    const cx = v.x + def.wx * s;
    const cy = v.y + def.wy * s;
    if (s < 6) {
      // мелкий масштаб: яркая точка
      const d = Math.max(2, s * 0.8);
      g.fillStyle(p.bright.num, 1).fillRect(cx + (s - d) / 2, cy + (s - d) / 2, d, d);
      continue;
    }
    const m = Math.max(1, Math.round(s * 0.22));
    g.fillStyle(p.screen.num, 1).fillRect(cx + m - 1, cy + m - 1, s - 2 * m + 2, s - 2 * m + 2);
    g.lineStyle(2, p.bright.num, 1).strokeRect(cx + m, cy + m, s - 2 * m, s - 2 * m);
    const inner = s - 2 * m - 6;
    if (def.visited && inner > 0) g.fillStyle(p.main.num, 1).fillRect(cx + m + 3, cy + m + 3, inner, inner);
  }

  // Выделение.
  if (opts.selected) {
    const cx = v.x + opts.selected.x * s;
    const cy = v.y + opts.selected.y * s;
    g.lineStyle(1, p.bright.num, 1);
    const t = Math.max(3, Math.round(s / 3));
    for (const [ox, oy, dx, dy] of [
      [0, 0, 1, 1],
      [s, 0, -1, 1],
      [0, s, 1, -1],
      [s, s, -1, -1],
    ] as const) {
      g.lineBetween(cx + ox, cy + oy, cx + ox + dx * t, cy + oy);
      g.lineBetween(cx + ox, cy + oy, cx + ox, cy + oy + dy * t);
    }
  }
}

/** Игрок: кольцо с рисками (рисуется отдельным Graphics, чтобы мигать). */
export function drawPlayer(g: Phaser.GameObjects.Graphics, v: WorldView, px: number, py: number): void {
  const p = theme.phosphor;
  const s = v.cell;
  const cx = v.x + (px + 0.5) * s;
  const cy = v.y + (py + 0.5) * s;
  const r = Math.max(3, s * 0.3);
  g.clear();
  g.lineStyle(2, p.bright.num, 1).strokeCircle(cx, cy, r);
  g.fillStyle(p.bright.num, 1).fillCircle(cx, cy, Math.max(1, r * 0.3));
  const t = Math.max(2, s * 0.18);
  g.lineBetween(cx - r - t, cy, cx - r, cy).lineBetween(cx + r, cy, cx + r + t, cy);
  g.lineBetween(cx, cy - r - t, cx, cy - r).lineBetween(cx, cy + r, cx, cy + r + t);
}

function drawBiome(g: Phaser.GameObjects.Graphics, biome: WorldMap['cells'][number]['biome'], x: number, y: number, s: number, h: number): void {
  const p = theme.phosphor;
  const u = s / 8;
  switch (biome) {
    case 'wasteland': {
      g.fillStyle(p.dim.num, 1);
      const ox = (h & 3) * u * 0.5;
      g.fillRect(x + 2 * u + ox, y + 3 * u, Math.max(1, u * 0.7), Math.max(1, u * 0.7));
      g.fillRect(x + 5 * u - ox, y + 5.5 * u, Math.max(1, u * 0.7), Math.max(1, u * 0.7));
      break;
    }
    case 'ruins': {
      g.lineStyle(1, p.dim.num, 1);
      g.strokeRect(x + 1.5 * u, y + 3 * u, 2 * u, 3.5 * u);
      g.strokeRect(x + 4.5 * u, y + 1.5 * u, 2 * u, 5 * u);
      break;
    }
    case 'radiation': {
      g.lineStyle(1, p.main.num, 0.8);
      g.strokeCircle(x + 4 * u, y + 4 * u, 2.4 * u);
      g.fillStyle(p.main.num, 0.8).fillCircle(x + 4 * u, y + 4 * u, Math.max(1, 0.7 * u));
      break;
    }
    case 'swamp': {
      g.lineStyle(1, p.dim.num, 1);
      for (const yy of [3, 5.5]) {
        g.beginPath();
        g.moveTo(x + 1.5 * u, y + yy * u);
        g.lineTo(x + 3 * u, y + (yy - 0.8) * u);
        g.lineTo(x + 4.5 * u, y + yy * u);
        g.lineTo(x + 6 * u, y + (yy - 0.8) * u);
        g.strokePath();
      }
      break;
    }
    case 'mountains': {
      g.fillStyle(p.dark.num, 1).fillRect(x + 1, y + 1, s - 2, s - 2);
      g.lineStyle(1, p.main.num, 1);
      g.strokeTriangle(x + 1 * u, y + 6.5 * u, x + 3.5 * u, y + 2 * u, x + 6 * u, y + 6.5 * u);
      g.strokeTriangle(x + 4 * u, y + 6.5 * u, x + 5.5 * u, y + 3.5 * u, x + 7 * u, y + 6.5 * u);
      break;
    }
  }
}
