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
