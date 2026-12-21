import type Phaser from 'phaser';
import { glowShadow } from '../crt';
import type { Rect } from '../metal';
import { theme } from '../theme';
import { makeTermText } from '../widgets';

/** То, что вкладка КПК получает от сцены: область, учёт объектов и перерисовка. */
export interface TabCtx {
  scene: Phaser.Scene;
  r: Rect;
  /** Зарегистрировать объект или виджет: он будет уничтожен при смене или перерисовке вкладки. */
  own<T extends { destroy(): void }>(o: T): T;
  /** Перерисовать вкладку сразу (после изменения данных). */
  redraw(): void;
}

/** Текст люминофора со свечением, учтённый во вкладке. */
export function termText(
  ctx: TabCtx,
  x: number,
  y: number,
  text: string,
  style: Phaser.Types.GameObjects.Text.TextStyle = {},
): Phaser.GameObjects.Text {
  const color = (style.color as string | undefined) ?? theme.phosphor.main.css;
  return ctx.own(glowShadow(makeTermText(ctx.scene, x, y, text, { lineSpacing: 2, ...style }), color));
}
