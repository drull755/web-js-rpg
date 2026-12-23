import { registerSW } from 'virtual:pwa-register';
import { t } from '../core/i18n';
import { autosave, saveBlockedReason } from '../save';
import { activateWaiting, watchUpdates } from './swUpdate';

/**
 * Service worker: офлайн после первой загрузки. Новая версия не перезагружает игру сама —
 * показываем тост, обновление по кнопке (или подхватится при следующем запуске).
 */
export function initPwa(): void {
  if (import.meta.env.DEV) return;
  const toast = document.getElementById('update-toast');
  const label = toast?.querySelector('span');
  const button = toast?.querySelector('button');
  registerSW({
    onNeedRefresh() {
      if (!toast || !label || !button) return;
      label.textContent = t('update.available');
      button.textContent = t('update.apply');
      toast.style.display = 'flex';
    },
    // Сам браузер ищет новую версию только при загрузке страницы.
    onRegisteredSW(_url, reg) {
      if (reg) watchUpdates(() => reg.update());
    },
  });

  let busy = false;
  button?.addEventListener('click', () => {
    if (busy || !label) return;
    // В бою сохраняться нельзя: перезагрузка откатила бы игру к прошлому автосохранению.
    if (saveBlockedReason()) {
      label.textContent = t('update.blocked');
      return;
    }
    busy = true;
    button.disabled = true;
    button.textContent = t('update.busy');
    void applyUpdate();
  });
}

async function applyUpdate(): Promise<void> {
  try {
    await autosave();
    const reg = await navigator.serviceWorker.getRegistration();
    await activateWaiting(reg?.waiting);
  } catch (e) {
    console.warn('[pwa] обновление:', e);
  }
  window.location.reload();
}
