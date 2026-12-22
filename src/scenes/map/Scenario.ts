/**
 * Сценарий локации на карте (src/world/scenarios.ts): волны по флагу с союзным отрядом и пересборка
 * сцены, когда сценарий меняет вид локации (осада снята → мирный хаб). Флаги ставят диалоги; волна
 * выходит, когда окно диалога закрыто.
 */
import Phaser from 'phaser';
import { hashSeed, Rng } from '../../core/rng';
import { gameEvents, getGame, setFlag } from '../../model/game';
import { combatEvents } from '../../ui/combatEvents';
import { scenarioFor, scenarioLayout, type ScenarioWave } from '../../world/scenarios';
import { distanceField } from '../../worldgen/common';
import { idx, type MapData, type Point } from '../../worldgen/types';
import type { MapEnemies, MapEnemy } from './Enemies';

export interface ScenarioHost {
  locationId: string;
  map: MapData;
  enemies: MapEnemies;
  playerCell(): Point;
  blocked(x: number, y: number): boolean;
  spawnAllies(ids: readonly string[], near: Point): MapEnemy[];
  engaged(): boolean;
  overlayOpen(): boolean;
  /** Начать бой с этими врагами сразу. */
  ambush(list: MapEnemy[]): void;
  refreshFov(): void;
  /** Пересобрать сцену на том же месте. */
  rebuild(): void;
}

const REBUILD_DELAY = 900;

export class MapScenario {
  private pending?: string;
  private current?: { flag: string; units: MapEnemy[] };
  private allies: MapEnemy[] = [];
  private layout: string;
  private rebuildAt = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly host: ScenarioHost,
  ) {
    const waves = scenarioFor(host.locationId)?.waves ?? {};
    // Волна не дожила до конца прошлого визита: её вызывают заново из диалога.
    for (const f of Object.keys(waves)) if (getGame().flags[f]) setFlag(f, false);
    this.layout = scenarioLayout(host.locationId, getGame().flags);
    const offs = [
      gameEvents.on('flagChanged', ({ name, value }) => {
        if (value && waves[name]) this.pending = name;
      }),
      combatEvents.on('combatEnd', ({ outcome }) => this.onCombatEnd(outcome)),
    ];
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.update, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      offs.forEach((off) => off());
      scene.events.off(Phaser.Scenes.Events.UPDATE, this.update, this);
    });
  }

  private update(time: number): void {
    if (this.host.engaged() || this.host.overlayOpen()) return;
    if (this.pending) {
      const flag = this.pending;
      this.pending = undefined;
      const wave = scenarioFor(this.host.locationId)?.waves?.[flag]?.(getGame().flags);
      if (wave) this.launch(flag, wave);
      return;
    }
    if (scenarioLayout(this.host.locationId, getGame().flags) === this.layout) return;
    if (!this.rebuildAt) this.rebuildAt = time + REBUILD_DELAY;
    else if (time >= this.rebuildAt) {
      this.layout = scenarioLayout(this.host.locationId, getGame().flags);
      this.host.rebuild();
    }
  }

  private launch(flag: string, wave: ScenarioWave): void {
    const { enemies } = this.host;
    // Прежний отряд и недобитая волна уходят: каждая волна начинается со свежими бойцами.
    this.dismiss([...this.allies, ...(this.current?.units ?? [])].filter((e) => e.c.alive));
    const cells = this.waveCells(wave);
    const units: MapEnemy[] = [];
    wave.enemies.forEach((enemyDefId, i) => {
      const pos = cells[i];
      const e = pos && enemies.add({ enemyDefId, pos, groupId: `scenario:${wave.id}` }, `${wave.id}-${i}`);
      if (e) units.push(e);
    });
    this.allies = wave.allies?.length ? this.host.spawnAllies(wave.allies, wave.alliesNear ?? this.host.playerCell()) : [];
    for (const e of [...units, ...this.allies]) {
      const k = wave.hpMul?.[e.c.enemyDefId ?? ''];
      if (!k) continue;
      if (k > 1) e.c.maxHp = Math.round(e.c.maxHp * k);
      e.c.hp = Math.max(1, k > 1 ? e.c.maxHp : Math.round(e.c.maxHp * k));
    }
    if (units.length === 0) {
      setFlag(flag, false);
      return;
    }
    this.current = { flag, units };
    this.host.refreshFov();
    this.host.ambush(units);
  }

  private dismiss(list: MapEnemy[]): void {
    for (const e of list) {
      e.sprite.destroy();
      const i = this.host.enemies.list.indexOf(e);
      if (i >= 0) this.host.enemies.list.splice(i, 1);
    }
  }

  /** Клетки волны: у точки `near` или в 6–8 шагах от игрока. */
  private waveCells(wave: ScenarioWave): Point[] {
    const { map } = this.host;
    const me = this.host.playerCell();
    const dist = distanceField(map, me);
    const ok = (p: Point): boolean =>
      p.x >= 0 && p.y >= 0 && p.x < map.width && p.y < map.height && dist[idx(map, p.x, p.y)]! > 1 && !this.host.blocked(p.x, p.y);
    let center = wave.near;
    if (!center) {
      const pool: Point[] = [];
      for (const [lo, hi] of [[6, 8], [3, 12], [2, 40]] as const) {
        for (let y = 0; y < map.height && pool.length < 400; y++)
          for (let x = 0; x < map.width; x++) {
            const d = dist[idx(map, x, y)]!;
            if (d >= lo && d <= hi && ok({ x, y })) pool.push({ x, y });
          }
        if (pool.length) break;
      }
      if (!pool.length) return [];
      center = new Rng(hashSeed(map.seed, 'wave', wave.id)).pick(pool);
    }
    const out: Point[] = [];
    for (let r = 0; r <= 8 && out.length < wave.enemies.length; r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const p = { x: center.x + dx, y: center.y + dy };
          if (Math.max(Math.abs(dx), Math.abs(dy)) === r && out.length < wave.enemies.length && ok(p)) out.push(p);
        }
    return out;
  }

  private onCombatEnd(outcome: string): void {
    const cur = this.current;
    if (!cur) return;
    if (outcome === 'victory' && cur.units.every((e) => !e.c.alive)) {
      this.current = undefined;
      setFlag(cur.flag, false);
      scenarioFor(this.host.locationId)?.onWin?.(cur.flag, getGame().flags, setFlag);
    } else if (outcome !== 'defeat') setFlag(cur.flag, false);
  }
}
