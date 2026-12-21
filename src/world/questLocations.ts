/**
 * Квестовые локации на глобальной карте: ручные квесты ссылаются на статические id
 * (`side_pharmacy`, `old_garage`…), которых генератор мира не знает. При старте квеста
 * недостающие локации создаются в свободной достижимой клетке с подходящей опасностью
 * (детерминированно от сида мира и id) и открываются на карте.
 * Чистый TS, без Phaser.
 */
import { hashSeed } from '../core/rng';
import type { LocationDef, WorldMap } from '../model/gameState';
import type { LocationKind } from '../worldgen/types';
import { KIND_SIZE, START_POS, reachableFrom } from './generate';
import { cellIndex } from './grid';
import { revealLocation } from './story';

export interface QuestLocationSpec {
  name: string;
  kind?: LocationKind;
  danger?: number;
}

const chebyshev = (ax: number, ay: number, bx: number, by: number): number => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

/** Выбрать клетку: достижимая, без локации, не ближе 2 к другим; опасность — ближе к заданной. */
function pickCell(world: WorldMap, worldSeed: number, id: string, danger: number): { x: number; y: number } | null {
  const reach = reachableFrom(world, START_POS.x, START_POS.y);
  const taken = Object.values(world.locations).map((l) => ({ x: l.wx, y: l.wy }));
  let best: { x: number; y: number; score: number } | null = null;
  for (let y = 0; y < world.height; y++) {
    for (let x = 0; x < world.width; x++) {
      const i = cellIndex(world, x, y);
      const cell = world.cells[i]!;
      if (!reach[i] || cell.locationId) continue;
      const minGap = taken.reduce((m, p) => Math.min(m, chebyshev(p.x, p.y, x, y)), Infinity);
      if (minGap < 2) continue;
      // разница опасности важнее всего; при равенстве — псевдослучайный, но стабильный разброс
      const score = Math.abs(cell.danger - danger) * 1000 + (hashSeed(worldSeed, 'qloc', id, i) % 997);
      if (!best || score < best.score) best = { x, y, score };
    }
  }
  return best;
}

/**
 * Создать недостающие квестовые локации и открыть все локации квеста.
 * Возвращает id созданных локаций.
 */
export function ensureQuestLocations(
  world: WorldMap,
  worldSeed: number,
  locations: Record<string, QuestLocationSpec>,
): string[] {
  const created: string[] = [];
  for (const [id, spec] of Object.entries(locations)) {
    if (!world.locations[id]) {
      const kind = spec.kind ?? 'wasteland';
      const danger = spec.danger ?? 2;
      const cell = pickCell(world, worldSeed, id, danger);
      if (!cell) continue;
      const size = KIND_SIZE[kind];
      const def: LocationDef = {
        id,
        name: spec.name,
        wx: cell.x,
        wy: cell.y,
        kind,
        width: size.w,
        height: size.h,
        danger,
        seed: hashSeed(worldSeed, 'location', id),
        discovered: false,
        visited: false,
        story: true,
      };
      world.locations[id] = def;
      world.cells[cellIndex(world, cell.x, cell.y)]!.locationId = id;
      created.push(id);
    }
    revealLocation(world, id);
  }
  return created;
}
