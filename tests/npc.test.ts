import { beforeEach, describe, expect, it } from 'vitest';
import { newCharacter } from '../src/model/character';
import { clearGame, newGame } from '../src/model/game';
import type { GameState, LocationDef } from '../src/model/gameState';
import { getLootTable } from '../src/model/content';
import { startingKit } from '../src/model/session';
import { getEnemyDef } from '../src/rules/combat/enemies';
import { allNpcDefs, findNpcDef, getNpcDef, parseNpcFiles } from '../src/npcs/content';
import { questActorDef } from '../src/npcs/questLink';
import { ensurePlacements, GATE_CAMP_ROSTER, pickSpots, rosterFor, START_ROSTER } from '../src/npcs/placement';
import { NPC_SPRITES } from '../src/npcs/sprites';
import { ENEMY_SPRITES } from '../src/rules/combat/sprites';
import { Ground, Prop, idx, isWalkable, type MapData } from '../src/worldgen/types';

function openMap(w = 30, h = 30): MapData {
  return {
    width: w,
    height: h,
    seed: 5,
    kind: 'wasteland',
    ground: new Uint8Array(w * h).fill(Ground.Dirt),
    props: new Uint8Array(w * h),
    entrance: { x: 2, y: 15 },
    exits: [{ x: 0, y: 15 }],
  };
}

function game(): GameState {
  const c = newCharacter('Тест');
  return newGame({ character: c, inventory: startingKit(c) }, 3);
}

describe('npc: контент', () => {
  it('ключевые NPC на месте, ссылки валидны', () => {
    for (const id of ['mentor_rusty', 'trader_jay', 'raider_gate', 'board_camp']) expect(getNpcDef(id).id).toBe(id);
    expect(getNpcDef('mentor_rusty').essential).toBe(true);
    expect(getNpcDef('raider_gate').combatAs).toBeTruthy();
    expect(getNpcDef('board_camp').kind).toBe('board');
    const villagers = allNpcDefs().filter((d) => d.id.startsWith('villager_'));
    expect(villagers.length).toBeGreaterThanOrEqual(3);
    for (const d of allNpcDefs()) {
      expect(NPC_SPRITES[d.sprite], `${d.id}: спрайт ${d.sprite}`).toBeDefined();
      if (d.trader) expect(getLootTable(d.trader.lootTable).id).toMatch(/^(ch\d+_)?shop_/);
      if (d.combatAs) expect(getEnemyDef(d.combatAs).id).toBe(d.combatAs);
      if (d.kind === 'person') expect(d.dialogue || d.lines?.length).toBeTruthy();
    }
  });

  it('кадры NPC не совпадают с кадрами врагов и игрока', () => {
    // кадры из своего листа actors (f.sheet) лежат в другом листе и с листом CobraLad не пересекаются
    const taken = new Set([...Object.values(ENEMY_SPRITES).filter((f) => !f.sheet), { x: 32, y: 16 }].map((f) => `${f.x},${f.y}`));
    for (const [k, f] of Object.entries(NPC_SPRITES)) expect(taken.has(`${f.x},${f.y}`), k).toBe(false);
  });

  it('разбор ловит ошибки контента', () => {
    const { errors } = parseNpcFiles(
      {
        'content/npcs/bad.json': [
          { id: 'a', name: 'A', sprite: 's', faction: 'f', trader: { lootTable: 'nope', money: 1 } },
          { id: 'a', name: 'B', sprite: 's', faction: 'f', kind: 'robot' },
          { id: 'c', sprite: 's', faction: 'f', combatAs: 'ghost' },
        ],
      },
      new Set(['crate']),
      (id) => id === 'raider_knife',
    );
    expect(errors.join('\n')).toMatch(/лут-таблицы «nope»/);
    expect(errors.join('\n')).toMatch(/повторный id/);
    expect(errors.join('\n')).toMatch(/kind «robot»/);
    expect(errors.join('\n')).toMatch(/нет name/);
    expect(errors.join('\n')).toMatch(/combatAs/);
  });
});

describe('npc: размещение', () => {
  beforeEach(() => clearGame());

  it('start — лагерь у входа: наставник, торговка, доска; клетки проходимы и не рядом друг с другом', () => {
    const g = game();
    const map = openMap();
    const placed = ensurePlacements(g, 'start', map);
    expect(placed.map((p) => p.npcId).sort()).toEqual([...START_ROSTER].sort());
    for (const p of placed) {
      expect(isWalkable(map, p.x, p.y)).toBe(true);
      expect(Math.max(Math.abs(p.x - map.entrance.x), Math.abs(p.y - map.entrance.y))).toBeLessThanOrEqual(9);
      expect(p.x === map.entrance.x && p.y === map.entrance.y).toBe(false);
    }
    for (const a of placed)
      for (const b of placed) if (a !== b) expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))).toBeGreaterThanOrEqual(2);
    // Повторный вход — те же места, без дублей.
    const again = ensurePlacements(g, 'start', map);
    expect(again).toEqual(placed);
    expect(g.npcs.length).toBe(START_ROSTER.length);
  });

  it('места лагеря по ролям: торговка — на trader', () => {
    const map = openMap();
    const spots = [
      { x: 10, y: 10, role: 'fire' as const },
      { x: 20, y: 20, role: 'trader' as const },
    ];
    const got = pickSpots(map, ['trader', undefined, undefined], spots);
    expect(got[0]).toEqual({ x: 20, y: 20 });
    expect(got[1]).toEqual({ x: 10, y: 10 });
    expect(got[2]).toBeDefined();
  });

  it('клетка стала непроходимой — NPC переезжает; убитые не возвращаются', () => {
    const g = game();
    const map = openMap();
    const first = ensurePlacements(g, 'start', map).map((p) => ({ ...p }));
    const jay = first.find((p) => p.npcId === 'trader_jay')!;
    map.props[idx(map, jay.x, jay.y)] = Prop.BigRock;
    g.locations['start'] = { containers: {}, killed: ['villager_mila'] };
    const second = ensurePlacements(g, 'start', map);
    const jay2 = second.find((p) => p.npcId === 'trader_jay')!;
    expect(isWalkable(map, jay2.x, jay2.y)).toBe(true);
    expect(second.some((p) => p.npcId === 'villager_mila')).toBe(false);
  });

  it('рейдер у ворот — только в первом по id процедурном лагере', () => {
    const g = game();
    const camp = (id: string): LocationDef => ({ ...g.world.locations['start']!, id, kind: 'camp' });
    g.world.locations['loc_b'] = camp('loc_b');
    g.world.locations['loc_a'] = camp('loc_a');
    expect(rosterFor(g, 'loc_a')).toEqual(GATE_CAMP_ROSTER);
    expect(rosterFor(g, 'loc_b')).toEqual([]);
    expect(rosterFor(g, 'start')).toEqual(START_ROSTER);
    const placed = ensurePlacements(g, 'loc_a', { ...openMap(), kind: 'camp' });
    expect(placed.map((p) => p.npcId)).toContain('raider_gate');
  });

  it('актёр квеста — NPC из QuestDef.actors; квестовый POI ставит его в локацию', () => {
    const g = game();
    const filin = questActorDef('scav_filin');
    expect(filin?.name).toBe('Филин');
    expect(findNpcDef('scav_filin')?.kind).toBe('person');
    expect(NPC_SPRITES[filin!.sprite]).toBeDefined();
    expect(() => getEnemyDef(filin!.combatAs!)).not.toThrow();
    const loc: LocationDef = { ...g.world.locations['start']!, id: 'mall', kind: 'ruins', pois: [{ id: 'p', type: 'npc', npcId: 'scav_filin', x: 12, y: 12 }] };
    g.world.locations['mall'] = loc;
    expect(rosterFor(g, 'mall')).toEqual(['scav_filin']);
    const placed = ensurePlacements(g, 'mall', openMap());
    expect(placed).toEqual([{ npcId: 'scav_filin', locationId: 'mall', x: 12, y: 12 }]);
    delete loc.pois![0]!.x;
    g.npcs = [];
    const auto = ensurePlacements(g, 'mall', openMap());
    expect(auto.map((p) => p.npcId)).toEqual(['scav_filin']);
  });
});
