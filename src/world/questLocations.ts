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
import { chapterGrid, chapterMask, embedLegacyWorld, KIND_SIZE, START_POS, reachableFrom, upgradeWorld } from './generate';
import { storyLocationSpec, ZONES } from './zones';
import { hasZones } from './zoneState';
import { cellIndex } from './grid';
import { revealLocation } from './story';

export interface QuestLocationSpec {
  name: string;
  kind?: LocationKind;
  danger?: number;
  hidden?: boolean;
}

const chebyshev = (ax: number, ay: number, bx: number, by: number): number => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

/** Выбрать клетку: достижимая, без локации, не ближе 2 к другим; опасность — ближе к заданной. */
function pickCell(world: WorldMap, worldSeed: number, id: string, danger: number): { x: number; y: number } | null {
  // мир с зонами глав: только зоны до первой, где встречается такая опасность (акт 1 — zone_ch1)
  const chapter = ZONES.find((z) => z.rect && z.danger.max >= danger)?.chapter ?? 1;
  const allowed = hasZones(world) ? chapterMask(chapterGrid(world.width, world.height), chapter) : undefined;
  const reach = reachableFrom(world, START_POS.x, START_POS.y, allowed);
  const taken = Object.values(world.locations).map((l) => ({ x: l.wx, y: l.wy }));
  let best: { x: number; y: number; score: number } | null = null;
  for (let y = 0; y < world.height; y++) {
    for (let x = 0; x < world.width; x++) {
      const i = cellIndex(world, x, y);
      const cell = world.cells[i]!;
      if (!reach[i] || cell.locationId) continue;
      const minGap = taken.reduce((m, p) => Math.min(m, chebyshev(p.x, p.y, x, y)), Infinity);
      if (minGap < 2) continue;
      // разница опасности важнее всего; при равенстве — ближе к старту (в мире 96×64 полоса опасности
      // широкая, без этого квест акта 1 уезжает на край зоны) с псевдослучайным стабильным разбросом
      const near = hasZones(world) ? Math.round(Math.hypot(x - START_POS.x, y - START_POS.y) * 25) : 0;
      const score = Math.abs(cell.danger - danger) * 10000 + near + (hashSeed(worldSeed, 'qloc', id, i) % 997);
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
  // Локацию главы ставит генератор зон, а не квест: в старом сохранении сюжетный квест (autoStart)
  // начинается раньше, чем мир успели дописать, и увёл бы её за пределы зоны.
  if (world.width > 1 && Object.keys(locations).some((id) => !world.locations[id] && storyLocationSpec(id)))
    if (!embedLegacyWorld(world, worldSeed)) created.push(...upgradeWorld(world, worldSeed));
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
    if (!spec.hidden) revealLocation(world, id);
  }
  return created;
}
