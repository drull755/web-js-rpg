import { afterEach, describe, expect, it } from 'vitest';
import { newCharacter } from '../src/model/character';
import { clearGame, createGameState, getGame, setGame, setWorldGenerator } from '../src/model/game';
import { emptyInventory } from '../src/model/inventory';
import { manualQuestDefs, questLocationRequests, startQuest } from '../src/quests';
import { resetRuntimeDefs } from '../src/quests/registry';
import { generateWorld } from '../src/world/generate';
import { ensureQuestLocations } from '../src/world/questLocations';

afterEach(() => clearGame());

describe('квестовые локации на глобальной карте', () => {
  it('у каждого ручного квеста все локации появляются в мире и открываются при старте', () => {
    for (const seed of [1, 7, 42, 1234, 99999]) {
      clearGame();
      resetRuntimeDefs();
      setWorldGenerator(generateWorld);
      setGame(createGameState({ character: newCharacter('Тест'), inventory: emptyInventory() }, seed));
      for (const def of manualQuestDefs()) startQuest(def.id);
      const w = getGame().world;
      for (const r of questLocationRequests()) {
        const l = w.locations[r.locationId];
        expect(l, `${r.questId}: нет локации ${r.locationId} (сид ${seed})`).toBeDefined();
        // скрытую (hidden) показывает потом флаг reveal_<id>
        const hidden = manualQuestDefs().find((d) => d.id === r.questId)?.locations?.[r.locationId]?.hidden;
        if (!hidden) expect(l!.discovered, `${r.questId}: ${r.locationId}`).toBe(true);
        expect(w.cells[l!.wy * w.width + l!.wx]!.locationId).toBe(r.locationId);
      }
      // на одной клетке — одна локация
      const cells = Object.values(w.locations).map((l) => `${l.wx},${l.wy}`);
      expect(new Set(cells).size).toBe(cells.length);
    }
  });

  it('детерминированно и идемпотентно', () => {
    const spec = { side_x: { name: 'X', kind: 'ruins' as const, danger: 3 } };
    const a = generateWorld(5);
    const b = generateWorld(5);
    expect(ensureQuestLocations(a, 5, spec)).toEqual(['side_x']);
    ensureQuestLocations(b, 5, spec);
    expect(a.locations['side_x']).toEqual(b.locations['side_x']);
    expect(ensureQuestLocations(a, 5, spec)).toEqual([]);
  });
});
