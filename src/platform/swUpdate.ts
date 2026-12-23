/**
 * Переход на новую версию по кнопке. `updateSW(true)` из vite-plugin-pwa здесь не годится: он перезагружает
 * страницу, только если при запуске ею уже управлял service worker. Android-клиент снимает его при каждом
 * старте, и нажатие «Обновить» молча ничего не делало. Поэтому сами ждём активации и перезагружаем всегда.
 */
export interface WaitingWorker {
  readonly state: string;
  postMessage(message: unknown): void;
  addEventListener(type: 'statechange', fn: () => void): void;
}

/** Активировать ожидающий service worker; false — не дождались за `timeoutMs` (перезагружаться всё равно можно). */
export function activateWaiting(worker: WaitingWorker | null | undefined, timeoutMs = 4000): Promise<boolean> {
  if (!worker) return Promise.resolve(false);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), timeoutMs);
    const check = (): void => {
      if (worker.state !== 'activated' && worker.state !== 'redundant') return;
      clearTimeout(timer);
      resolve(worker.state === 'activated');
    };
    worker.addEventListener('statechange', check);
    worker.postMessage({ type: 'SKIP_WAITING' });
    check();
  });
}

/** Как часто искать новую версию, пока игра открыта. */
export const UPDATE_EVERY_MS = 5 * 60_000;
/** Возврат в игру приходит сразу несколькими событиями — это одна проверка. */
const SAME_RETURN_MS = 3000;

/**
 * Одна проверка обновления: не чаще раза в `SAME_RETURN_MS` и не поверх незаконченной.
 * Нет сети — молчим, попробуем в следующий раз.
 */
export function updateChecker(update: () => Promise<unknown>, now: () => number = Date.now): () => Promise<boolean> {
  let last = -Infinity;
  let running = false;
  return async () => {
    if (running || now() - last < SAME_RETURN_MS) return false;
    last = now();
    running = true;
    try {
      await update();
      return true;
    } catch {
      return false;
    } finally {
      running = false;
    }
  };
}

/** Проверять при каждом возврате в игру и раз в пять минут, пока она на экране. */
export function watchUpdates(update: () => Promise<unknown>): void {
  const check = updateChecker(update);
  const ifVisible = (): void => {
    if (document.visibilityState === 'visible') void check();
  };
  document.addEventListener('visibilitychange', ifVisible);
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) ifVisible();
  });
  setInterval(ifVisible, UPDATE_EVERY_MS);
}
