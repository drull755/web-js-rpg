/**
 * Тап по объекту: палец опустился на него и поднялся с него же, не уходя. Голый `pointerup` срабатывает и тогда,
 * когда жест начался в другом месте (прокрутил список и отпустил палец над кнопкой), — для кнопок не годится.
 */
export interface TapTarget {
  on(event: string, fn: (...args: never[]) => void): unknown;
}

export function onTap(target: TapTarget, fn: () => void): void {
  let armed = false;
  target.on('pointerdown', () => {
    armed = true;
  });
  target.on('pointerout', () => {
    armed = false;
  });
  target.on('pointerup', () => {
    if (!armed) return;
    armed = false;
    fn();
  });
}
