/** Скачивание и выбор файлов сохранений через DOM (экспорт / импорт). */

/** Скачать Blob как файл (вызывать из обработчика тапа). */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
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
 * Открыть системный выбор файла. Резолвится выбранным файлом или null при отмене
 * (событие `cancel` есть не везде — тогда промис просто не завершится, это безвредно).
 * Вызывать из обработчика тапа, иначе браузер не откроет диалог.
 */
export function pickFile(
  accept = '.sav,.json,.gz,application/json,application/gzip',
): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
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
    input.click();
  });
}
