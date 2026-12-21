/** Синхронный выбор генератора по типу локации и протокол воркера. Без DOM — годится для воркера. */
import type { GenerateParams, MapData } from './types';
import { generateWasteland } from './wasteland';

export function generateLocation(params: GenerateParams): MapData {
  switch (params.kind) {
    case 'wasteland':
      return generateWasteland(params);
    // Пока генераторы M5 не готовы — временно пустошь (сессия генераторов заменит эти ветки).
    case 'ruins':
    case 'bunker':
    case 'cave':
    case 'camp':
      return { ...generateWasteland({ ...params, kind: 'wasteland' }), kind: params.kind };
    default: {
      const never: never = params.kind;
      throw new Error(`Unknown location kind: ${String(never)}`);
    }
  }
}

/** Запрос к воркеру. */
export interface WorkerRequest {
  id: number;
  params: GenerateParams;
}

/** Ответ воркера. */
export type WorkerResponse = { id: number; ok: true; map: MapData } | { id: number; ok: false; error: string };
