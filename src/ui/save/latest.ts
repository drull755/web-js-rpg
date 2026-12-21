/** Самое свежее сохранение для «ПРОДОЛЖИТЬ»: кэш, чтобы меню не ждало IndexedDB при каждой перерисовке. */
import { latestSave, type SaveEntry } from '../../save';

/** undefined — ещё не читали, null — сохранений нет. */
let cached: SaveEntry | null | undefined;

export function cachedLatest(): SaveEntry | null | undefined {
  return cached;
}

export async function refreshLatest(): Promise<SaveEntry | null> {
  try {
    cached = (await latestSave()) ?? null;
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
