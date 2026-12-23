/** Самое свежее сохранение для «ПРОДОЛЖИТЬ»: кэш, чтобы меню не ждало IndexedDB при каждой перерисовке. */
import { latestSave, resetSaveStore, type SaveEntry } from '../../save';

/** Chrome на Android иногда не отвечает на открытие базы после возврата в игру: ждём и открываем заново. */
const READ_TIMEOUT_MS = 3000;

function readOnce(): Promise<SaveEntry | undefined> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('IndexedDB не отвечает')), READ_TIMEOUT_MS);
    latestSave().then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/** undefined — ещё не читали, null — сохранений нет. */
let cached: SaveEntry | null | undefined;

export function cachedLatest(): SaveEntry | null | undefined {
  return cached;
}

export async function refreshLatest(): Promise<SaveEntry | null> {
  try {
    cached =
      (await readOnce().catch(() => {
        resetSaveStore();
        return readOnce();
      })) ?? null;
  } catch (e) {
    console.warn('[save] не удалось прочитать сохранения', e);
    cached = null;
  }
  return cached;
}

/** Сохранения поменялись — перечитать при следующем показе меню. */
export function invalidateLatest(): void {
  cached = undefined;
}
