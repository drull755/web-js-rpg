import { afterEach, describe, expect, it } from 'vitest';
import { newCharacter } from '../src/model/character';
import { clearGame, createGameState, getGame, setGame } from '../src/model/game';
import { emptyInventory } from '../src/model/inventory';
import { generateWorld, reachableFrom, START_POS, upgradeWorld } from '../src/world/generate';
import { installWorldGenerator } from '../src/world/newGame';
import { HUB_ID, STORY_LOCATION_IDS } from '../src/world/story';

afterEach(() => clearGame());

/** Мир «как до M6»: без хаба и сюжетных локаций. */
function preM6World(seed: number) {
  const w = generateWorld(seed);
  for (const id of [HUB_ID, ...STORY_LOCATION_IDS]) {
    const l = w.locations[id]!;
    delete w.cells[l.wy * w.width + l.wx]!.locationId;
    delete w.locations[id];
  }
  return w;
}

describe('совместимость старых сохранений', () => {
  it('мир до M6 получает хаб и сюжетные локации, достижимые от старта', () => {
    for (const seed of [1, 7, 42, 1234, 99999]) {
      const w = preM6World(seed);
      const before = Object.keys(w.locations).length;
      const added = upgradeWorld(w, seed);
      expect(added.sort()).toEqual([HUB_ID, ...STORY_LOCATION_IDS].sort());
      expect(Object.keys(w.locations).length).toBe(before + added.length);
      expect(w.locations[HUB_ID]!.discovered).toBe(true);
      expect(w.locations[HUB_ID]!.handmadeMap).toBeDefined();
      const reach = reachableFrom(w, START_POS.x, START_POS.y);
      for (const id of added) {
        const l = w.locations[id]!;
        expect(reach[l.wy * w.width + l.wx], `${id} недостижима (сид ${seed})`).toBe(1);
      }
      const cells = Object.values(w.locations).map((l) => `${l.wx},${l.wy}`);
      expect(new Set(cells).size).toBe(cells.length);
      expect(upgradeWorld(w, seed)).toEqual([]);
    }
  });

  it('загрузка начатой игры без туториала выключает обучение; новая игра — нет', () => {
    installWorldGenerator();
    const old = createGameState({ character: newCharacter('Старый'), inventory: emptyInventory() }, 5);
    old.world = preM6World(5);
    old.player.character.xp = 700;
    setGame(old);
    expect(getGame().world.locations[HUB_ID]).toBeDefined();
    expect(getGame().flags['tut:skip']).toBe(true);
    expect(getGame().flags['tut:hints']).toBe(false);

    const fresh = createGameState({ character: newCharacter('Новый'), inventory: emptyInventory() }, 6);
    setGame(fresh);
    expect(getGame().flags['tut:skip']).toBeUndefined();
  });
});
