/**
 * Раскладка подписей локаций на глобальной карте: подписи не перекрывают друг друга.
 * Чистый TS, без Phaser. Важные раскладываются первыми; кому места не хватило — без подписи
 * (она появится при выборе локации или на более крупном масштабе).
 */
export interface LabelBox {
  id: string;
  /** Левый верхний угол клетки локации. */
  x: number;
  y: number;
  /** Размер подписи. */
  w: number;
  h: number;
  /** Больше — раньше занимает место. */
  priority: number;
  /** Показать, даже если придётся закрыть чужой значок (выбранная локация). */
  force?: boolean;
}

export interface LabelBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

const GAP = 2;

/**
 * Позиции подписей по id. Варианты места: справа от значка, слева, под ним, над ним — не закрывая
 * чужих подписей и значков (значок может закрыть только `force`). Выбор зависит только от взаимного расположения
 * и границ, поэтому при перетаскивании карты подписи не прыгают.
 */
export function placeLabels(labels: readonly LabelBox[], cell: number, bounds: LabelBounds): Map<string, { x: number; y: number }> {
  const out = new Map<string, { x: number; y: number }>();
  const placed: LabelBounds[] = [];
  const hit = (a: LabelBounds, b: LabelBounds): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const order = [...labels].sort((a, b) => b.priority - a.priority || (a.id < b.id ? -1 : 1));
  for (const l of order) {
    const midY = l.y + (cell - l.h) / 2;
    const midX = l.x + (cell - l.w) / 2;
    const spots = [
      { x: l.x + cell + GAP, y: midY },
      { x: l.x - GAP - l.w, y: midY },
      { x: midX, y: l.y + cell + GAP },
      { x: midX, y: l.y - GAP - l.h },
    ]
      .map((s) => ({ x: Math.round(s.x), y: Math.round(s.y), w: l.w, h: l.h }))
      .filter((s) => s.x >= bounds.x && s.x + s.w <= bounds.x + bounds.w && s.y >= bounds.y && s.y + s.h <= bounds.y + bounds.h)
      .filter((s) => !placed.some((p) => hit(s, p)));
    const clean = spots.find((s) => !labels.some((o) => o.id !== l.id && hit(s, { x: o.x, y: o.y, w: cell, h: cell })));
    const spot = clean ?? (l.force ? spots[0] : undefined);
    if (!spot) continue;
    placed.push(spot);
    out.set(l.id, { x: spot.x, y: spot.y });
  }
  return out;
}
