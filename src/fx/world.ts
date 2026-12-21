/**
 * Эффекты глобальной карты: «бегущий» огонёк по проложенному пути (от игрока к цели), мерцание
 * только что открытой локации и пульсирующая метка локации отслеживаемого квеста.
 * Один Graphics поверх карты; перерисовка по таймеру ~12 раз в секунду, а без пути и меток — никакой.
 */
import Phaser from 'phaser';
import { gameSettings } from '../ui/settings';
import { theme } from '../ui/theme';
import type { WorldView } from '../world/render';

export interface Cell {
  x: number;
  y: number;
}

/** Длина «хвоста» огонька, клеток. */
export const PATH_TAIL = 3;
const TICK_MS = 80;
/** Сколько мерцает открытая локация, мс. */
export const FLICKER_MS = 1400;

/** Индексы клеток пути, подсвеченных на шаге `step`: голова и хвост, по кругу. */
export function marchCells(pathLen: number, step: number, tail = PATH_TAIL): number[] {
  if (pathLen <= 0) return [];
  const span = pathLen + tail;
  const head = ((step % span) + span) % span;
  const out: number[] = [];
  for (let k = 0; k < tail; k++) {
    const i = head - k;
    if (i >= 0 && i < pathLen) out.push(i);
  }
  return out;
}

/** Видна ли мерцающая локация в момент `t` (мс от начала): неровное мерцание, к концу — ровно. */
export function flickerOn(t: number): boolean {
  if (t >= FLICKER_MS) return true;
  const phase = Math.floor(t / 70);
  // псевдослучайный, но детерминированный рисунок мерцания
  return ((phase * 2654435761) >>> 0) % 5 > 1;
}

export class WorldFx {
  private readonly gfx: Phaser.GameObjects.Graphics;
  private path: Cell[] = [];
  private step = 0;
  private flicker: { cell: Cell; t: number }[] = [];
  private tracked?: Cell;
  private clock = 0;
  private readonly timer: Phaser.Time.TimerEvent;

  constructor(
    private readonly scene: Phaser.Scene,
    private view: WorldView,
  ) {
    this.gfx = scene.add.graphics();
    // Таймер и Graphics принадлежат сцене: при её остановке уходят сами; при перестройке — destroy().
    this.timer = scene.time.addEvent({ delay: TICK_MS, loop: true, callback: () => this.tick(TICK_MS) });
  }

  setView(v: WorldView): void {
    this.view = v;
    this.draw();
  }

  setPath(path: readonly Cell[]): void {
    this.path = path.map((c) => ({ ...c }));
    this.draw();
  }

  /** Локация открыта — помигать ею. */
  flickerAt(cell: Cell): void {
    if (!gameSettings.fx) return;
    this.flicker.push({ cell: { ...cell }, t: 0 });
  }

  /** Клетка локации отслеживаемого квеста (undefined — нет). */
  setTracked(cell: Cell | undefined): void {
    this.tracked = cell ? { ...cell } : undefined;
    this.draw();
  }

  /** Graphics эффектов (маска области карты, M8: карта двигается и масштабируется). */
  get graphics(): Phaser.GameObjects.Graphics {
    return this.gfx;
  }

  /** Рисовать поверх перерисованной карты (Graphics карты создан позже — поднимаем наверх). */
  bringToTop(): void {
    this.scene.children.bringToTop(this.gfx);
  }

  private tick(dt: number): void {
    this.clock += dt;
    this.step++;
    for (const f of this.flicker) f.t += dt;
    this.flicker = this.flicker.filter((f) => f.t < FLICKER_MS + 100);
    if (this.path.length || this.flicker.length || this.tracked) this.draw();
  }

  private draw(): void {
    const g = this.gfx.clear();
    const p = theme.phosphor;
    const s = this.view.cell;
    const vx = this.view.x;
    const vy = this.view.y;
    if (this.path.length && gameSettings.fx) {
      const d = Math.max(2, Math.round(s / 6)) + 2;
      marchCells(this.path.length, this.step).forEach((i, k) => {
        const c = this.path[i]!;
        g.fillStyle(k === 0 ? p.bright.num : p.main.num, k === 0 ? 1 : 0.6 - k * 0.15);
        g.fillRect(Math.round(vx + c.x * s + (s - d) / 2), Math.round(vy + c.y * s + (s - d) / 2), d, d);
      });
    }
    for (const f of this.flicker) {
      const m = Math.max(2, Math.round(s * 0.22));
      const x = vx + f.cell.x * s;
      const y = vy + f.cell.y * s;
      if (!flickerOn(f.t)) {
        // «гаснет»: закрываем значок цветом экрана
        g.fillStyle(p.screen.num, 1).fillRect(x + m - 1, y + m - 1, s - 2 * m + 2, s - 2 * m + 2);
      } else if (f.t < FLICKER_MS) {
        g.lineStyle(1, p.bright.num, 0.8).strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
      }
    }
    if (this.tracked) {
      const x = vx + this.tracked.x * s;
      const y = vy + this.tracked.y * s;
      const pulse = gameSettings.fx ? 0.5 + 0.5 * Math.abs(Math.sin(this.clock / 300)) : 1;
      const color = 0xffb040;
      g.lineStyle(1, color, pulse).strokeRect(x - 1.5, y - 1.5, s + 3, s + 3);
      // флажок-ромб над клеткой
      const cx = Math.round(x + s / 2);
      const ty = y - 5;
      g.fillStyle(color, pulse).fillRect(cx - 2, ty, 5, 1).fillRect(cx - 1, ty + 1, 3, 1).fillRect(cx, ty + 2, 1, 1);
    }
  }

  destroy(): void {
    this.timer.remove();
    this.gfx.destroy();
  }
}
