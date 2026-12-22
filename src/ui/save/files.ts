/** Скачивание и выбор файлов сохранений через DOM (экспорт / импорт). */

import { holdFullscreen } from '../../platform/fullscreen';

/** Мост Android WebView-клиента (android/MainActivity.kt, AppBridge): WebView не скачивает blob-ссылки. */
interface AppBridge {
  saveFile?: (fileName: string, base64: string) => void;
}

function appBridge(): AppBridge | undefined {
  return (globalThis as { DustBeltApp?: AppBridge }).DustBeltApp;
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** Скачать Blob как файл (вызывать из обработчика тапа). В WebView-клиенте — через мост приложения. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const bridge = appBridge();
  if (bridge?.saveFile) {
    void blobToBase64(blob).then((b64) => bridge.saveFile!(fileName, b64));
    return;
  }
  // Нейтральный тип: по application/gzip часть браузеров дописывает к имени .gz
  const url = URL.createObjectURL(new Blob([blob], { type: 'application/octet-stream' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/**
 * Открыть системный выбор файла. Без фильтра типов: у `.sav` нет MIME, и на Android такие файлы
 * в выборе были бы недоступны; содержимое всё равно проверяется при импорте. Резолвится выбранным файлом или null при отмене
 * (событие `cancel` есть не везде — тогда промис просто не завершится, это безвредно).
 * Вызывать из обработчика тапа, иначе браузер не откроет диалог.
 */
export function pickFile(accept?: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    if (accept) input.accept = accept;
    input.style.display = 'none';
    const done = (f: File | null) => {
      input.remove();
      resolve(f);
    };
    input.addEventListener('change', () => done(input.files?.[0] ?? null), {
      once: true,
    });
    input.addEventListener('cancel', () => done(null), { once: true });
    document.body.appendChild(input);
    holdFullscreen();
    input.click();
  });
}
