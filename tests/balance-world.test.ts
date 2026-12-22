/**
 * Баланс M7: кривая опасности мира, случайные встречи, сюжетные враги бункера (пульт охраны, тревога).
 * Бои — в enemies-sim и act1-playthrough; здесь — правила и числа без симуляции боя.
 */
import { describe, expect, it } from 'vitest';
import { cellIndex, findWorldPath, generateWorld, pathMinutes } from '../src/world';
import { clearGame, createGameState, setGame } from '../src/model/game';
import { newCharacter } from '../src/model/character';
import { addItem, emptyInventory, equip } from '../src/model/inventory';
import { START_POS } from '../src/world/generate';
import { encounterChance, encounterType, travelStep } from '../src/world/travel';
import { Rng } from '../src/core/rng';
import { knownQuestDefs, ALARM_GROUP, BOSS_GROUP, STORY_ALARMS, STORY_BOSSES, STORY_ENEMY_FLAGS, storyEnemyEffects, storySpawns } from '../src/world/storySpawns';
import { generateLocation } from '../src/worldgen';
import { locationSpawns } from '../src/worldgen/spawn';

const SEEDS = [42, 7, 2077, 31337, 555];

describe('дорога между хабами', () => {
  const ROUTES = [
    ['hub_well', 'ch2_listeners_camp'], ['hub_well', 'ch3_hook_market'], ['ch3_hook_market', 'ch4_woken_village'],
    ['ch4_woken_village', 'ch5_drifter_camp'], ['ch5_drifter_camp', 'ch6_scriptorium'], ['ch6_scriptorium', 'ch7_sapper_camp'],
    ['ch7_sapper_camp', 'ch9_council_camp'],
  ] as const;
  for (const seed of SEEDS)
    it(`сид ${seed}: соседняя глава — часы пути и одна-две встречи`, () => {
      const w = generateWorld(seed);
      let hours = 0;
      let meets = 0;
      for (const [a, b] of ROUTES) {
        const from = { x: w.locations[a]!.wx, y: w.locations[a]!.wy };
        const path = findWorldPath(w, from, { x: w.locations[b]!.wx, y: w.locations[b]!.wy })!;
        const h = pathMinutes(w, from, path) / 60;
        const n = path.reduce((s, c) => {
          const cell = w.cells[cellIndex(w, c.x, c.y)]!;
          return s + (cell.locationId ? 0 : encounterChance(cell.danger));
        }, 0);
        expect(h, `${a} → ${b}`).toBeLessThanOrEqual(12);
        expect(n, `${a} → ${b}`).toBeLessThanOrEqual(3);
        hours += h / ROUTES.length;
        meets += n / ROUTES.length;
      }
      expect(hours).toBeGreaterThan(3);
      expect(hours).toBeLessThan(7);
      expect(meets).toBeGreaterThan(0.6);
      expect(meets).toBeLessThan(2);
    });

  it('сроки квестов больше дороги в оба конца через всю карту', () => {
    const w = generateWorld(42);
    const well = w.locations['hub_well']!;
    let longest = 0;
    for (const l of Object.values(w.locations)) {
      const path = findWorldPath(w, { x: well.wx, y: well.wy }, { x: l.wx, y: l.wy });
      if (path) longest = Math.max(longest, pathMinutes(w, { x: well.wx, y: well.wy }, path));
    }
    const limits = knownQuestDefs().flatMap((q) => (q.timeLimitDays === undefined ? [] : [q.timeLimitDays]));
    // Самый короткий срок доставок с доски — 3 дня (src/quests/procedural.ts).
    expect((2 * longest) / 1440).toBeLessThan(Math.min(3, ...limits));
  });

  it('радиоактивные земли облучают, костюм РХБЗ — нет', () => {
    const g = createGameState({ character: newCharacter('Т'), inventory: emptyInventory() }, 1);
    g.world = generateWorld(42);
    setGame(g);
    const i = g.world.cells.findIndex((c, k) => c.biome === 'radiation' && k % g.world.width > 0);
    const at = { x: i % g.world.width, y: Math.floor(i / g.world.width) };
    travelStep(g, at, { encounters: false });
    const one = g.player.character.radiation ?? 0;
    expect(one).toBeGreaterThan(1.5);
    const inv = g.player.inventory;
    equip(inv, addItem(inv, 'ch7_hazmat_suit').uid, 'body');
    travelStep(g, at, { encounters: false });
    expect(g.player.character.radiation ?? 0).toBeLessThanOrEqual(one);
    clearGame();
  });
});

describe('кривая опасности мира', () => {
  for (const seed of SEEDS)
    it(`сид ${seed}: у старта тихо, вдали опасно`, () => {
      const w = generateWorld(seed);
      let near = 0;
      let far = 0;
      for (let y = 0; y < w.height; y++)
        for (let x = 0; x < w.width; x++) {
          const c = w.cells[cellIndex(w, x, y)]!;
          const d = Math.hypot(x - START_POS.x, y - START_POS.y);
          // Первые полчаса игры — клетки в 5 шагах от лагеря: опасность не выше 3.
          if (d <= 5) expect(c.danger, `клетка ${x},${y}`).toBeLessThanOrEqual(3);
          if (d <= 5) near++;
          if (c.danger >= 7) far++;
        }
      expect(near).toBeGreaterThan(10);
      expect(far, 'есть зоны с опасностью 7+').toBeGreaterThan(10);
    });

  it('встречи: у старта редки, вдали чаще и злее', () => {
    expect(encounterChance(1)).toBeLessThanOrEqual(0.045);
    expect(encounterChance(8)).toBeGreaterThanOrEqual(encounterChance(1) * 2);
    // Доля засад растёт с опасностью.
    const ambush = (d: number): number => {
      const rng = new Rng(d);
      let n = 0;
      for (let i = 0; i < 4000; i++) if (encounterType(rng, d) === 'ambush') n++;
      return n / 4000;
    };
    expect(ambush(1)).toBeLessThan(ambush(8));
  });

  it('групп врагов на локации: ближние — 0–2, дальние — больше', () => {
    const avg = (danger: number): number => {
      let n = 0;
      for (let seed = 1; seed <= 12; seed++) {
        const map = generateLocation({ kind: 'wasteland', seed, width: 64, height: 64, danger });
        n += new Set(locationSpawns(map, danger, seed).map((s) => s.groupId)).size;
      }
      return n / 12;
    };
    const near = avg(2);
    const far = avg(7);
    expect(near).toBeLessThanOrEqual(2);
    expect(far).toBeGreaterThanOrEqual(near + 1.5);
  });
});

describe('бункер «Родник»: пульт охраны и тревога', () => {
  const def = { id: 'signal_bunker' };
  const map = generateLocation({ kind: 'bunker', seed: 99, width: 48, height: 48, danger: 3 });
  const base = locationSpawns(map, 3, map.seed);
  const flags = (on: Record<string, boolean>) => (name: string) => on[name];

  it('флаги пульта и тревоги — в списке для сцены', () => {
    expect([...STORY_ENEMY_FLAGS].sort()).toEqual(['act1_bunker_alarm', 'act1_turrets_turned', 'act1_warden_offline']);
  });

  it('тревога дописывает волну охраны в конец, не сдвигая остальных', () => {
    const quiet = storySpawns(def, map, base, [], undefined, flags({}));
    const alarm = storySpawns(def, map, base, [], undefined, flags({ act1_bunker_alarm: true }));
    expect(quiet.some((s) => s.groupId === ALARM_GROUP)).toBe(false);
    expect(alarm.slice(0, quiet.length)).toEqual(quiet);
    const wave = alarm.slice(quiet.length);
    expect(wave.map((s) => s.enemyDefId)).toEqual(STORY_ALARMS.signal_bunker!.enemies);
    expect(wave.every((s) => s.groupId === ALARM_GROUP)).toBe(true);
    expect(quiet[0]!.groupId, 'слот босса — первый').toBe(BOSS_GROUP);
  });

  it('Страж отключён — убрать; турели перенацелены — Страж ранен, турели молчат', () => {
    const spawns = [...base, ...storySpawns(def, map, base, [], undefined, flags({ act1_bunker_alarm: true }))];
    const boss = spawns.findIndex((s) => s.groupId === BOSS_GROUP);
    expect(storyEnemyEffects(def, spawns, flags({}))).toEqual({ remove: [], hpCap: [] });
    expect(storyEnemyEffects(def, spawns, flags({ act1_warden_offline: true })).remove).toEqual([boss]);
    const wounded = storyEnemyEffects(def, spawns, flags({ act1_turrets_turned: true }));
    expect(wounded.hpCap).toEqual([{ index: boss, hp: STORY_BOSSES.signal_bunker!.woundedHp }]);
    const turrets = spawns.map((s, i) => ({ s, i })).filter(({ s }) => ['bunker_turret', 'auto_turret'].includes(s.enemyDefId) && s.groupId !== ALARM_GROUP);
    expect(wounded.remove.sort()).toEqual(turrets.map(({ i }) => i).sort());
    // В других локациях флаги ничего не делают.
    expect(storyEnemyEffects({ id: 'radio_tower' }, spawns, flags({ act1_warden_offline: true }))).toEqual({ remove: [], hpCap: [] });
  });
});
