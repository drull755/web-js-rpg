/**
 * Сюжетные локации, добавленные в zones.json позже, появляются в уже начатых мирах — для любой главы;
 * игрок с пройденным актом 1 получает главу 2. Заодно: жители и объекты глав 2–3 помещаются на картах.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { newCharacter } from '../src/model/character';
import { clearGame, createGameState, getFlag, getGame, setGame, setWorldGenerator } from '../src/model/game';
import type { GameState } from '../src/model/gameState';
import { emptyInventory } from '../src/model/inventory';
import { ensurePlacements, rosterFor } from '../src/npcs/placement';
import { getQuestState, questStatus } from '../src/quests';
import { currentView, endDialogue, startDialogue } from '../src/story';
import { setStoryBridge } from '../src/story/bridge';
import { cellIndex, findWorldPath, START_ID } from '../src/world';
import { upgradeWorld } from '../src/world/generate';
import { installWorldGenerator } from '../src/world/newGame';
import { placeLocationPois } from '../src/world/pois';
import { revealFlag, uninstallStoryReveals } from '../src/world/story';
import { lockedCellMask, uninstallZones } from '../src/world/zoneState';
import { inRect, ZONES, zoneOpenFlag, zoneRect } from '../src/world/zones';
import { generateLocation } from '../src/worldgen';

const SEEDS = [1, 42, 2077];

type FlagValue = GameState['flags'][string];

/** Мир, сохранённый до того, как в zones.json добавили локации `ids`. */
function without(g: GameState, ids: readonly string[]): GameState {
  for (const id of ids) {
    const l = g.world.locations[id]!;
    delete g.world.cells[cellIndex(g.world, l.wx, l.wy)]!.locationId;
    delete g.world.locations[id];
  }
  return g;
}

function save(seed: number, flags: Record<string, FlagValue>): GameState {
  const g = createGameState({ character: newCharacter('Старый'), inventory: emptyInventory() }, seed);
  Object.assign(g.flags, flags);
  return g;
}

/** Флаги игрока, дошедшего до главы: все прошлые `chN_done`, зоны открыты. */
function flagsAt(chapter: number): Record<string, FlagValue> {
  const f: Record<string, FlagValue> = { act1_done: true };
  for (let n = 1; n < chapter; n++) f[`ch${n}_done`] = true;
  for (const z of ZONES) if (z.chapter <= chapter) f[zoneOpenFlag(z.id)] = true;
  return f;
}

beforeEach(() => installWorldGenerator());
afterEach(() => {
  if (currentView()) endDialogue();
  setStoryBridge(null);
  clearGame();
  setWorldGenerator(null);
  uninstallStoryReveals();
  uninstallZones();
});

describe('локации, добавленные в зону позже', () => {
  for (const z of ZONES.filter((x) => x.storyLocations.length > 0)) {
    it.each(SEEDS)(`${z.id}, сид %s: дописаны, в своей зоне, достижимы, открыты по правилам`, (seed) => {
      const ids = z.storyLocations.map((l) => l.id);
      const entry = z.storyLocations.filter((l) => l.revealedOnUnlock).map((l) => l.id);
      const byFlag = z.storyLocations.filter((l) => !l.revealedOnUnlock).map((l) => l.id);
      const flags = flagsAt(z.chapter);
      if (byFlag[0]) flags[revealFlag(byFlag[0])] = true;
      const g = without(save(seed, flags), ids);
      const others = structuredClone(g.world.locations);
      setGame(g); // загрузка сохранения
      const w = getGame().world;
      const blocked = lockedCellMask(w, g.flags);
      const start = w.locations[START_ID]!;
      for (const id of ids) {
        const l = w.locations[id]!;
        expect(l, id).toBeDefined();
        expect(inRect(zoneRect(z), l.wx, l.wy), id).toBe(true);
        expect(w.cells[cellIndex(w, l.wx, l.wy)]!.locationId).toBe(id);
        expect(findWorldPath(w, { x: start.wx, y: start.wy }, { x: l.wx, y: l.wy }, blocked), id).not.toBeNull();
        // остальные открывают флаг reveal_<id> или уже идущий квест главы
        if (entry.includes(id) || id === byFlag[0]) expect(l.discovered, id).toBe(true);
      }
      // прежние локации на месте, повторная загрузка ничего не двигает
      for (const [id, l] of Object.entries(others)) expect([w.locations[id]!.wx, w.locations[id]!.wy], id).toEqual([l.wx, l.wy]);
      expect(upgradeWorld(w, seed)).toEqual([]);
    });
  }

  it('дописывается и одна недостающая локация', () => {
    const g = without(save(42, flagsAt(2)), ['ch2_listeners_camp']);
    setGame(g);
    expect(getGame().world.locations['ch2_listeners_camp']?.discovered).toBe(true);
  });
});

describe('сохранение с пройденным актом 1', () => {
  it('получает главу 2: зона открыта, квест идёт, Марта и Вик продолжают историю', () => {
    const ch2 = ZONES.find((z) => z.chapter === 2)!;
    const g = without(save(42, { act1_done: true, act1_choice: 'expose', 'tut:skip': true }), ch2.storyLocations.map((l) => l.id));
    g.quests.push({ id: 'main_03_truth', status: 'completed', stage: 'confront', outcome: 'expose', progress: {}, startedAt: 0 } as unknown as GameState['quests'][number]);
    setGame(g);
    setStoryBridge({ skill: () => 0, attr: () => 5 });
    expect(getFlag('ch1_done')).toBe(true);
    expect(getFlag(zoneOpenFlag('zone_ch2'))).toBe(true);
    expect(getGame().world.locations['ch2_ash_road']?.discovered).toBe(true);
    expect(questStatus('ch2_main_broadcast')).toBe('active');
    expect(getQuestState('ch2_main_broadcast')?.stage).toBe('vik');
    const marta = startDialogue('elder_marta');
    expect(marta.lines.join(' ')).not.toContain('в разработке');
    expect(marta.choices.some((c) => c.text.includes('Вик меня искал?'))).toBe(true);
    endDialogue();
    startDialogue('radio_vik');
    endDialogue();
    expect(getFlag('ch2_vik_told')).toBe(true);
  });
});

describe('карты глав 2–3', () => {
  const specs = ZONES.filter((z) => z.chapter === 2 || z.chapter === 3).flatMap((z) => z.storyLocations);
  it.each(SEEDS)('сид %s: все жители и объекты встают на карту', (seed) => {
    const g = save(seed, { act1_done: true, ch2_done: true, ch2_lark_met: true });
    setGame(g);
    for (const spec of specs) {
      const def = g.world.locations[spec.id]!;
      def.pois ??= structuredClone(spec.pois ?? []);
      const map = generateLocation({ kind: def.kind, seed: def.seed, width: def.width, height: def.height, danger: def.danger, ...(def.preset ? { preset: def.preset } : {}) });
      placeLocationPois(def, map);
      for (const p of spec.pois ?? []) expect(def.pois.find((x) => x.id === p.id)?.x, `${spec.id}/${p.id}`).toBeDefined();
      const here = ensurePlacements(g, def.id, map, [], (x, y) => def.pois!.some((p) => p.x === x && p.y === y)).map((p) => p.npcId);
      expect(here.sort(), spec.id).toEqual([...rosterFor(g, def.id)].sort());
    }
  });

  it('Кос гостит в Крюке и возвращается домой, даже если в Крюк больше не зайти', () => {
    const g = save(42, { act1_done: true, ch2_done: true });
    setGame(g);
    const home = 'rust_market';
    g.npcs.push({ npcId: 'broker_kos', locationId: 'ch3_hook_market', x: 5, y: 5 });
    g.flags['ch3_done'] = true;
    const def = g.world.locations[home]!;
    ensurePlacements(g, home, generateLocation({ kind: def.kind, seed: def.seed, width: def.width, height: def.height, danger: def.danger }));
    expect(g.npcs.some((p) => p.npcId === 'broker_kos')).toBe(false);
  });
});
