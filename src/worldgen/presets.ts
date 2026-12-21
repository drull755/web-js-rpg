/**
 * Пресеты генераторов для локаций глав (docs/story/chapters.md §7.5). Пресет — не новый генератор,
 * а размер карты и несколько порогов существующего:
 *   - `wet` (wasteland) — влажная пустошь гл. 4: больше луж, промоин (Chasm — вода) и грязи;
 *   - `mountain` (wasteland, ruins) — горный гл. 9–10: осыпи и скалы на возвышенностях;
 *   - `pipe` (cave) — «труба» гл. 8: вытянутая пещера-водовод;
 *   - `big` (bunker) — большой бункер гл. 10;
 *   - `small` (bunker) — малый (Колыбель, Зал хора).
 * Чистый TS, работает и в воркере.
 */
import type { LocationKind } from './types';

export type LocationPreset = 'wet' | 'mountain' | 'pipe' | 'big' | 'small';

export interface PresetSpec {
  /** Для каких генераторов пресет имеет смысл (для прочих — только размер). */
  kinds: readonly LocationKind[];
  /** Размер карты; нет — размер по типу (KIND_SIZE). */
  size?: { w: number; h: number };
}

export const PRESETS: Record<LocationPreset, PresetSpec> = {
  wet: { kinds: ['wasteland'] },
  mountain: { kinds: ['wasteland', 'ruins'] },
  pipe: { kinds: ['cave'], size: { w: 96, h: 26 } },
  big: { kinds: ['bunker'], size: { w: 72, h: 72 } },
  small: { kinds: ['bunker'], size: { w: 30, h: 30 } },
};

/** Пороги пустоши по пресету (см. src/worldgen/wasteland.ts). */
export interface WastelandTuning {
  /** Высота, ниже которой во влажной низине появляется лужа. */
  puddleElev: number;
  /** Множитель ширины разломов-провалов (вода во влажном пресете). */
  riftMul: number;
  /** Порог второго шума разломов: ниже — разломы встречаются чаще. */
  riftGate: number;
  /** Высота, выше которой — осыпи. */
  rubbleElev: number;
  /** Порог шума деталей для осыпей. */
  rubbleDetail: number;
  /** Высота, выше которой кластер объектов — камни. */
  rockElev: number;
  /** Порог влажности для грязи. */
  dirtMoist: number;
}

export const WASTELAND_DEFAULT: WastelandTuning = {
  puddleElev: -0.42,
  riftMul: 1,
  riftGate: 0.15,
  rubbleElev: 0.45,
  rubbleDetail: 0.3,
  rockElev: 0.25,
  dirtMoist: 0.2,
};

/** Порог шума, выше которого земля руин — щебень (горный пресет: почти везде осыпи). */
export function ruinsRubbleCut(preset: LocationPreset | undefined): number {
  return preset === 'mountain' ? -0.25 : 0.35;
}

export function wastelandTuning(preset: LocationPreset | undefined): WastelandTuning {
  switch (preset) {
    case 'wet':
      return { ...WASTELAND_DEFAULT, puddleElev: -0.12, riftMul: 2.4, riftGate: -0.25, dirtMoist: -0.1 };
    case 'mountain':
      return { ...WASTELAND_DEFAULT, rubbleElev: 0.12, rubbleDetail: -0.1, rockElev: -0.05, puddleElev: -0.9 };
    default:
      return WASTELAND_DEFAULT;
  }
}
