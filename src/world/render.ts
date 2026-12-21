/**
 * Рисование глобальной карты люминофором (сцена WorldMapScene и вкладка КАРТА в КПК):
 * клетки с туманом, значки биомов, тень опасности, открытые локации и игрок. Один Graphics
 * на всю сетку — 384 клетки, перерисовка только при изменении.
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
}

/** Детерминированный шум клетки для «помех» в тумане. */
function hash(x: number, y: number): number {
  let h = Math.imul(x + 1, 0x27d4eb2d) ^ Math.imul(y + 7, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return (h ^ (h >>> 13)) >>> 0;
}

/** Размер клетки, при котором сетка мира влезает в прямоугольник. */
export function fitWorld(world: Pick<WorldMap, 'width' | 'height'>, w: number, h: number): number {
  return Math.max(4, Math.floor(Math.min(w / world.width, h / world.height)));
}

export function drawWorld(g: Phaser.GameObjects.Graphics, world: WorldMap, v: WorldView, opts: DrawOpts = {}): void {
  const p = theme.phosphor;
  const s = v.cell;
  g.clear();
  g.fillStyle(p.screen.num, 1).fillRect(v.x, v.y, world.width * s, world.height * s);

  for (let y = 0; y < world.height; y++) {
    for (let x = 0; x < world.width; x++) {
      const c = world.cells[cellIndex(world, x, y)]!;
      const cx = v.x + x * s;
      const cy = v.y + y * s;
      if (!c.revealed) {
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
      g.lineStyle(1, p.dark.num, 1).strokeRect(cx + 0.5, cy + 0.5, s - 1, s - 1);
      drawBiome(g, c.biome, cx, cy, s, hash(x, y));
    }
  }

  // Путь.
  if (opts.path?.length) {
    g.fillStyle(p.main.num, 1);
    const d = Math.max(2, Math.round(s / 6));
    for (const c of opts.path) g.fillRect(v.x + c.x * s + (s - d) / 2, v.y + c.y * s + (s - d) / 2, d, d);
  }

  // Локации.
  for (const def of Object.values(world.locations)) {
    if (!def.discovered || def.id.includes(':')) continue;
    const m = Math.max(2, Math.round(s * 0.22));
    const cx = v.x + def.wx * s;
    const cy = v.y + def.wy * s;
    g.fillStyle(p.screen.num, 1).fillRect(cx + m - 1, cy + m - 1, s - 2 * m + 2, s - 2 * m + 2);
    g.lineStyle(2, p.bright.num, 1).strokeRect(cx + m, cy + m, s - 2 * m, s - 2 * m);
    if (def.visited) g.fillStyle(p.main.num, 1).fillRect(cx + m + 3, cy + m + 3, s - 2 * m - 6, s - 2 * m - 6);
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
