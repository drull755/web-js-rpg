/**
 * Сюжетный союзный отряд на карте (§5.10 `allyUnit`). Союзники — те же MapEnemy с фракцией `player_ally`:
 * в бою ходят сами (ИИ по профилю из EnemyDef), бьют врагов игрока, приказов не принимают, инвентаря
 * у игрока не видно, опыта и трупов с лутом не дают. Вне боя стоят рядом с местом появления (бродят).
 * В бой вступают все живые союзники ближе ALLY_JOIN_RADIUS клеток к игроку.
 *
 * API для глав: `LocalMapScene.spawnAllies(defIds, near?)` (сцена) или `spawnAllies(...)` отсюда.
 * Союзники не сохраняются в учёте убитых локации: глава ставит их заново при входе по своим флагам.
 */
import { createEnemy } from '../../rules/combat/enemies';
import { hashSeed, Rng } from '../../core/rng';
import { idx, inBounds, isWalkable, type MapData, type Point } from '../../worldgen/types';
import type { MapEnemies, MapEnemy } from './Enemies';

/** Союзники ближе этого (Чебышёв) к игроку вступают в бой. */
export const ALLY_JOIN_RADIUS = 12;

let seq = 0;

/** Свободные проходимые клетки кольцами вокруг `near`. */
function freeCells(map: MapData, near: Point, n: number, blocked: (x: number, y: number) => boolean): Point[] {
  const out: Point[] = [];
  const seen = new Set<number>();
  for (let r = 1; r <= 6 && out.length < n; r++)
    for (let dy = -r; dy <= r && out.length < n; dy++)
      for (let dx = -r; dx <= r && out.length < n; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = near.x + dx;
        const y = near.y + dy;
        if (!inBounds(map, x, y) || !isWalkable(map, x, y) || blocked(x, y)) continue;
        const i = idx(map, x, y);
        if (seen.has(i)) continue;
        seen.add(i);
        out.push({ x, y });
      }
  return out;
}

/**
 * Поставить союзный отряд рядом с клеткой `near`: по одному участнику на id из `defIds` (id врагов
 * из content/enemies, у которых `allyUnit: true`; без флага фракция всё равно станет `player_ally`).
 * `blocked` — занятые клетки (игрок, NPC, контейнеры). Возвращает созданных.
 */
export function spawnAllies(
  enemies: MapEnemies,
  map: MapData,
  defIds: readonly string[],
  near: Point,
  blocked: (x: number, y: number) => boolean = () => false,
): MapEnemy[] {
  const cells = freeCells(map, near, defIds.length, (x, y) => blocked(x, y) || enemies.occupied(x, y));
  const out: MapEnemy[] = [];
  const rng = new Rng(hashSeed(map.seed, 'allies'));
  defIds.forEach((id, i) => {
    const at = cells[i];
    if (!at) return;
    try {
      seq += 1;
      const c = createEnemy(id, at, rng, `ally${seq}`);
      c.faction = 'player_ally';
      c.aware = true;
      out.push(enemies.addCombatant(c, `ally:${id}`));
    } catch (e) {
      console.warn('Не удалось создать союзника', id, e);
    }
  });
  return out;
}
