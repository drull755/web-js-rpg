import { afterEach, describe, expect, it } from 'vitest';
import { newCharacter } from '../src/model/character';
import { clearGame, createGameState, getGame, setFlag, setGame, setWorldGenerator } from '../src/model/game';
import type { LocationDef } from '../src/model/gameState';
import { startingKit } from '../src/model/session';
import { findNpcDef } from '../src/npcs/content';
import { ensurePlacements, rosterFor } from '../src/npcs/placement';
import { START_ID, cellIndex, createEncounterLocation, findWorldPath, generateWorld, isPassable, removeEncounter, travelStep } from '../src/world';
import { CH1_RECT } from '../src/world/generate';
import { inRect, zoneOfStoryLocation } from '../src/world/zones';
import {
  addLocationPoi,
  locationSpawnsEnemies,
  pendingObjects,
  placeLocationPois,
  poiContainers,
  poiDoneFlag,
  poiSkill,
  removeLocationPoi,
} from '../src/world/pois';
import {
  HUB_ID,
  HUB_MAP,
  STORY_LOCATIONS,
  installStoryReveals,
  isHiddenStory,
  revealFlag,
  syncStoryReveals,
  uninstallStoryReveals,
} from '../src/world/story';
import { generateLocation } from '../src/worldgen';
import { Prop, idx, isWalkable, type MapData } from '../src/worldgen/types';

const SEEDS = [1, 2, 3, 7, 42, 777, 2077, 12345, 31337, 99999, 0x7ffffff, 555, 9001, 4242, 8, 13];
const cheb = (a: LocationDef, b: LocationDef): number => Math.max(Math.abs(a.wx - b.wx), Math.abs(a.wy - b.wy));

function startGame(seed = 42) {
  setWorldGenerator(generateWorld);
  const character = newCharacter('Тест');
  setGame(createGameState({ character, inventory: startingKit(character) }, seed));
  return getGame();
}

const mapOf = (d: LocationDef): MapData =>
  generateLocation({ kind: d.kind, seed: d.seed, width: d.width, height: d.height, danger: d.danger });

afterEach(() => {
  uninstallStoryReveals();
  clearGame();
  setWorldGenerator(null);
});

describe('мир M6: хаб и сюжетные локации', () => {
  for (const seed of SEEDS) {
    it(`сид ${seed}`, () => {
      const w = generateWorld(seed);
      const locs = Object.values(w.locations).filter((l) => !zoneOfStoryLocation(l.id) && inRect(CH1_RECT, l.wx, l.wy));
      expect(locs.length).toBeLessThanOrEqual(23);
      expect(locs.length).toBeGreaterThanOrEqual(17);
      expect(new Set(locs.map((l) => l.name)).size).toBe(locs.length);
      const start = w.locations[START_ID]!;
      const hub = w.locations[HUB_ID]!;
      expect(hub).toBeDefined();
      expect(hub.kind).toBe('camp');
      expect(hub.handmadeMap).toBe(HUB_MAP);
      expect([hub.width, hub.height]).toEqual([64, 48]);
      expect(hub.discovered).toBe(true);
      expect(hub.story).toBe(true);
      expect(w.cells[cellIndex(w, hub.wx, hub.wy)]!.revealed).toBe(true);
      const d = cheb(hub, start);
      expect(d).toBeGreaterThanOrEqual(2);
      expect(d).toBeLessThanOrEqual(4);
      for (const spec of STORY_LOCATIONS) {
        const l = w.locations[spec.id]!;
        expect(l, spec.id).toBeDefined();
        expect(l.kind).toBe(spec.kind);
        expect(l.name).toBe(spec.name);
        expect(l.story).toBe(true);
        expect(l.discovered).toBe(false);
      }
      for (const l of locs) {
        expect(w.cells[cellIndex(w, l.wx, l.wy)]!.locationId).toBe(l.id);
        expect(isPassable(w, l.wx, l.wy)).toBe(true);
        expect(findWorldPath(w, { x: start.wx, y: start.wy }, { x: l.wx, y: l.wy }), l.id).not.toBeNull();
        for (const o of locs) if (o !== l) expect(o.wx === l.wx && o.wy === l.wy).toBe(false);
      }
    });
  }

  it('детерминирован', () => {
    expect(generateWorld(2077)).toEqual(generateWorld(2077));
  });

  it('скрытую локацию не заметить, проходя мимо; флаг reveal_<id> её открывает', () => {
    const g = startGame(42);
    installStoryReveals();
    const tower = g.world.locations['radio_tower']!;
    expect(isHiddenStory(g.flags, tower)).toBe(true);
    // Шаг вплотную к вышке: обычная локация открылась бы, сюжетная — нет.
    const near = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => ({ x: tower.wx + dx, y: tower.wy + dy })))
      .find((c) => (c.x !== tower.wx || c.y !== tower.wy) && isPassable(g.world, c.x, c.y))!;
    g.world.px = near.x;
    g.world.py = near.y;
    const res = travelStep(g, near, { encounters: false });
    expect(res.discovered.map((d) => d.id)).not.toContain('radio_tower');
    expect(tower.discovered).toBe(false);
    setFlag(revealFlag('radio_tower'), true);
    expect(tower.discovered).toBe(true);
    expect(g.world.cells[cellIndex(g.world, tower.wx, tower.wy)]!.revealed).toBe(true);
  });

  it('syncStoryReveals открывает по уже выставленным флагам (загрузка)', () => {
    const g = startGame(7);
    g.flags[revealFlag('signal_bunker')] = true;
    expect(syncStoryReveals(g)).toEqual(['signal_bunker']);
    expect(g.world.locations['signal_bunker']!.discovered).toBe(true);
    expect(syncStoryReveals(g)).toEqual([]);
  });
});

describe('квестовые POI', () => {
  it('addLocationPoi / removeLocationPoi', () => {
    const g = startGame(42);
    expect(addLocationPoi('radio_tower', { id: 'tower_panel', type: 'object' })).toBe(true);
    expect(addLocationPoi('nowhere', { id: 'x', type: 'object' })).toBe(false);
    expect(g.world.locations['radio_tower']!.pois).toEqual([{ id: 'tower_panel', type: 'object' }]);
    // Повтор с тем же id до размещения — замена.
    expect(addLocationPoi('radio_tower', { id: 'tower_panel', type: 'container', itemId: 'battery' })).toBe(true);
    expect(g.world.locations['radio_tower']!.pois).toHaveLength(1);
    expect(removeLocationPoi('radio_tower', 'tower_panel')).toBe(true);
    expect(g.world.locations['radio_tower']!.pois).toHaveLength(0);
  });

  it('размещение: координаты пишутся в POI, клетки свободные и разные, повтор не двигает', () => {
    const g = startGame(42);
    const def = g.world.locations['order_archive']!;
    addLocationPoi(def.id, { id: 'arch_npc', type: 'npc', npcId: 'kid_sanya' });
    addLocationPoi(def.id, { id: 'arch_box', type: 'container', itemId: 'battery' });
    addLocationPoi(def.id, { id: 'old_pump_machine', type: 'object' });
    const map = mapOf(def);
    const placed = placeLocationPois(def, map);
    expect(placed).toHaveLength(3);
    const cells = new Set<number>();
    for (const p of def.pois!) {
      expect(p.x).toBeDefined();
      expect(isWalkable(map, p.x!, p.y!)).toBe(true);
      expect(p.x === map.entrance.x && p.y === map.entrance.y).toBe(false);
      cells.add(idx(map, p.x!, p.y!));
    }
    expect(cells.size).toBe(3);
    const before = structuredClone(def.pois);
    expect(placeLocationPois(def, mapOf(def))).toHaveLength(0);
    expect(def.pois).toEqual(before);

    // Детерминизм: тот же мир — те же клетки.
    const g2 = createGameState(g.player, 42);
    const d2 = g2.world.locations['order_archive']!;
    d2.pois = [
      { id: 'arch_npc', type: 'npc', npcId: 'kid_sanya' },
      { id: 'arch_box', type: 'container', itemId: 'battery' },
      { id: 'old_pump_machine', type: 'object' },
    ];
    placeLocationPois(d2, mapOf(d2));
    expect(d2.pois).toEqual(before);

    // Тайник — ящик с предметом; NPC встаёт в клетку POI.
    const boxes = poiContainers(def, map);
    expect(boxes).toHaveLength(1);
    const box = boxes[0]!;
    expect(box.id).toBe('poi:arch_box');
    expect(box.items?.map((s) => [s.defId, s.count])).toEqual([['battery', 1]]);
    expect(map.props[idx(map, box.x, box.y)]).toBe(Prop.Crate);
    expect(rosterFor(g, def.id)).toContain('kid_sanya');
    const npcPoi = def.pois!.find((p) => p.id === 'arch_npc')!;
    const at = ensurePlacements(g, def.id, map, [], (x, y) => x === box.x && y === box.y).find((p) => p.npcId === 'kid_sanya')!;
    expect({ x: at.x, y: at.y }).toEqual({ x: npcPoi.x, y: npcPoi.y });

    // Объект: навык и порог — из цели квеста (q_water_pump: repair 60); успех гасит объект.
    expect(poiSkill('old_pump_machine')).toMatchObject({ skill: 'repair', min: 60 });
    expect(poiSkill('nothing_here')).toBeUndefined();
    expect(pendingObjects(def, map).map((p) => p.id)).toEqual(['old_pump_machine']);
    setFlag(poiDoneFlag(def.id, 'old_pump_machine'), true);
    expect(pendingObjects(def, map)).toHaveLength(0);
  });

  it('торговец на дороге: NPC road_trader у входа встречи, без врагов', () => {
    const g = startGame(42);
    const def = createEncounterLocation(g, { type: 'trader', danger: 4 });
    expect(findNpcDef('road_trader')?.trader).toBeDefined();
    expect(locationSpawnsEnemies(def)).toBe(false);
    expect(locationSpawnsEnemies(createEncounterLocation(g, { type: 'ambush', danger: 4 }))).toBe(true);
    expect(locationSpawnsEnemies(g.world.locations[HUB_ID], false)).toBe(false);
    const map = mapOf(def);
    // Во встрече NPC-POI не уводится вглубь карты.
    expect(placeLocationPois(def, map)).toHaveLength(0);
    expect(rosterFor(g, def.id)).toEqual(['road_trader']);
    const placed = ensurePlacements(g, def.id, map);
    expect(placed.map((p) => p.npcId)).toEqual(['road_trader']);
    const p = placed[0]!;
    expect(Math.max(Math.abs(p.x - map.entrance.x), Math.abs(p.y - map.entrance.y))).toBeLessThanOrEqual(12);
  });

  it('торговец на дороге стоит в каждой встрече, и в старых сохранениях тоже', () => {
    const g = startGame(42);
    // Старое сохранение: стоянка давно удалена, а запись о торговце осталась.
    g.npcs.push({ npcId: 'road_trader', locationId: 'encounter:2', x: 6, y: 10 });
    for (let i = 0; i < 30; i++) {
      const def = createEncounterLocation(g, { type: 'trader', danger: 4 });
      const map = mapOf(def);
      const p = ensurePlacements(g, def.id, map).find((n) => n.npcId === 'road_trader');
      expect(p, def.id).toBeDefined();
      expect(isWalkable(map, p!.x, p!.y)).toBe(true);
      // Через раз уходим «не по правилам» (загрузка, смерть): встреча не убрана.
      if (i % 2) removeEncounter(g, def.id);
    }
    expect(g.npcs.filter((n) => n.npcId === 'road_trader').length).toBeLessThanOrEqual(1);
  });
});
