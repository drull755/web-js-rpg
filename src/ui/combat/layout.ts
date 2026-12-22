/**
 * Геометрия UI боя без Phaser (покрыта тестами): окно очереди инициативы, поля карты
 * под интерфейс, место силуэта и кнопок прицела. Сами силуэты — silhouettes.ts.
 */
import type { Rect } from '../metal';
import type { Silhouette } from './silhouettes';

// ── Очередь инициативы ─────────────────────────────────────────────

export interface QueueWindow {
  /** Индексы участников в порядке показа. */
  indices: number[];
  plateW: number;
  /** Сколько не влезло (показываем «+N»). */
  hidden: number;
}

export const QUEUE_MIN_W = 84;
export const QUEUE_MAX_W = 132;
export const QUEUE_GAP = 4;
/** Ширина места под «+N», когда не все влезают. */
export const QUEUE_MORE_W = 36;

/**
 * Какие плашки показать в одну строку шириной `availW`. Если влезают все — в исходном порядке
 * (подсветка просто едет по строке). Если нет — текущий первым и дальше по кругу, сколько влезет,
 * а в конце «+N».
 */
export function queueWindow(count: number, current: number, availW: number): QueueWindow {
  if (count <= 0) return { indices: [], plateW: QUEUE_MIN_W, hidden: 0 };
  const fitAll = Math.floor((availW + QUEUE_GAP) / (QUEUE_MIN_W + QUEUE_GAP));
  if (fitAll >= count) {
    const plateW = Math.min(QUEUE_MAX_W, Math.floor((availW - QUEUE_GAP * (count - 1)) / count));
    return { indices: Array.from({ length: count }, (_, i) => i), plateW, hidden: 0 };
  }
  const room = availW - QUEUE_MORE_W - QUEUE_GAP;
  const k = Math.max(1, Math.floor((room + QUEUE_GAP) / (QUEUE_MIN_W + QUEUE_GAP)));
  const start = current >= 0 && current < count ? current : 0;
  const indices = Array.from({ length: k }, (_, i) => (start + i) % count);
  const plateW = Math.max(48, Math.floor((room - QUEUE_GAP * (k - 1)) / k));
  return { indices, plateW: Math.min(QUEUE_MAX_W, plateW), hidden: count - k };
}

// ── Поля карты под интерфейс ───────────────────────────────────────

/** Высота строки очереди инициативы. */
export const QUEUE_H = 30;
/** Высота ряда боевых кнопок над панелью HUD (самая высокая — «КОНЕЦ ХОДА») и зазор под ним. */
export const COMBAT_ROW_H = 56;
export const COMBAT_ROW_GAP = 4;
/** Ширина панели атаки у правого края и её отступ вместе с рамкой. */
export const ATTACK_PANEL_W = 264;
const ATTACK_PANEL_PAD = 16;
const MAP_INSET_GAP = 8;

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * На сколько CSS-пикселей камера карты может уйти за край карты: столько закрывают вырез экрана и — в бою —
 * очередь ходов сверху, ряд кнопок снизу и панель атаки справа. Без этого крайние клетки не вывести из-под интерфейса.
 */
export function mapInsets(combat: boolean, safe: { top: number; right: number; left: number }): Insets {
  return {
    top: safe.top + (combat ? 6 + QUEUE_H + MAP_INSET_GAP : 0),
    right: safe.right + (combat ? ATTACK_PANEL_W + ATTACK_PANEL_PAD : 0),
    bottom: combat ? COMBAT_ROW_GAP + COMBAT_ROW_H + MAP_INSET_GAP : 0,
    left: safe.left,
  };
}

// ── Прицел: место силуэта и кнопок ─────────────────────────────────

/** Вписать фигуру в прямоугольник с сохранением пропорций, по центру. */
export function fitSilhouette(s: Silhouette, r: Rect): { scale: number; x: number; y: number } {
  const scale = Math.max(0.01, Math.min(r.w / s.w, r.h / s.h));
  return { scale, x: r.x + (r.w - s.w * scale) / 2, y: r.y + (r.h - s.h * scale) / 2 };
}

/**
 * Раскладка кнопок колонки по вертикали: каждая стремится к своей желаемой высоте `want`
 * (центр кнопки), но кнопки не перекрываются (шаг ≥ size + gap) и не выходят за [top, bottom].
 * Возвращает центры в том же порядке.
 */
export function stackColumn(want: readonly number[], size: number, gap: number, top: number, bottom: number): number[] {
  const n = want.length;
  if (n === 0) return [];
  const step = size + gap;
  const span = bottom - top;
  // не влезают даже вплотную — равномерно по всей высоте
  if (n * size + (n - 1) * gap > span) {
    const s = n > 1 ? (span - size) / (n - 1) : 0;
    return want.map((_, i) => top + size / 2 + s * i);
  }
  const ys = want.map((y) => Math.min(Math.max(y, top + size / 2), bottom - size / 2));
  // сверху вниз раздвигаем, затем снизу вверх прижимаем к нижнему краю
  for (let i = 1; i < n; i++) ys[i] = Math.max(ys[i] ?? 0, (ys[i - 1] ?? 0) + step);
  ys[n - 1] = Math.min(ys[n - 1] ?? 0, bottom - size / 2);
  for (let i = n - 2; i >= 0; i--) ys[i] = Math.min(ys[i] ?? 0, (ys[i + 1] ?? 0) - step);
  return ys;
}
