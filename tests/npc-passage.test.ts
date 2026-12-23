/** Жители не перегораживают узкие проходы: сюжетные локации на разных сидах и починка старых сохранений. */
import { afterEach, describe, expect, it } from 'vitest';
import { newCharacter } from '../src/model/character';
import { clearGame, createGameState, setGame, setWorldGenerator } from '../src/model/game';
import { startingKit } from '../src/model/session';
import { blocksPassage, ensurePlacements, rosterFor } from '../src/npcs/placement';
import { findPath } from '../src/rules/pathfinding';
import { generateWorld } from '../src/world';
import { placeLocationPois } from '../src/world/pois';
import { generateLocation } from '../src/worldgen';
import type { MapData } from '../src/worldgen/types';

function start(seed: number) {
  setWorldGenerator(generateWorld);
  const character = newCharacter('Тест');
  const g = createGameState({ character, inventory: startingKit(character) }, seed);
  setGame(g);
  return g;
}

afterEach(() => {
  clearGame();
  setWorldGenerator(null);
});

describe('жители не перегораживают проход', () => {
  it('старое сохранение: Павел стоял в коридоре Машинного зала — отходит, путь к сейфу открыт', () => {
    const g = start(247984827);
    const def = g.world.locations['ch3_dam_hall']!;
    Object.assign(def, { seed: 389335325, width: 40, height: 40, danger: 6, kind: 'bunker' });
    g.npcs.push({ npcId: 'ch3_engineer_pavel', locationId: def.id, x: 32, y: 5 });
    g.locations[def.id] = { containers: {}, killed: [], explored: '', playerPos: { x: 33, y: 5 } } as never;
    const map = generateLocation(def);
    expect(blocksPassage(map, { x: 32, y: 5 })).toBe(true);
    const safe = { x: 10, y: 7 };
    const walk = (npc: { x: number; y: number }) =>
      findPath(map, { x: 33, y: 5 }, safe, { maxNodes: 100000, passable: (x, y) => x !== npc.x || y !== npc.y });
    const p = ensurePlacements(g, def.id, map).find((n) => n.npcId === 'ch3_engineer_pavel')!;
    expect(p).not.toMatchObject({ x: 32, y: 5 });
    expect(p).not.toMatchObject({ x: 33, y: 5 });
    expect(blocksPassage(map, p)).toBe(false);
    expect(walk({ x: 32, y: 5 })).toBeNull();
    expect(walk(p)).toBeTruthy();
  });

  it.each([1, 7, 42, 1234])('сюжетные локации, сид %i', (seed) => {
    const g = start(seed);
    const bad: string[] = [];
    for (const def of Object.values(g.world.locations)) {
      if (def.handmadeMap || !rosterFor(g, def.id).length) continue;
      const map: MapData = generateLocation(def);
      placeLocationPois(def, map);
      for (const p of ensurePlacements(g, def.id, map)) if (blocksPassage(map, p)) bad.push(`${def.id}: ${p.npcId}`);
    }
    expect(bad).toEqual([]);
  });
});
