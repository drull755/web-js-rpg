/** Синхронный выбор генератора по типу локации и протокол воркера. Без DOM — годится для воркера. */
import type { GenerateParams, MapData } from './types';
import { generateBunker } from './bunker';
import { generateCamp } from './camp';
import { generateCave } from './cave';
import { generateRuins } from './ruins';
import { generateWasteland } from './wasteland';

export function generateLocation(params: GenerateParams): MapData {
  switch (params.kind) {
    case 'wasteland':
      return generateWasteland(params);
    case 'ruins':
      return generateRuins(params);
    case 'bunker':
      return generateBunker(params);
    case 'cave':
      return generateCave(params);
    case 'camp':
      return generateCamp(params);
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
