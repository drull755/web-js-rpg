/**
 * Системные панели видны, хотя страница числится полноэкранной: Android показывает их после шторки, звонка
 * или переключения приложений и не всегда прячет обратно. Окно тогда ниже экрана.
 */
export function barsVisible(innerH: number, screenH: number): boolean {
  return screenH - innerH > 12;
}
