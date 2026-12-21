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

/** Порог «мало ОЗ» для сегментной полосы (как у игрока в HUD): ≤ 30 %. */
export const LOW_HP_RATIO = 0.3;

export function isLowHp(current: number, max: number): boolean {
  return max > 0 && current / max <= LOW_HP_RATIO;
}

/** Строка ОЗ цели: «ОЗ 12/20» (значения округляются и зажимаются в 0..max). */
export function hpLine(label: string, current: number, max: number): string {
  const m = Math.max(0, Math.round(max));
  const c = Math.min(m, Math.max(0, Math.round(current)));
  return `${label} ${c}/${m}`;
}
