/**
 * Точка входа генерации локальных карт (spec 4.3).
 * `generateLocation` — синхронно (тесты, запасной путь);
 * `generateLocationAsync` — в Web Worker, чтобы не блокировать UI.
 */
import { generateLocation, type WorkerRequest, type WorkerResponse } from './generate';
import type { GenerateParams, MapData } from './types';

export { generateLocation } from './generate';
export type { WorkerRequest, WorkerResponse } from './generate';
export { generateWasteland } from './wasteland';
export { generateRuins } from './ruins';
export { generateBunker } from './bunker';
export { generateCave } from './cave';
export { generateCamp, campSpots, type CampSpot, type CampSpotRole } from './camp';
export { placePois, type PoiRequest, type PoiPlacement } from './common';
export { debugAscii, ASCII_LEGEND } from './debug';
export { checkConnectivity } from './grid';

let worker: Worker | null = null;
let workerBroken = false;
let nextId = 1;
const pending = new Map<number, { resolve: (m: MapData) => void; params: GenerateParams }>();

function getWorker(): Worker | null {
  if (workerBroken || typeof Worker === 'undefined') return null;
  if (worker) return worker;
  try {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (ev: MessageEvent<WorkerResponse>) => {
      const res = ev.data;
      const job = pending.get(res.id);
      if (!job) return;
      pending.delete(res.id);
      // Ошибка внутри генератора — повторяем синхронно, чтобы получить ту же ошибку или карту.
      job.resolve(res.ok ? res.map : generateLocation(job.params));
    };
    w.onerror = () => {
      // Воркер не загрузился или упал — дальше работаем синхронно, ожидающие запросы доделываем здесь.
      workerBroken = true;
      w.terminate();
      worker = null;
      for (const [id, job] of pending) {
        pending.delete(id);
        job.resolve(generateLocation(job.params));
      }
    };
    worker = w;
    return w;
  } catch {
    workerBroken = true;
    return null;
  }
}

/**
 * Генерирует карту в Web Worker; массивы возвращаются через transferable.
 * Если Worker недоступен (Node, тесты, старый браузер) — синхронно в текущем потоке.
 * Результат совпадает с `generateLocation(params)` байт-в-байт.
 */
export function generateLocationAsync(params: GenerateParams): Promise<MapData> {
  const w = getWorker();
  if (!w) {
    try {
      return Promise.resolve(generateLocation(params));
    } catch (e) {
      return Promise.reject(e instanceof Error ? e : new Error(String(e)));
    }
  }
  return new Promise<MapData>((resolve) => {
    const id = nextId++;
    pending.set(id, { resolve, params });
    const req: WorkerRequest = { id, params };
    w.postMessage(req);
  });
}
