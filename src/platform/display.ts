import Phaser from 'phaser';

/**
 * Экран: canvas подстраивается под реальный размер окна и devicePixelRatio (DPR ≤ 2 ради производительности).
 *
 * Схема: внутренний размер canvas = CSS-размер × DPR, а Phaser-зум = 1/DPR, так что на экране canvas
 * ровно во всё окно и чёткий на hi-dpi. Камеры сцен получают zoom = DPR через `fitCamera`,
 * поэтому сцены верстают в CSS-пикселях и не думают о DPR.
 */
export const MAX_DPR = 2;

export function getDpr(): number {
  return Math.min(window.devicePixelRatio || 1, MAX_DPR);
}

export function getViewportSize(): { width: number; height: number } {
  // Пока страница не показана (предзагрузка, старт с ярлыка), окно бывает нулевым, а WebGL на нём не запускается.
  return { width: window.innerWidth || screen.width, height: window.innerHeight || screen.height };
}

export interface SafeArea {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Отступы от вырезов экрана в CSS-пикселях (env(safe-area-inset-*) из index.html). */
export function getSafeArea(): SafeArea {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string) => parseFloat(style.getPropertyValue(name)) || 0;
  return {
    top: read('--safe-top'),
    right: read('--safe-right'),
    bottom: read('--safe-bottom'),
    left: read('--safe-left'),
  };
}

/** Размер сцены в CSS-пикселях. */
export function cssSize(scene: Phaser.Scene): { width: number; height: number } {
  const dpr = getDpr();
  return { width: scene.scale.width / dpr, height: scene.scale.height / dpr };
}

/** Камера сцены: начало координат в левом верхнем углу, единица = CSS-пиксель. */
export function fitCamera(scene: Phaser.Scene): void {
  const cam = scene.cameras.main;
  cam.setOrigin(0, 0);
  cam.setSize(scene.scale.width, scene.scale.height);
  cam.setZoom(getDpr());
}

/** Подгоняет canvas под окно при повороте, смене размера и DPR (перенос окна на другой монитор). */
export function initDisplay(game: Phaser.Game): void {
  let pending = false;
  const apply = () => {
    pending = false;
    const dpr = getDpr();
    const { width, height } = getViewportSize();
    const w = Math.round(width * dpr);
    const h = Math.round(height * dpr);
    if (w === game.scale.width && h === game.scale.height && game.scale.zoom === 1 / dpr) return;
    game.scale.setZoom(1 / dpr);
    game.scale.resize(w, h);
  };
  const schedule = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(apply);
  };
  window.addEventListener('resize', schedule);
  window.visualViewport?.addEventListener('resize', schedule);
  screen.orientation?.addEventListener('change', schedule);
  // Возврат из фона и смена полного экрана: `resize` мог прийти, пока страница была скрыта, или запоздать.
  const settle = () => {
    schedule();
    setTimeout(schedule, 400);
  };
  for (const ev of ['visibilitychange', 'fullscreenchange'] as const) document.addEventListener(ev, settle);
  window.addEventListener('pageshow', settle);
  // Размер мог измениться между созданием игры и этой подпиской — иначе canvas остался бы пустым.
  settle();
}

/** Убрать заставку «Загрузка…» (index.html): есть что показать. */
export function hideLoader(): void {
  document.getElementById('loader')?.remove();
}
