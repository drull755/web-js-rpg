import Phaser from 'phaser';

/** Открыта как установленное приложение (PWA / TWA) — там браузерного UI и так нет. */
export function isInstalledApp(): boolean {
  return (
    matchMedia('(display-mode: fullscreen)').matches ||
    matchMedia('(display-mode: standalone)').matches
  );
}

interface LockableOrientation {
  lock?: (orientation: 'landscape') => Promise<void>;
}

/** Блокирует альбомную ориентацию там, где браузер это разрешает (обычно только в fullscreen). */
export async function tryLockLandscape(): Promise<void> {
  try {
    await (screen.orientation as unknown as LockableOrientation | undefined)?.lock?.('landscape');
  } catch {
    // Не поддерживается или нельзя без fullscreen — остаётся заглушка «Поверните устройство».
  }
}

async function enterFullscreen(): Promise<void> {
  if (!isInstalledApp() && !document.fullscreenElement && document.documentElement.requestFullscreen) {
    try {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    } catch {
      return;
    }
  }
  await tryLockLandscape();
}

/** Звук разблокируется только после жеста пользователя (autoplay-политика). */
function unlockAudio(game: Phaser.Game): void {
  const sound = game.sound;
  if (sound instanceof Phaser.Sound.WebAudioSoundManager && sound.context.state === 'suspended') {
    void sound.context.resume();
  }
}

/**
 * Пауза перед полным экраном. `requestFullscreen` расходует жест пользователя, а `pointerup` приходит раньше
 * `mouseup`/`touchend`, по которым Phaser разбирает тап: без паузы выбор файла (импорт) браузер молча блокирует.
 */
const FULLSCREEN_DELAY_MS = 60;
let heldUntil = 0;

/** Не уходить в полный экран: тап открыл системное окно (выбор файла, сохранение). Звать прямо из обработчика тапа. */
export function holdFullscreen(ms = 1000): void {
  heldUntil = performance.now() + ms;
}

/**
 * На каждом тапе, если мы не во весь экран, — входим в fullscreen и пытаемся зафиксировать ориентацию.
 * Fullscreen API требует жеста пользователя, поэтому только из обработчика касания.
 */
export function initFullscreen(game: Phaser.Game): void {
  window.addEventListener(
    'pointerup',
    () => {
      unlockAudio(game);
      setTimeout(() => {
        if (performance.now() >= heldUntil) void enterFullscreen();
      }, FULLSCREEN_DELAY_MS);
    },
    { passive: true },
  );
}
