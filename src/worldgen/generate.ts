/** Синхронный выбор генератора по типу локации и протокол воркера. Без DOM — годится для воркера. */
import type { GenerateParams, MapData } from './types';
import { generateWasteland } from './wasteland';

export function generateLocation(params: GenerateParams): MapData {
  switch (params.kind) {
    case 'wasteland':
      return generateWasteland(params);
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
