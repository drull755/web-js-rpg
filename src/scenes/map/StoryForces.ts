/**
 * Сюжетные отряды на карте (zones.json → `forces`, `allies`, `forceMods`; логика — src/world/storyForces.ts).
 * Отряд выходит, когда его условие становится истинным, и уходит, если перестало; разбит целиком —
 * ставится `clearedFlag` (он же может вывести следующую волну). Убитые — в LocationDiff.killed по своим id,
 * отдельно от спавна локации. Союзники ставятся заново при каждом входе.
 */
import { setFlag } from '../../model/game';
import type { LocationDef } from '../../model/gameState';
import type { ContainerState } from '../../model/types';
import { activeAllies, activeForces, allyCells, forceCells, forceGroupId, forceKillId, forceMods } from '../../world/storyForces';
import { storyLocationSpec, type StoryForce } from '../../world/zones';
import type { MapData, Point } from '../../worldgen/types';
import type { MapEnemies, MapEnemy } from './Enemies';

export interface StoryForcesHost {
  def: LocationDef;
  map: MapData;
  enemies: MapEnemies;
  /** Уже убитые в прошлые визиты (LocationDiff.killed). */
  killed: ReadonlySet<string>;
  corpses: () => readonly ContainerState[];
  blocked: (x: number, y: number) => boolean;
  spawnAllies: (ids: readonly string[], near: Point) => MapEnemy[];
  inCombat: () => boolean;
}

export class MapForces {
  private readonly units = new Map<string, MapEnemy[]>();
  private readonly allied = new Set<number>();
  private syncing = false;

  constructor(private readonly host: StoryForcesHost) {
    this.sync();
  }

  /** Привести отряды к флагам. Во время боя ничего не меняем — вызовется после него. */
  sync(): void {
    if (this.syncing || this.host.inCombat()) return;
    this.syncing = true;
    try {
      const { def, enemies } = this.host;
      const active = activeForces(def.id);
      for (const [id, list] of [...this.units]) {
        if (active.some((f) => f.id === id) || list.every((e) => !e.c.alive)) continue;
        for (const e of list) {
          if (!e.c.alive) continue;
          e.sprite.destroy();
          enemies.list.splice(enemies.list.indexOf(e), 1);
        }
        this.units.delete(id);
      }
      for (const f of active) if (!this.units.has(f.id)) this.place(f);
      this.placeAllies();
      const mods = forceMods(def.id);
      for (const e of enemies.list) {
        if (e.c.faction !== 'hostile') continue;
        if (mods) e.c.mods = mods;
        else delete e.c.mods;
      }
    } finally {
      this.syncing = false;
    }
    this.checkCleared();
  }

  private place(f: StoryForce): void {
    const { def, map, enemies, killed } = this.host;
    const cells = forceCells(map, f, f.enemies.length, def.pois ?? [], (x, y) => this.host.blocked(x, y) || enemies.occupied(x, y));
    if (f.clearAround && cells[0]) {
      const c = cells[0];
      for (const e of enemies.list) {
        if (!e.c.alive || e.c.faction !== 'hostile' || e.groupId.startsWith('force:')) continue;
        if (Math.max(Math.abs(e.c.pos.x - c.x), Math.abs(e.c.pos.y - c.y)) > f.clearAround) continue;
        // Как `calm`: ушли без боя и без тела.
        e.c.alive = false;
        e.c.hp = 0;
        e.sprite.setAlpha(0);
      }
    }
    const list: MapEnemy[] = [];
    f.enemies.forEach((enemyDefId, i) => {
      const pos = cells[i];
      if (!pos) return;
      const id = `force-${f.id}-${i}`;
      const e = enemies.add({ enemyDefId, pos, groupId: forceGroupId(f.id) }, id);
      if (!e) return;
      list.push(e);
      if (!killed.has(forceKillId(f.id, i))) return;
      e.c.alive = false;
      e.c.hp = 0;
      const corpse = this.host.corpses().find((c) => c.id === `corpse:${e.c.id}`);
      if (corpse) e.c.pos = { x: corpse.x, y: corpse.y };
      e.sprite.setAngle(90).setAlpha(0.85);
      enemies.snap(e);
    });
    this.units.set(f.id, list);
  }

  private placeAllies(): void {
    const all = storyLocationSpec(this.host.def.id)?.allies ?? [];
    for (const a of activeAllies(this.host.def.id)) {
      const n = all.indexOf(a);
      if (this.allied.has(n)) continue;
      const foe = a.near ? this.units.get(a.near)?.find((e) => e.c.alive) : undefined;
      if (a.near && !foe) continue;
      this.allied.add(n);
      const at = foe ? allyCells(this.host.map, foe.c.pos, 1, (x, y) => this.host.blocked(x, y) || this.host.enemies.occupied(x, y))[0] : undefined;
      for (const u of this.host.spawnAllies(a.units, at ?? this.host.map.entrance)) {
        if (a.hp === undefined) continue;
        u.c.hp = Math.max(1, Math.round(u.c.maxHp * a.hp));
        u.c.character.hp = u.c.hp;
      }
    }
  }

  /** После боя (и при входе): разбитые целиком отряды выставляют свой флаг. */
  checkCleared(): void {
    for (const f of storyLocationSpec(this.host.def.id)?.forces ?? []) {
      const list = this.units.get(f.id);
      if (f.clearedFlag && list?.length && list.every((e) => !e.c.alive)) setFlag(f.clearedFlag, true);
    }
  }

  /** Убитые для LocationDiff. */
  killedIds(): string[] {
    const out: string[] = [];
    for (const [id, list] of this.units) list.forEach((e, i) => !e.c.alive && out.push(forceKillId(id, i)));
    return out;
  }
}
