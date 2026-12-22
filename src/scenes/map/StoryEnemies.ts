/**
 * Сюжетные флаги → враги на текущей карте (M7): пульт охраны бункера отключает Стража или ранит его
 * огнём перенацеленных турелей, тревога вызывает волну охраны. Логика — в world/storySpawns
 * (storySpawns, storyEnemyEffects), здесь — только применение к MapEnemies.
 *
 * Сцена вызывает syncStoryEnemies при входе (после восстановления убитых) и при смене флага из
 * STORY_ENEMY_FLAGS. Новые враги (волна) встают в список сразу после спавна локации — на те же
 * индексы, что дадут storySpawns при следующем входе, поэтому учёт убитых (`groupId:index`) сходится.
 */
import type { LocationDef } from '../../model/gameState';
import { applyPhase, suppressSummons } from '../../rules/combat/abilities';
import { knownQuestDefs, storyEnemyEffects, storySpawns } from '../../world/storySpawns';
import type { EnemySpawn } from '../../worldgen/spawn';
import type { MapData } from '../../worldgen/types';
import type { MapEnemies, MapEnemy } from './Enemies';

/** Боссы, которым фаза и прибавка ОЗ по флагам уже даны (повторный вызов их не накапливает). */
const boosted = new WeakSet<MapEnemy>();

export interface StoryEnemiesHost {
  def: LocationDef;
  map: MapData;
  enemies: MapEnemies;
  /** Обычный спавн локации (без storySpawns). */
  ordinary: readonly EnemySpawn[];
  /** Сколько врагов в списке — из спавна локации (учёт убитых). */
  spawnCount: number;
  blocked: (x: number, y: number) => boolean;
}

/** Применить сюжетные флаги. Возвращает новое число врагов спавна (spawnCount). */
export function syncStoryEnemies(h: StoryEnemiesHost): number {
  const all = [...h.ordinary, ...storySpawns(h.def, h.map, h.ordinary, knownQuestDefs(), h.blocked)];
  let count = h.spawnCount;
  const list = h.enemies.list;
  for (let i = count; i < all.length; i++) {
    const e = h.enemies.add(all[i]!, `e${i}`);
    if (!e) break;
    // add кладёт в конец; ставим сразу за спавном локации (после — враги из NPC и прочие добавки).
    list.splice(list.indexOf(e), 1);
    list.splice(i, 0, e);
    count = i + 1;
  }
  const fx = storyEnemyEffects(h.def, all.slice(0, count));
  for (const i of fx.remove) {
    const e = list[i];
    if (!e?.c.alive) continue;
    e.c.alive = false;
    e.c.hp = 0;
    e.sprite.setAngle(e.sprite.flipX ? -90 : 90).setAlpha(0.85);
  }
  for (const i of fx.leave ?? []) {
    const e = list[i];
    if (!e?.c.alive) continue;
    e.c.alive = false;
    e.c.hp = 0;
    e.sprite.setAlpha(0);
  }
  const boss = fx.boss && list[fx.boss.index];
  if (fx.boss && boss?.c.alive) {
    if (fx.boss.noSummon) suppressSummons(boss.c);
    if (!boosted.has(boss) && (fx.boss.hpPct || fx.boss.phase !== undefined)) {
      boosted.add(boss);
      if (fx.boss.hpPct) {
        boss.c.maxHp = Math.round(boss.c.maxHp * (1 + fx.boss.hpPct / 100));
        boss.c.hp = boss.c.maxHp;
      }
      if (fx.boss.phase !== undefined) {
        applyPhase(undefined, undefined, undefined, boss.c, fx.boss.phase, []);
        h.enemies.restyle(boss);
      }
    }
  }
  for (const { index, hp } of fx.hpCap) {
    const e = list[index];
    if (e?.c.alive) e.c.hp = Math.min(e.c.hp, hp);
  }
  return count;
}
