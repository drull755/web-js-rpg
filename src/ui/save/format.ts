/** Строки слотов сохранений для терминальных меню. Чистые функции — без Phaser. */
import { t } from '../../core/i18n';
import { locName } from '../../world/names';
import type { SaveMeta, SaveSlot } from '../../save';

function pad2(n: number): string {
  return n.toString().padStart(2, '0');
}

/** «21.12 16:52» в локальном времени. */
export function formatSavedAt(ts: number): string {
  const d = new Date(ts);
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function slotName(slot: SaveSlot): string {
  return slot === 'auto' ? t('save.auto') : `${t('save.slot')} ${slot}`;
}

function cut(s: string, n: number): string {
  if (n <= 1) return '';
  return s.length <= n ? s : `${s.slice(0, n - 1)}…`;
}

/**
 * «СЛОТ 1 · ИВАН · УР.3 · ПУСТОШЬ · ДЕНЬ 2 · 21.12 16:52», не длиннее `maxChars`
 * (сначала ужимается локация, потом имя). Пустой слот — «СЛОТ 1 · [ПУСТО]».
 */
export function formatSlotLine(slot: SaveSlot, meta: SaveMeta | undefined, maxChars = 80): string {
  const head = slotName(slot);
  if (!meta) return `${head} · ${t('save.empty')}`;
  const sep = ' · ';
  const level = `${t('save.level')}${meta.level}`;
  const day = `${t('save.day')} ${meta.day}`;
  const date = formatSavedAt(meta.savedAt);
  let name = meta.name.toUpperCase();
  let loc = locName({ name: meta.location }).toUpperCase();
  const fixed = [head, level, day, date].join(sep).length + sep.length * 2;
  let room = maxChars - fixed;
  if (name.length + loc.length > room) {
    name = cut(name, Math.max(6, Math.ceil(room / 2)));
    room -= name.length;
    loc = cut(loc, room);
  }
  return [head, name, level, loc, day, date].filter((s) => s.length > 0).join(sep);
}
