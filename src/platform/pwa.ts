import { registerSW } from 'virtual:pwa-register';

/**
 * Service worker: офлайн после первой загрузки. Новая версия не перезагружает игру сама —
 * показываем тост, обновление по кнопке (или подхватится при следующем запуске).
 */
export function initPwa(): void {
  if (import.meta.env.DEV) return;
  const toast = document.getElementById('update-toast');
  const updateSW = registerSW({
    onNeedRefresh() {
      if (toast) toast.style.display = 'flex';
    },
  });
  toast?.querySelector('button')?.addEventListener('click', () => void updateSW(true));
}
