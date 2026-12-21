import { afterEach, describe, expect, it } from 'vitest';
import { clearGame, createGameState, getGame, setGame, setWorldGenerator } from '../src/model/game';
import { newCharacter } from '../src/model/character';
import { startingKit } from '../src/model/session';
import type { LocationDiff } from '../src/model/gameState';
import type { ContainerState } from '../src/model/types';
import {
  applyContainerDiff,
  exploredMask,
  killedSet,
  spawnKillId,
  writeLocationDiff,
} from '../src/scenes/map/LocationPersistence';
import {
  ENCOUNTER_SIZE,
  START_ID,
  WORLD_H,
  WORLD_W,
  cellIndex,
  createEncounterLocation,
  decodeBits,
  encodeBits,
  encounterChance,
  findWorldPath,
  generateWorld,
  isPassable,
  pathMinutes,
  removeEncounter,
  travelStep,
} from '../src/world';
import { CH1_RECT, reachableFrom } from '../src/world/generate';
import { inRect, zoneAtCell, zoneOfStoryLocation } from '../src/world/zones';

const SEEDS = [1, 2, 3, 42, 777, 12345, 99999, 2077, 31337, 0x7ffffff];

describe('generateWorld', () => {
  it('детерминирован по сиду', () => {
    expect(generateWorld(42)).toEqual(generateWorld(42));
    expect(JSON.stringify(generateWorld(1))).not.toEqual(JSON.stringify(generateWorld(2)));
  });

  it('сериализуется в JSON без потерь', () => {
    const w = generateWorld(7);
    expect(JSON.parse(JSON.stringify(w))).toEqual(w);
  });

  for (const seed of SEEDS) {
    it(`сид ${seed}: размер, локации, старт, достижимость`, () => {
      const w = generateWorld(seed);
      expect(w.width).toBe(WORLD_W);
      expect(w.height).toBe(WORLD_H);
      expect(w.cells).toHaveLength(WORLD_W * WORLD_H);

      // стартовая зона (как прежний мир): старт, хаб, 4 сюжетные акта 1 и 11–17 процедурных
      const locs = Object.values(w.locations).filter((l) => !zoneOfStoryLocation(l.id) && inRect(CH1_RECT, l.wx, l.wy));
      expect(locs.length).toBeGreaterThanOrEqual(17);
      expect(locs.length).toBeLessThanOrEqual(23);
      const all = Object.values(w.locations);
      expect(new Set(all.map((l) => l.name)).size).toBe(all.length);
      const kinds = new Set(locs.map((l) => l.kind));
      for (const k of ['wasteland', 'ruins', 'bunker', 'cave', 'camp']) expect(kinds).toContain(k);
      expect(new Set(locs.map((l) => l.name)).size).toBe(locs.length);

      const start = w.locations[START_ID]!;
      expect(start.kind).toBe('wasteland');
      expect(w.cells[cellIndex(w, start.wx, start.wy)]!.biome).toBe('wasteland');
      expect(start.danger).toBe(1);
      expect(start.discovered).toBe(true);
      expect(w.px).toBe(start.wx);
      expect(w.py).toBe(start.wy);
      const discovered = locs.filter((l) => l.discovered && l.id !== START_ID);
      expect(discovered.length).toBeGreaterThanOrEqual(2);
      expect(discovered.length).toBeLessThanOrEqual(3);

      const reach = reachableFrom(w, start.wx, start.wy);
      for (const l of locs) {
        expect(w.cells[cellIndex(w, l.wx, l.wy)]!.locationId).toBe(l.id);
        expect(isPassable(w, l.wx, l.wy)).toBe(true);
        expect(reach[cellIndex(w, l.wx, l.wy)]).toBe(1);
        expect(findWorldPath(w, { x: start.wx, y: start.wy }, { x: l.wx, y: l.wy })).not.toBeNull();
      }
      for (const c of w.cells) {
        expect(c.danger).toBeGreaterThanOrEqual(0);
        expect(c.danger).toBeLessThanOrEqual(10);
      }
      // Горы есть, но не съедают карту.
      const mountains = w.cells.filter((c) => c.biome === 'mountains').length;
      expect(mountains).toBeLessThan(w.cells.length * 0.4);
    });
  }

  it('опасность растёт от стартового угла', () => {
    let near = 0;
    let far = 0;
    let nn = 0;
    let nf = 0;
    for (const seed of SEEDS) {
      const w = generateWorld(seed);
      w.cells.forEach((c, i) => {
        const x = i % w.width;
        const y = (i - x) / w.width;
        if (x < 6 && y > w.height - 6) (near += c.danger), nn++;
        if (zoneAtCell(x, y)?.chapter === 10) (far += c.danger), nf++;
      });
    }
    expect(far / nf).toBeGreaterThan(near / nn + 4);
  });
});

describe('путь и путешествие', () => {
  afterEach(() => {
    clearGame();
    setWorldGenerator(null);
  });

  function game(seed = 42) {
    setWorldGenerator(generateWorld);
    const character = newCharacter('Тест');
    const g = createGameState({ character, inventory: startingKit(character) }, seed);
    setGame(g);
    return getGame();
  }

  it('путь обходит горы и тратит время по биомам', () => {
    const g = game();
    const w = g.world;
    const target = Object.values(w.locations).find((l) => l.id !== START_ID)!;
    const path = findWorldPath(w, { x: w.px, y: w.py }, { x: target.wx, y: target.wy })!;
    expect(path.at(-1)).toEqual({ x: target.wx, y: target.wy });
    for (const c of path) expect(isPassable(w, c.x, c.y)).toBe(true);
    const before = g.time.day * 1440 + g.time.minute;
    const total = pathMinutes(w, { x: w.px, y: w.py }, path);
    for (const c of path) travelStep(g, c, { encounters: false });
    expect(g.time.day * 1440 + g.time.minute - before).toBe(total);
    expect(w.px).toBe(target.wx);
    expect(target.discovered).toBe(true);
    expect(w.cells[cellIndex(w, target.wx, target.wy)]!.revealed).toBe(true);
  });

  it('в горы пути нет', () => {
    const g = game();
    const w = g.world;
    const i = w.cells.findIndex((c) => c.biome === 'mountains');
    if (i < 0) return;
    expect(findWorldPath(w, { x: w.px, y: w.py }, { x: i % w.width, y: Math.floor(i / w.width) })).toBeNull();
  });

  it('шанс встречи растёт с опасностью', () => {
    expect(encounterChance(10)).toBeGreaterThan(encounterChance(1));
    expect(encounterChance(0)).toBeGreaterThan(0);
  });

  it('встречи случаются и детерминированы', () => {
    const run = () => {
      const g = game(5);
      const types: string[] = [];
      const w = g.world;
      // Ходим туда-обратно по соседним клеткам без локаций.
      const a = { x: w.px, y: w.py };
      const b = [{ x: a.x + 1, y: a.y }, { x: a.x, y: a.y - 1 }, { x: a.x + 1, y: a.y - 1 }].find(
        (c) => isPassable(w, c.x, c.y) && !w.cells[cellIndex(w, c.x, c.y)]!.locationId,
      )!;
      for (let i = 0; i < 200; i++) {
        const r = travelStep(g, i % 2 ? a : b);
        if (r.encounter) types.push(r.encounter.type);
      }
      clearGame();
      return types;
    };
    const t1 = run();
    expect(t1.length).toBeGreaterThan(0);
    expect(run()).toEqual(t1);
  });

  it('временная локация встречи создаётся и удаляется', () => {
    const g = game();
    const def = createEncounterLocation(g, { type: 'ambush', danger: 4 });
    expect(def.id).toBe('encounter:1');
    expect(def.width).toBe(ENCOUNTER_SIZE);
    expect(def.danger).toBe(4);
    expect(g.world.locations[def.id]).toBe(def);
    expect(createEncounterLocation(g, { type: 'trader', danger: 4 }).id).toBe('encounter:2');
    g.locations[def.id] = { containers: {}, killed: [] };
    removeEncounter(g, def.id);
    expect(g.world.locations[def.id]).toBeUndefined();
    expect(g.locations[def.id]).toBeUndefined();
    removeEncounter(g, START_ID);
    expect(g.world.locations[START_ID]).toBeDefined();
  });
});

describe('LocationPersistence', () => {
  it('битовая маска ↔ base64', () => {
    const mask = new Uint8Array(64 * 64);
    for (let i = 0; i < mask.length; i++) mask[i] = (i * 7) % 5 === 0 ? 1 : 0;
    const s = encodeBits(mask);
    expect(s.length).toBeLessThan(800);
    expect(decodeBits(s, mask.length)).toEqual(mask);
    expect(decodeBits(undefined, 10)).toEqual(new Uint8Array(10));
    expect(decodeBits('###', 10)).toEqual(new Uint8Array(10));
  });

  it('diff: контейнеры, трупы, убитые, туман, позиция', () => {
    const base: ContainerState[] = [
      { id: 'c:1:1', x: 1, y: 1, name: 'Ящик', lootTable: 'crate' },
      { id: 'c:2:2', x: 2, y: 2, name: 'Бочка', lootTable: 'barrel' },
    ];
    const live: ContainerState[] = [
      { ...base[0]!, items: [], money: 0 },
      base[1]!,
      { id: 'corpse:raider-e0', x: 5, y: 5, name: 'Труп: Рейдер', lootTable: 'corpse_raider', items: [{ uid: 'u1', defId: 'knife', count: 1 }] },
    ];
    const explored = new Uint8Array(100);
    explored[3] = explored[50] = 1;
    const diff: LocationDiff = { containers: {}, killed: ['npc_old'] };
    writeLocationDiff(diff, { containers: live, killed: [spawnKillId('raiders#0', 0)], explored, playerPos: { x: 4, y: 6 } });

    expect(Object.keys(diff.containers).sort()).toEqual(['c:1:1', 'corpse:raider-e0']);
    expect(diff.killed.sort()).toEqual(['npc_old', 'raiders#0:0']);
    expect(diff.playerPos).toEqual({ x: 4, y: 6 });
    // diff — копия, а не ссылка на живое состояние.
    live[0]!.items!.push({ uid: 'x', defId: 'water', count: 1 });
    expect(diff.containers['c:1:1']!.items).toEqual([]);

    const restored = applyContainerDiff(base, JSON.parse(JSON.stringify(diff)) as LocationDiff);
    expect(restored.map((c) => c.id)).toEqual(['c:1:1', 'c:2:2', 'corpse:raider-e0']);
    expect(restored[0]!.items).toEqual([]);
    expect(restored[1]!.items).toBeUndefined();
    expect(killedSet(diff).has('raiders#0:0')).toBe(true);
    expect(exploredMask(diff, 100)).toEqual(explored);
    expect(applyContainerDiff(base, undefined)).toEqual(base);
  });
});
