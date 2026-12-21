/**
 * Сохранения в IndexedDB (spec 11): слоты `slot:auto`, `slot:1..3`.
 * Запись — { meta, state }; meta читается списком без разбора всего состояния в UI.
 * IndexedDB асинхронна и копирует объект при записи — UI не ждёт диска.
 */
import { createStore, del, get, getMany, set } from 'idb-keyval';
import type { UseStore } from 'idb-keyval';
import { getGame, hasGame, setGame } from '../model/game';
import type { GameState } from '../model/gameState';
import { syncUidCounter } from '../model/inventory';
import { migrate } from './migrations';
import { SaveError, validateGameState } from './schema';

export type SaveSlot = 'auto' | 1 | 2 | 3;
export const SAVE_SLOTS: readonly SaveSlot[] = ['auto', 1, 2, 3];
export const MANUAL_SLOTS: readonly SaveSlot[] = [1, 2, 3];

export interface SaveMeta {
  /** Имя персонажа. */
  name: string;
  level: number;
  /** Название локации или «Глобальная карта». */
  location: string;
  day: number;
  /** Date.now() на момент записи. */
  savedAt: number;
  /** Версия формата GameState. */
  version: number;
}

export interface SaveRecord {
  meta: SaveMeta;
  state: GameState;
}

export interface SaveEntry {
  slot: SaveSlot;
  meta: SaveMeta;
}

export function slotKey(slot: SaveSlot): string {
  return `slot:${slot}`;
}

// ── Хранилище ───────────────────────────────────────────────────────

let store: UseStore | null = null;

/** Отдельная база, создаётся при первом обращении (в тестах — fake-indexeddb). */
function db(): UseStore {
  store ??= createStore('dusty-belt', 'saves');
  return store;
}

/** Тесты: сбросить кэш хранилища (после пересоздания fake-indexeddb). */
export function resetSaveStore(): void {
  store = null;
}

// ── Мета и снимок ───────────────────────────────────────────────────

export function makeMeta(g: GameState, savedAt = Date.now()): SaveMeta {
  const loc = g.currentLocation ? g.world.locations[g.currentLocation] : undefined;
  return {
    name: g.player.character.name,
    level: g.player.character.level,
    location: loc?.name ?? 'Глобальная карта',
    day: g.time.day,
    savedAt,
    version: g.version,
  };
}

/**
 * Снимок через JSON: отвязывает запись от живого состояния и сразу ловит несериализуемое
 * (класс, функцию, NaN) — сохранение никогда не пишет то, что потом не загрузится.
 */
export function snapshot(g: GameState): GameState {
  return JSON.parse(JSON.stringify(g)) as GameState;
}

/** Довести сырое состояние до текущей версии и проверить схему. */
export function restoreState(raw: unknown): GameState {
  return validateGameState(migrate(raw));
}

function validSlot(slot: SaveSlot): void {
  if (!SAVE_SLOTS.includes(slot)) throw new SaveError(`Нет такого слота: ${String(slot)}`);
}

// ── Блокировка (бой) ────────────────────────────────────────────────

let blockedReason: string | null = null;
let pendingAutosave = false;

/** Карта ставит причину на время боя; при снятии выполняется отложенное автосохранение. */
export function setSaveBlocked(reason: string | null): void {
  blockedReason = reason;
  if (reason === null && pendingAutosave) {
    pendingAutosave = false;
    void autosave();
  }
}

export function saveBlockedReason(): string | null {
  return blockedReason;
}

// ── Операции ────────────────────────────────────────────────────────

/** Записи идут по очереди, чтобы автосейв и ручное сохранение не перемешались. */
let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job);
  queue = run.catch(() => undefined);
  return run;
}

/** Сохранить текущую игру в слот. Бросает SaveError, если игры нет или сохранение заблокировано. */
export function saveGame(slot: SaveSlot): Promise<SaveMeta> {
  validSlot(slot);
  if (!hasGame()) return Promise.reject(new SaveError('Нет начатой игры'));
  if (blockedReason) {
    return Promise.reject(new SaveError(`Сейчас нельзя сохраниться: ${blockedReason}`));
  }
  const state = snapshot(getGame());
  const record: SaveRecord = { meta: makeMeta(state), state };
  return enqueue(async () => {
    await set(slotKey(slot), record, db());
    return record.meta;
  });
}

/** Прочитать и восстановить состояние слота, не ставя его в игру. */
export async function readSave(slot: SaveSlot): Promise<GameState> {
  validSlot(slot);
  const rec: unknown = await get(slotKey(slot), db());
  if (rec === undefined) throw new SaveError('Слот пуст');
  if (typeof rec !== 'object' || rec === null || !('state' in rec)) {
    throw new SaveError('Сохранение повреждено: нет состояния игры');
  }
  return restoreState((rec as { state: unknown }).state);
}

/** Поставить состояние в игру: синхронизировать счётчики и разослать события. */
export function applyLoadedState(g: GameState): void {
  const uids: string[] = g.player.inventory.items.map((s) => s.uid);
  for (const d of Object.values(g.locations)) {
    for (const c of Object.values(d.containers)) for (const it of c.items ?? []) uids.push(it.uid);
  }
  syncUidCounter(uids);
  setGame(g);
}

/** Загрузить слот в игру. */
export async function loadGame(slot: SaveSlot): Promise<GameState> {
  const g = await readSave(slot);
  applyLoadedState(g);
  return g;
}

function isMeta(v: unknown): v is SaveMeta {
  if (typeof v !== 'object' || v === null) return false;
  const m = v as Record<string, unknown>;
  return typeof m.name === 'string' && typeof m.savedAt === 'number';
}

/** Занятые слоты с мета, в порядке auto, 1, 2, 3. Битые записи пропускаются. */
export async function listSaves(): Promise<SaveEntry[]> {
  const recs: unknown[] = await getMany(SAVE_SLOTS.map(slotKey), db());
  const out: SaveEntry[] = [];
  SAVE_SLOTS.forEach((slot, i) => {
    const r = recs[i];
    if (typeof r === 'object' && r !== null && isMeta((r as { meta?: unknown }).meta)) {
      out.push({ slot, meta: (r as SaveRecord).meta });
    }
  });
  return out;
}

/** Самое свежее сохранение (для «Продолжить»). */
export async function latestSave(): Promise<SaveEntry | undefined> {
  const all = await listSaves();
  return all.reduce<SaveEntry | undefined>(
    (best, e) => (!best || e.meta.savedAt > best.meta.savedAt ? e : best),
    undefined,
  );
}

export function deleteSave(slot: SaveSlot): Promise<void> {
  validSlot(slot);
  return enqueue(() => del(slotKey(slot), db()));
}

// ── Автосохранение ──────────────────────────────────────────────────

/**
 * Автосохранение в `slot:auto`: смена локации, перед боем, после квеста, уход в фон.
 * Не бросает. Во время блокировки откладывается до setSaveBlocked(null).
 */
export async function autosave(): Promise<boolean> {
  if (!hasGame()) return false;
  if (blockedReason) {
    pendingAutosave = true;
    return false;
  }
  try {
    await saveGame('auto');
    return true;
  } catch (e) {
    console.warn('[save] автосохранение не удалось', e);
    return false;
  }
}

// ── Экспорт / импорт ────────────────────────────────────────────────

const GZIP_MAGIC = [0x1f, 0x8b];

/** Файл сохранения: JSON записи, сжатый gzip, если браузер умеет CompressionStream. */
export async function exportSave(slot: SaveSlot): Promise<Blob> {
  validSlot(slot);
  const rec: unknown = await get(slotKey(slot), db());
  if (rec === undefined) throw new SaveError('Слот пуст');
  const json = new Blob([JSON.stringify(rec)], { type: 'application/json' });
  if (typeof CompressionStream === 'undefined') return json;
  const gz = json.stream().pipeThrough(new CompressionStream('gzip'));
  const bytes = await new Response(gz).arrayBuffer();
  return new Blob([bytes], { type: 'application/gzip' });
}

/** Имя файла экспорта, например `dusty-belt-slot1-2026-12-21.sav`. */
export function exportFileName(slot: SaveSlot, now = new Date()): string {
  const d = now.toISOString().slice(0, 10);
  return `dusty-belt-slot${slot}-${d}.sav`;
}

async function blobText(file: Blob): Promise<string> {
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  const gzipped = head[0] === GZIP_MAGIC[0] && head[1] === GZIP_MAGIC[1];
  if (!gzipped) return file.text();
  if (typeof DecompressionStream === 'undefined') {
    throw new SaveError('Браузер не умеет распаковывать сжатые сохранения');
  }
  try {
    const plain = file.stream().pipeThrough(new DecompressionStream('gzip'));
    return await new Response(plain).text();
  } catch {
    throw new SaveError('Файл сохранения повреждён: не удалось распаковать');
  }
}

/** Разобрать файл сохранения (запись или голое состояние) в проверенное состояние. */
export async function parseSaveFile(file: Blob): Promise<GameState> {
  const text = await blobText(file);
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new SaveError('Это не файл сохранения: не JSON');
  }
  const raw =
    typeof data === 'object' && data !== null && 'state' in data
      ? (data as { state: unknown }).state
      : data;
  return restoreState(raw);
}

/** Импортировать файл в слот (перезаписывает). Возвращает мета записанного. */
export async function importSave(file: Blob, slot: SaveSlot): Promise<SaveMeta> {
  validSlot(slot);
  const state = await parseSaveFile(file);
  const record: SaveRecord = { meta: makeMeta(state), state };
  return enqueue(async () => {
    await set(slotKey(slot), record, db());
    return record.meta;
  });
}
