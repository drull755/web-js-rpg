/**
 * Геометрия UI боя без Phaser (покрыта тестами): окно очереди инициативы и силуэты
 * для прицельного выстрела — человек анфас и зверь в профиль из простых линий.
 */
import type { BodyPart } from '../../rules/combat/types';
import type { Rect } from '../metal';
import type { Creature } from './state';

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

// ── Силуэты ────────────────────────────────────────────────────────

export interface Point2 {
  x: number;
  y: number;
}

/** Фигура в собственных координатах (w×h): ломаные, окружности, эллипсы и точки привязки частей тела. */
export interface Silhouette {
  w: number;
  h: number;
  lines: Point2[][];
  circles: { x: number; y: number; r: number }[];
  ellipses: { x: number; y: number; rx: number; ry: number }[];
  /** Куда тянется выноска от кнопки части тела. */
  anchors: Record<BodyPart, Point2>;
  /** Какие части в левой и правой колонке кнопок (сверху вниз). */
  columns: { left: BodyPart[]; right: BodyPart[] };
}

const pts = (...xy: number[]): Point2[] => {
  const out: Point2[] = [];
  for (let i = 0; i + 1 < xy.length; i += 2) out.push({ x: xy[i] ?? 0, y: xy[i + 1] ?? 0 });
  return out;
};

/** Человек анфас. Левая рука и нога — со стороны левой колонки кнопок. */
const HUMAN: Silhouette = {
  w: 100,
  h: 200,
  lines: [
    pts(50, 36, 50, 43), // шея
    pts(28, 45, 72, 45, 66, 110, 34, 110, 28, 45), // торс
    pts(46, 62, 54, 62), // ремни разгрузки
    pts(36, 86, 64, 86),
    pts(28, 47, 17, 88, 12, 124), // левая рука
    pts(72, 47, 83, 88, 88, 124), // правая рука
    pts(40, 111, 36, 156, 33, 197, 26, 197), // левая нога
    pts(60, 111, 64, 156, 67, 197, 74, 197), // правая нога
    pts(43, 19, 48, 19), // глаза
    pts(52, 19, 57, 19),
  ],
  circles: [{ x: 50, y: 21, r: 14 }],
  ellipses: [],
  anchors: {
    head: { x: 38, y: 13 },
    eyes: { x: 56, y: 19 },
    torso: { x: 60, y: 76 },
    leftArm: { x: 16, y: 92 },
    rightArm: { x: 85, y: 100 },
    leftLeg: { x: 36, y: 160 },
    rightLeg: { x: 65, y: 168 },
  },
  columns: { left: ['head', 'leftArm', 'leftLeg'], right: ['eyes', 'torso', 'rightArm', 'rightLeg'] },
};

/** Зверь (пёс, крыса-переросток) в профиль мордой вправо. «Руки» — передние лапы, «ноги» — задние. */
const BEAST: Silhouette = {
  w: 170,
  h: 100,
  lines: [
    pts(116, 44, 130, 34), // шея
    pts(32, 42, 18, 30, 10, 32), // хвост
    pts(104, 64, 101, 81, 103, 97, 109, 97), // передняя лапа (дальняя)
    pts(116, 62, 119, 80, 117, 97, 123, 97), // передняя лапа (ближняя)
    pts(42, 64, 36, 80, 40, 97, 46, 97), // задняя лапа (дальняя)
    pts(56, 66, 60, 82, 56, 97, 62, 97), // задняя лапа (ближняя)
    pts(147, 33, 162, 38, 147, 44), // морда
    pts(133, 21, 136, 12, 141, 22), // ухо
    pts(146, 31, 149, 31), // глаз
  ],
  circles: [{ x: 140, y: 32, r: 11 }],
  ellipses: [{ x: 76, y: 50, rx: 44, ry: 19 }],
  anchors: {
    head: { x: 138, y: 22 },
    eyes: { x: 148, y: 31 },
    torso: { x: 78, y: 48 },
    leftArm: { x: 102, y: 84 },
    rightArm: { x: 118, y: 86 },
    leftLeg: { x: 37, y: 84 },
    rightLeg: { x: 59, y: 88 },
  },
  columns: { left: ['torso', 'leftLeg', 'rightLeg'], right: ['head', 'eyes', 'leftArm', 'rightArm'] },
};

export function silhouette(creature: Creature): Silhouette {
  return creature === 'beast' ? BEAST : HUMAN;
}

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
