import Phaser from 'phaser';
import { appEvents } from '../core/events';
import { autosave } from '../save';

/** Сколько ждать, пока браузер сам вернёт WebGL. */
const GL_RESTORE_MS = 6000;

const portraitQuery = matchMedia('(orientation: portrait) and (pointer: coarse)');

/**
 * Жизненный цикл тонкого клиента:
 * - уход в фон (visibilitychange / pagehide) → событие `background` (пауза и автосохранение;
 *   сам Phaser при скрытии вкладки тоже останавливает цикл и звук);
 * - портрет на телефоне → игра спит под заглушкой «Поверните устройство»;
 * - потеря WebGL-контекста → показываем заглушку, Phaser сам восстанавливает ресурсы и шлёт RESTORE_WEBGL.
 */
export function initLifecycle(game: Phaser.Game): void {
  let backgrounded = false;
  const toBackground = () => {
    if (backgrounded) return;
    backgrounded = true;
    appEvents.emit('background', undefined);
  };
  const toForeground = () => {
    if (!backgrounded) return;
    backgrounded = false;
    appEvents.emit('foreground', undefined);
  };
  document.addEventListener('visibilitychange', () =>
    document.hidden ? toBackground() : toForeground(),
  );
  window.addEventListener('pagehide', toBackground);
  window.addEventListener('pageshow', toForeground);

  const applyOrientation = () => {
    const portrait = portraitQuery.matches;
    if (portrait) game.loop.sleep();
    else game.loop.wake();
    appEvents.emit('orientation', portrait);
  };
  portraitQuery.addEventListener('change', applyOrientation);
  applyOrientation();

  const renderer = game.renderer;
  if (renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
    // Браузер не всегда возвращает контекст сам: если экран виден, а графики всё нет — сохраняемся и перезагружаемся.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const lost = () => {
      document.body.classList.add('gl-lost');
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!document.body.classList.contains('gl-lost')) return;
        if (document.hidden) return lost();
        void autosave().finally(() => window.location.reload());
      }, GL_RESTORE_MS);
    };
    renderer.on(Phaser.Renderer.Events.LOSE_WEBGL, lost);
    renderer.on(Phaser.Renderer.Events.RESTORE_WEBGL, () => {
      clearTimeout(timer);
      document.body.classList.remove('gl-lost');
    });
    // Контекст могли отобрать ещё до подписки.
    if (renderer.gl.isContextLost()) lost();
  }
}

/** Просим браузер не вычищать IndexedDB с сохранениями. */
export async function requestPersistentStorage(): Promise<void> {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return;
    const granted = await navigator.storage?.persist?.();
    console.info(`[storage] persistent: ${granted ? 'да' : 'нет (браузер решит позже)'}`);
  } catch {
    // Нет Storage API — живём без гарантий.
  }
}
