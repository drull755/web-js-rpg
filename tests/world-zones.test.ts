/**
 * Зоны глав (docs/story/chapters.md §7.3, §8): данные, генерация мира 96×64, ступенчатая
 * достижимость, открытие зоны флагом, встраивание старых миров 24×16, погода, пресеты генераторов.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { newCharacter } from '../src/model/character';
import { clearGame, createGameState, getGame, setCurrentLocation, setFlag, setGame, setWorldGenerator } from '../src/model/game';
import type { Biome, LocationDef, WorldMap } from '../src/model/gameState';
import { startingKit } from '../src/model/session';
import { FACTIONS } from '../src/quests/types';
import { getWeather, setWeather } from '../src/rules/weather';
import { recentLog } from '../src/ui/events';
import { setLocale, t } from '../src/core/i18n';
import { cellIndex, findWorldPath } from '../src/world/grid';
import {
  CH1_RECT,
  embedLegacyWorld,
  generateWorld,
  legacyOffset,
  LEGACY_H,
  LEGACY_W,
  reachableFrom,
  START_ID,
  START_POS,
  WORLD_H,
  WORLD_W,
} from '../src/world/generate';
import { locName } from '../src/world/names';
import { installWorldGenerator } from '../src/world/newGame';
import { HUB_ID, isHiddenStory, revealFlag, STORY_LOCATIONS, uninstallStoryReveals } from '../src/world/story';
import { travelStep } from '../src/world/travel';
import { isLocationLocked, lockedCellMask, uninstallZones } from '../src/world/zoneState';
import { inRect, validateZones, zoneAtCell, zoneOpenFlag, zoneRect, ZONES, type ZoneDef } from '../src/world/zones';
import { currentHub, FAST_TRAVEL_HUBS, fastTravel, fastTravelMinutes } from '../src/world/fastTravel';
import { defaultSpawnTable, defaultZoneTables, evalFlagExpr, groupFitsLocation, zoneSpawnTable } from '../src/worldgen/spawn';
import { generateLocation } from '../src/worldgen';
import { mapOk } from '../src/worldgen/common';
import { PRESETS } from '../src/worldgen/presets';
import { Ground, Prop } from '../src/worldgen/types';

const SEEDS = [1, 7, 42, 2077, 31337, 99999];

afterEach(() => {
  uninstallZones();
  uninstallStoryReveals();
  clearGame();
  setWorldGenerator(null);
  setWeather(null);
  setLocale('ru');
});

/** Флаги, при которых открыты главы 1..n. */
function flagsUpTo(n: number): Record<string, boolean> {
  const f: Record<string, boolean> = {};
  for (let k = 1; k < n; k++) f[`ch${k}_done`] = true;
  return f;
}

function newGameState(seed = 42) {
  installWorldGenerator();
  setWorldGenerator(generateWorld);
  const character = newCharacter('Тест');
  const g = createGameState({ character, inventory: startingKit(character) }, seed);
  setGame(g);
  return getGame();
}

describe('данные зон', () => {
  it('проходят проверку: 10 глав, флаги открытия, id локаций', () => {
    expect(validateZones(ZONES)).toEqual([]);
    expect(ZONES.map((z) => z.chapter)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(ZONES[0]!.unlockFlag).toBeUndefined();
    for (const z of ZONES.slice(1)) expect(z.unlockFlag).toBe(`ch${z.chapter - 1}_done`);
    expect(ZONES.find((z) => z.id === 'zone_ch5')!.weather).toBe('storm');
  });

  it('прямоугольники лежат в карте 96×64 и не пересекаются; zone_ch8 — слой внутри zone_ch1', () => {
    expect([WORLD_W, WORLD_H]).toEqual([96, 64]);
    const owner = new Map<number, string>();
    for (const z of ZONES) {
      if (!z.rect) continue;
      const r = z.rect;
      expect(r.x >= 0 && r.y >= 0 && r.x + r.w <= WORLD_W && r.y + r.h <= WORLD_H, z.id).toBe(true);
      for (let y = r.y; y < r.y + r.h; y++) {
        for (let x = r.x; x < r.x + r.w; x++) {
          const i = y * WORLD_W + x;
          expect(owner.get(i), `${z.id} пересекается с ${owner.get(i)} в ${x},${y}`).toBeUndefined();
          owner.set(i, z.id);
        }
      }
    }
    const ch8 = ZONES.find((z) => z.id === 'zone_ch8')!;
    expect(ch8.rect).toBeUndefined();
    expect(ch8.within).toBe('zone_ch1');
    expect(ch8.unlockFlag).toBe('ch7_done');
    // проверка ловит пересечение
    const bad: ZoneDef[] = [ZONES[0]!, { ...ZONES[1]!, rect: { x: 10, y: 50, w: 4, h: 4 } }];
    expect(validateZones(bad).some((e) => e.includes('пересекается'))).toBe(true);
  });

  it('стартовый регион, хаб и акт 1 — в zone_ch1', () => {
    expect(inRect(CH1_RECT, START_POS.x, START_POS.y)).toBe(true);
    for (const seed of SEEDS) {
      const w = generateWorld(seed);
      for (const id of [START_ID, HUB_ID, ...STORY_LOCATIONS.map((s) => s.id)]) {
        const l = w.locations[id]!;
        expect(inRect(CH1_RECT, l.wx, l.wy), `${id} (сид ${seed})`).toBe(true);
      }
    }
  });

  it('английские названия зон и сюжетных локаций есть', () => {
    setLocale('en');
    const cyr = /[А-Яа-яЁё]/;
    for (const z of ZONES) {
      expect(locName({ name: z.name }), z.id).not.toMatch(cyr);
      for (const l of z.storyLocations) expect(locName({ id: l.id, name: l.name }), l.id).not.toMatch(cyr);
    }
  });
});

describe('генерация мира 96×64', () => {
  it('детерминирована по сиду', () => {
    expect(generateWorld(2077)).toEqual(generateWorld(2077));
    expect(JSON.stringify(generateWorld(5))).not.toEqual(JSON.stringify(generateWorld(6)));
  });

  for (const seed of SEEDS) {
    it(`сид ${seed}: локации зон внутри прямоугольников, опасность клеток — из зоны`, () => {
      const w = generateWorld(seed);
      for (const z of ZONES) {
        const r = zoneRect(z);
        for (const spec of z.storyLocations) {
          const l = w.locations[spec.id];
          expect(l, `${spec.id} (сид ${seed})`).toBeDefined();
          expect(inRect(r, l!.wx, l!.wy), spec.id).toBe(true);
          expect(l!.danger).toBe(spec.danger);
          expect(l!.kind).toBe(spec.kind);
          expect(l!.discovered).toBe(false);
          if (spec.preset) expect(l!.preset).toBe(spec.preset);
        }
        if (z.id === 'zone_ch1') continue;
        const proc = Object.values(w.locations).filter((l) => l.id.startsWith(`${z.id}_loc`));
        expect(proc.length, `${z.id} процедурных (сид ${seed})`).toBe(z.proceduralLocations);
        for (const l of proc) expect(inRect(r, l.wx, l.wy)).toBe(true);
        if (!z.rect) continue;
        for (let y = r.y; y < r.y + r.h; y++) {
          for (let x = r.x; x < r.x + r.w; x++) {
            if (x === START_POS.x && y === START_POS.y) continue;
            const d = w.cells[cellIndex(w, x, y)]!.danger;
            if (w.cells[cellIndex(w, x, y)]!.locationId === HUB_ID) continue;
            expect(d >= z.danger.min && d <= z.danger.max, `${z.id} ${x},${y}: ${d}`).toBe(true);
          }
        }
      }
    });

    it(`сид ${seed}: локации глав 1..N достижимы, не заходя в закрытые зоны`, () => {
      const w = generateWorld(seed);
      for (const z of ZONES) {
        const blocked = lockedCellMask(w, flagsUpTo(z.chapter));
        const ids = Object.values(w.locations).filter((l) => {
          if (l.id.startsWith('zone_')) return l.id.startsWith(`${z.id}_loc`);
          return z.storyLocations.some((s) => s.id === l.id) || (z.id === 'zone_ch1' && inRect(CH1_RECT, l.wx, l.wy) && !l.id.startsWith('ch'));
        });
        expect(ids.length, z.id).toBeGreaterThan(0);
        for (const l of ids) {
          const path = findWorldPath(w, START_POS, { x: l.wx, y: l.wy }, blocked);
          expect(path, `${l.id} в ${z.id} недостижима (сид ${seed})`).not.toBeNull();
        }
      }
    });
  }
});

describe('открытие зон', () => {
  it('до ch1_done zone_ch2 закрыта; act1_done ставит ch1_done и открывает её', () => {
    const g = newGameState(42);
    const ch2 = ZONES.find((z) => z.id === 'zone_ch2')!;
    const r = ch2.rect!;
    const inside = { x: r.x + 3, y: r.y + r.h - 2 };
    const w = g.world;
    expect(lockedCellMask(w, g.flags)![cellIndex(w, inside.x, inside.y)]).toBe(1);
    const entry = w.locations['ch2_ash_road']!;
    expect(isLocationLocked(w, g.flags, entry)).toBe(true);
    expect(findWorldPath(w, { x: w.px, y: w.py }, { x: entry.wx, y: entry.wy }, lockedCellMask(w, g.flags))).toBeNull();

    setFlag('act1_done', true);
    expect(g.flags['ch1_done']).toBe(true);
    expect(g.flags[zoneOpenFlag('zone_ch2')]).toBe(true);
    expect(recentLog(5).some((l) => l.includes(t('world.zoneOpened', { name: 'Мёртвый эфир' })))).toBe(true);
    expect(lockedCellMask(w, g.flags)?.[cellIndex(w, inside.x, inside.y)] ?? 0).toBe(0);
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) expect(w.cells[cellIndex(w, x, y)]!.revealed).toBe(true);
    // входные локации видны сразу, остальные — по reveal_<id>
    for (const spec of ch2.storyLocations) expect(w.locations[spec.id]!.discovered, spec.id).toBe(!!spec.revealedOnUnlock);
    expect(isHiddenStory(g.flags, w.locations['ch2_broadcast_center']!)).toBe(true);
    setFlag(revealFlag('ch2_broadcast_center'), true);
    expect(w.locations['ch2_broadcast_center']!.discovered).toBe(true);
    expect(findWorldPath(w, { x: w.px, y: w.py }, { x: entry.wx, y: entry.wy }, lockedCellMask(w, g.flags))).not.toBeNull();
    // следующая зона всё ещё закрыта
    expect(isLocationLocked(w, g.flags, w.locations['ch3_hook_market']!)).toBe(true);
  });

  it('закрытую локацию нельзя заметить, проходя рядом', () => {
    const g = newGameState(7);
    const w = g.world;
    const l = w.locations['ch3_toll_gate']!;
    // ставим игрока вплотную (телепорт) и шагаем на соседнюю клетку
    w.px = l.wx - 1;
    w.py = l.wy;
    travelStep(g, { x: l.wx - 1, y: l.wy - 1 < 0 ? l.wy + 1 : l.wy - 1 }, { encounters: false });
    expect(l.discovered).toBe(false);
  });

  it('гл. 8 открывает новые локации внутри zone_ch1 по ch7_done', () => {
    const g = newGameState(42);
    const pipe = g.world.locations['ch8_pipe']!;
    expect(inRect(CH1_RECT, pipe.wx, pipe.wy)).toBe(true);
    expect(isLocationLocked(g.world, g.flags, pipe)).toBe(true);
    setFlag('ch7_done', true);
    expect(pipe.discovered).toBe(true);
    expect(g.world.locations['ch8_cradle']!.discovered).toBe(false);
  });

  it('флаг, выставленный в сохранении, применяется при загрузке', () => {
    const g = newGameState(42);
    const saved = JSON.parse(JSON.stringify(g)) as typeof g;
    saved.flags['ch2_done'] = true;
    saved.flags['ch1_done'] = true;
    setGame(saved);
    expect(getGame().flags[zoneOpenFlag('zone_ch2')]).toBe(true);
    expect(getGame().flags[zoneOpenFlag('zone_ch3')]).toBe(true);
    expect(getGame().world.locations['ch3_hook_market']!.discovered).toBe(true);
  });
});

/** Мир «как до зон»: 24×16, старт в (2, 13), хаб, сюжетные акта 1 и пара процедурных. */
function legacyWorld(): WorldMap {
  const cells = Array.from({ length: LEGACY_W * LEGACY_H }, (_, i) => {
    const x = i % LEGACY_W;
    const y = (i - x) / LEGACY_W;
    const biome: Biome = x === 10 && y > 2 && y < 12 ? 'mountains' : x > 16 ? 'ruins' : 'wasteland';
    return { biome, danger: Math.min(9, 1 + Math.floor(x / 3)), revealed: x < 6 && y > 9 };
  });
  const w: WorldMap = { width: LEGACY_W, height: LEGACY_H, cells, locations: {}, px: 5, py: 12 };
  const put = (id: string, x: number, y: number, extra: Partial<LocationDef> = {}): void => {
    w.locations[id] = {
      id, name: id === START_ID ? 'Пустошь у Колодца' : `Место ${id}`, wx: x, wy: y, kind: 'wasteland', width: 64, height: 64,
      danger: 2, seed: x * 100 + y, discovered: false, visited: false, ...extra,
    };
    w.cells[y * LEGACY_W + x]!.locationId = id;
  };
  put(START_ID, 2, 13, { discovered: true, visited: true });
  put(HUB_ID, 4, 11, { discovered: true, visited: true, kind: 'camp', handmadeMap: 'hub_well', story: true, width: 64, height: 48 });
  put('radio_tower', 8, 9, { story: true, kind: 'ruins', discovered: true });
  put('order_archive', 14, 6, { story: true, kind: 'ruins' });
  put('rust_market', 12, 12, { story: true, kind: 'camp' });
  put('signal_bunker', 20, 3, { story: true, kind: 'bunker' });
  put('loc1', 6, 13, { discovered: true });
  put('loc2', 18, 10);
  return w;
}

describe('встраивание старого мира 24×16', () => {
  it('позиции, туман и локации сохраняются со сдвигом, мир — 96×64', () => {
    const old = legacyWorld();
    const before = JSON.parse(JSON.stringify(old)) as WorldMap;
    const w = old;
    expect(embedLegacyWorld(w, 42)).toBe(true);
    expect([w.width, w.height, w.cells.length]).toEqual([WORLD_W, WORLD_H, WORLD_W * WORLD_H]);
    // chapters.md §7.3: старый мир — в угол zone_ch1, сдвиг +44 по y
    const off = { x: 0, y: 44 };
    expect(legacyOffset()).toEqual(off);
    expect([w.locations[START_ID]!.wx, w.locations[START_ID]!.wy]).toEqual([2, 57]);
    expect([w.px, w.py]).toEqual([before.px + off.x, before.py + off.y]);
    for (const [id, l] of Object.entries(before.locations)) {
      const n = w.locations[id]!;
      expect([n.wx, n.wy], id).toEqual([l.wx + off.x, l.wy + off.y]);
      expect(n.discovered).toBe(l.discovered);
      expect(n.visited).toBe(l.visited);
      expect(n.seed).toBe(l.seed);
      expect(inRect(CH1_RECT, n.wx, n.wy)).toBe(true);
      expect(w.cells[cellIndex(w, n.wx, n.wy)]!.locationId).toBe(id);
    }
    for (let y = 0; y < LEGACY_H; y++) {
      for (let x = 0; x < LEGACY_W; x++) {
        const o = before.cells[y * LEGACY_W + x]!;
        const c = w.cells[cellIndex(w, x + off.x, y + off.y)]!;
        expect(c.revealed).toBe(o.revealed);
        expect(c.danger).toBe(o.danger);
      }
    }
    // всё старое достижимо от старта в пределах zone_ch1; локации глав дописаны
    const reach = reachableFrom(w, w.locations[START_ID]!.wx, w.locations[START_ID]!.wy);
    for (const l of Object.values(w.locations)) expect(reach[cellIndex(w, l.wx, l.wy)], l.id).toBe(1);
    for (const z of ZONES) for (const s of z.storyLocations) expect(w.locations[s.id], s.id).toBeDefined();
    // повторно не встраивается
    expect(embedLegacyWorld(w, 42)).toBe(false);
  });

  it('детерминировано по сиду', () => {
    const a = legacyWorld();
    const b = legacyWorld();
    embedLegacyWorld(a, 9);
    embedLegacyWorld(b, 9);
    expect(a).toEqual(b);
  });

  it('загрузка старого сохранения: мир встраивается, act1_done → ch1_done и zone_ch2 открыта', () => {
    installWorldGenerator();
    const g = createGameState({ character: newCharacter('Старый'), inventory: startingKit(newCharacter('Старый')) }, 11);
    g.world = legacyWorld();
    g.flags['act1_done'] = true;
    g.player.character.xp = 900;
    setGame(g);
    const w = getGame().world;
    expect([w.width, w.height]).toEqual([WORLD_W, WORLD_H]);
    expect(getGame().flags['ch1_done']).toBe(true);
    expect(getGame().flags[zoneOpenFlag('zone_ch2')]).toBe(true);
    expect(w.locations['ch2_listeners_camp']!.discovered).toBe(true);
    expect(isLocationLocked(w, getGame().flags, w.locations['ch3_hook_market']!)).toBe(true);
  });
});

describe('погода и фракции', () => {
  it('вход в локацию zone_ch5 — буря, в другую — ясно', () => {
    const g = newGameState(42);
    setCurrentLocation('ch5_glass_dunes');
    expect(getWeather()).toBe('storm');
    expect(g.flags['zone_ch5_seen']).toBe(true);
    setCurrentLocation(HUB_ID);
    expect(getWeather()).toBeNull();
    setCurrentLocation(undefined);
    expect(getWeather()).toBeNull();
  });

  it('новые фракции woken и drifters с именами ru/en', () => {
    expect(FACTIONS).toContain('woken');
    expect(FACTIONS).toContain('drifters');
    expect(t('quest.faction.woken')).toBe('Проснувшиеся');
    setLocale('en');
    expect(t('quest.faction.drifters')).toBe('Drifters');
  });
});

describe('пресеты генераторов', () => {
  const count = (g: Uint8Array, v: number): number => g.reduce((n, x) => n + (x === v ? 1 : 0), 0);

  it('влажная пустошь: больше воды и луж, карта проходима', () => {
    let wet = 0;
    let dry = 0;
    for (let s = 1; s <= 8; s++) {
      const base = { kind: 'wasteland' as const, seed: s * 7919, width: 64, height: 64, danger: 5 };
      const a = generateLocation({ ...base, preset: 'wet' });
      const b = generateLocation(base);
      expect(mapOk(a)).toBe(true);
      wet += count(a.ground, Ground.ToxicPuddle) + count(a.ground, Ground.Chasm);
      dry += count(b.ground, Ground.ToxicPuddle) + count(b.ground, Ground.Chasm);
    }
    expect(wet).toBeGreaterThan(dry * 1.5);
  });

  it('горная пустошь и руины: больше осыпей', () => {
    for (const kind of ['wasteland', 'ruins'] as const) {
      const base = { kind, seed: 4242, width: 64, height: 64, danger: 8 };
      const a = generateLocation({ ...base, preset: 'mountain' });
      expect(mapOk(a), kind).toBe(true);
      expect(count(a.ground, Ground.Rubble), kind).toBeGreaterThan(count(generateLocation(base).ground, Ground.Rubble));
    }
  });

  it('труба, большой и малый бункер — свои размеры, карты проходимы', () => {
    for (const [preset, kind] of [['pipe', 'cave'], ['big', 'bunker'], ['small', 'bunker']] as const) {
      const size = PRESETS[preset].size!;
      for (let s = 1; s <= 4; s++) {
        const m = generateLocation({ kind, seed: s * 31, width: size.w, height: size.h, danger: 8, preset });
        expect([m.width, m.height]).toEqual([size.w, size.h]);
        // не запасная пустошь (она получает тот же kind): стены из скалы занимают заметную часть
        expect(count(m.props, Prop.BigRock), `${preset} ${s}`).toBeGreaterThan(m.width * m.height * 0.2);
        expect(mapOk(m), `${preset} ${s}`).toBe(true);
      }
    }
  });
});

describe('раскладка chapters.md §1.6', () => {
  it('прямоугольники зон — из таблицы §1.6, старт (2, 61)', () => {
    const table: Record<string, [number, number, number, number]> = {
      zone_ch1: [0, 44, 24, 20],
      zone_ch2: [0, 26, 26, 18],
      zone_ch3: [24, 44, 22, 20],
      zone_ch4: [46, 46, 24, 18],
      zone_ch5: [26, 26, 32, 18],
      zone_ch6: [0, 4, 26, 22],
      zone_ch7: [44, 8, 26, 18],
      zone_ch9: [26, 8, 18, 18],
      zone_ch10: [26, 0, 20, 8],
    };
    for (const z of ZONES) {
      if (!z.rect) continue;
      expect([z.rect.x, z.rect.y, z.rect.w, z.rect.h], z.id).toEqual(table[z.id]);
    }
    expect(START_POS).toEqual({ x: 2, y: 61 });
  });

  it('резерв вне зон закрыт всегда: «стена гор» по краю, в путь не попасть даже со всеми главами', () => {
    const w = generateWorld(42);
    const all = flagsUpTo(11);
    const mask = lockedCellMask(w, all)!;
    let reserve = 0;
    for (let y = 0; y < w.height; y++) {
      for (let x = 0; x < w.width; x++) {
        const i = cellIndex(w, x, y);
        if (zoneAtCell(x, y)) {
          expect(mask[i], `${x},${y}`).toBe(0);
          continue;
        }
        reserve++;
        expect(mask[i]).toBe(2);
        expect(w.cells[i]!.locationId).toBeUndefined();
        const edge = [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => !!zoneAtCell(x + dx, y + dy)));
        if (edge) expect(w.cells[i]!.biome, `${x},${y}`).toBe('mountains');
      }
    }
    expect(reserve).toBeGreaterThan(1500);
    expect(findWorldPath(w, START_POS, { x: 80, y: 30 }, mask)).toBeNull();
  });
});

describe('быстрый переход между хабами (§7.3 п. 6)', () => {
  it('из Колодца в открытый хаб главы: время тратится, встреч нет; в закрытый — нельзя', () => {
    const g = newGameState(42);
    const w = g.world;
    expect(FAST_TRAVEL_HUBS).toContain('ch2_listeners_camp');
    const hub = w.locations[HUB_ID]!;
    w.px = hub.wx;
    w.py = hub.wy;
    expect(currentHub(g)?.id).toBe(HUB_ID);
    expect(fastTravelMinutes(g, 'ch2_listeners_camp')).toBeNull();
    setFlag('act1_done', true);
    const minutes = fastTravelMinutes(g, 'ch2_listeners_camp');
    expect(minutes).toBeGreaterThan(0);
    expect(fastTravelMinutes(g, 'ch3_hook_market')).toBeNull();
    const before = g.time.day * 1440 + g.time.minute;
    const res = fastTravel(g, 'ch2_listeners_camp')!;
    expect(res.minutes).toBe(minutes);
    expect(g.time.day * 1440 + g.time.minute - before).toBe(minutes);
    const camp = w.locations['ch2_listeners_camp']!;
    expect([w.px, w.py]).toEqual([camp.wx, camp.wy]);
    expect(currentHub(g)?.id).toBe('ch2_listeners_camp');
    // не из хаба — нельзя
    w.px = START_POS.x;
    w.py = START_POS.y;
    expect(fastTravelMinutes(g, HUB_ID)).toBeNull();
  });
});

describe('спавн по зонам (zoneTables)', () => {
  it('выражения над флагами', () => {
    const f = { a: true, fate: 'hostile', trust: 0, stance: 'nabat' };
    expect(evalFlagExpr('a', f)).toBe(true);
    expect(evalFlagExpr('b', f)).toBe(false);
    expect(evalFlagExpr('fate = hostile', f)).toBe(true);
    expect(evalFlagExpr('fate = fled', f)).toBe(false);
    expect(evalFlagExpr('trust < 1', f)).toBe(true);
    expect(evalFlagExpr('stance in {reject, nabat} OR b', f)).toBe(true);
    expect(evalFlagExpr('b OR fate = stopped', f)).toBe(false);
    expect(evalFlagExpr('a AND fate != hostile', f)).toBe(false);
    expect(evalFlagExpr('Голос враждебен', f)).toBe(false);
  });

  it('подсказки locations: часть названия, «везде»', () => {
    expect(groupFitsLocation({ locations: ['Поле мачт'] }, 'Поле мачт')).toBe(true);
    expect(groupFitsLocation({ locations: ['тракт', 'коллектор'] }, 'Кабельный коллектор')).toBe(true);
    expect(groupFitsLocation({ locations: ['Пепельный тракт (отщепенцы)'] }, 'Пепельный тракт')).toBe(true);
    expect(groupFitsLocation({ locations: ['Телецентр'] }, 'Поле мачт')).toBe(false);
    expect(groupFitsLocation({ locations: ['везде в зоне'] }, 'Что угодно')).toBe(true);
  });

  it('zone_ch1 и мир без зон — старые таблицы; zone_chN — своя таблица с фильтром по флагам', () => {
    expect(zoneSpawnTable({ zoneId: 'zone_ch1' })).toBeUndefined();
    expect(zoneSpawnTable({})).toBeUndefined();
    const zones = defaultZoneTables();
    for (const z of ZONES.slice(1)) {
      if (!zones.some((t) => t.zones.includes(z.id))) continue;
      const t = zoneSpawnTable({ zoneId: z.id, flags: {} })!;
      expect(t.entries.length, z.id).toBeGreaterThan(0);
      expect(t.groups).toEqual(defaultSpawnTable().groups);
      for (const e of t.entries) if (e.requiresFlags) expect(evalFlagExpr(e.requiresFlags, {}), `${z.id}/${e.id}`).toBe(true);
    }
    const ch2 = zones.find((t) => t.zones.includes('zone_ch2'));
    if (ch2?.entries.some((e) => e.requiresFlags === 'ch2_listeners_fate = hostile')) {
      const camp = zoneSpawnTable({ zoneId: 'zone_ch2', locationName: 'Стан Слушающих', flags: { ch2_listeners_fate: 'hostile' } })!;
      expect(camp.entries.every((e) => groupFitsLocation(e, 'Стан Слушающих'))).toBe(true);
      expect(camp.entries.some((e) => e.requiresFlags)).toBe(true);
    }
  });
});
