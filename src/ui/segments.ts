/** Расчёт сегментных индикаторов (HP, ОД) — чистая функция, покрыта тестами. */

export type SegmentState = 'on' | 'half' | 'off';

/**
 * Делит шкалу на `segments` делений. Деление «горит», если покрыто целиком, «тлеет» (half),
 * если покрыто частично. Ненулевое значение всегда зажигает хотя бы половину первого деления,
 * чтобы 1 HP из 100 не выглядел как смерть.
 */
export function segmentStates(current: number, max: number, segments: number): SegmentState[] {
  const n = Math.max(1, Math.floor(segments));
  if (!(max > 0)) return Array.from({ length: n }, () => 'off');
  const ratio = Math.min(1, Math.max(0, current / max));
  const filled = ratio * n;
  return Array.from({ length: n }, (_, i): SegmentState => {
    if (filled >= i + 1 - 1e-9) return 'on';
    if (filled > i) return 'half';
    return 'off';
  });
}
