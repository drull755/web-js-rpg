import { afterEach, describe, expect, it } from 'vitest';
import { newCharacter } from '../src/model/character';
import { clearGame, createGameState, setGame, setWorldGenerator } from '../src/model/game';
import { startingKit } from '../src/model/session';
import {
  HandmadeMapError,
  handmadeMapIds,
  loadHandmade,
  loadHandmadeMap,
  parseHandmadeMap,
  type HandmadeMapFile,
} from '../src/maps/handmade';
import { findNpcDef } from '../src/npcs/content';
import { ensurePlacements, rosterFor } from '../src/npcs/placement';
import { NPC_SPRITES } from '../src/npcs/sprites';
import { generateWorld } from '../src/world';
import { HUB_ID, HUB_SIZE } from '../src/world/story';
import { checkConnectivity } from '../src/worldgen/grid';
import { Ground, Prop, idx, isWalkable, type MapData, type Point } from '../src/worldgen/types';

const HUB_NPCS = [
  'elder_marta',
  'radio_vik',
  'scribe_ilya',
  'broker_kos',
  'guard_bogdan',
  'medic_lena',
  'farmer_gleb',
  'kid_sanya',
  'barkeep_zoya',
];

/** Клетки, достижимые от входа (8 направлений, без срезания углов). */
function reachable(map: MapData): Uint8Array {
  const seen = new Uint8Array(map.width * map.height);
  const q: Point[] = [map.entrance];
  seen[idx(map, map.entrance.x, map.entrance.y)] = 1;
  for (let h = 0; h < q.length; h++) {
    const c = q[h]!;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = c.x + dx;
        const y = c.y + dy;
        if (!isWalkable(map, x, y) || seen[idx(map, x, y)]) continue;
        if (dx && dy && (!isWalkable(map, x, c.y) || !isWalkable(map, c.x, y))) continue;
        seen[idx(map, x, y)] = 1;
        q.push({ x, y });
      }
  }
  return seen;
}

describe('ручные карты: формат', () => {
  const tiny = (over: Partial<HandmadeMapFile> = {}): HandmadeMapFile => ({
    id: 'tiny',
    width: 5,
    height: 3,
    ground: ['..,..', '.===.', '....w'],
    objects: ['X  # ', ' A c ', '  E  '],
    marks: { A: '@kid_sanya' },
    signs: [{ x: 2, y: 0, text: 'Тест' }],
    ...over,
  });

  it('легенда: земля, объекты, вход, выходы, NPC', () => {
    const hm = parseHandmadeMap(tiny());
    const m = hm.map;
    expect(m.kind).toBe('handmade');
    expect([m.width, m.height]).toEqual([5, 3]);
    expect(m.ground[idx(m, 2, 0)]).toBe(Ground.Dirt);
    expect(m.ground[idx(m, 1, 1)]).toBe(Ground.Asphalt);
    expect(m.ground[idx(m, 4, 2)]).toBe(Ground.Chasm);
    expect(m.props[idx(m, 3, 0)]).toBe(Prop.ConcreteWall);
    expect(m.props[idx(m, 3, 1)]).toBe(Prop.Crate);
    expect(m.props[idx(m, 1, 1)]).toBe(Prop.None);
    expect(m.entrance).toEqual({ x: 2, y: 2 });
    expect(m.exits).toEqual([{ x: 0, y: 0 }]);
    expect(hm.npcs).toEqual({ kid_sanya: { x: 1, y: 1 } });
    expect(hm.signs).toHaveLength(1);
    expect(hm.spawns).toBe(false);
  });

  it('свои символы легенды', () => {
    const hm = parseHandmadeMap(tiny({ legend: { ground: { r: 'Rubble' }, objects: { k: 'BigRock' } }, ground: ['r.,..', '.===.', '....w'], objects: ['X  k ', ' A c ', '  E  '] }));
    expect(hm.map.ground[0]).toBe(Ground.Rubble);
    expect(hm.map.props[3]).toBe(Prop.BigRock);
  });

  it('ошибки: неизвестный символ, нет входа, длина строки, непроходимая метка', () => {
    expect(() => parseHandmadeMap(tiny({ objects: ['X  Q ', ' A c ', '  E  '] }))).toThrow(HandmadeMapError);
    expect(() => parseHandmadeMap(tiny({ objects: ['X  # ', ' A c ', '     '] }))).toThrow(/нет входа/);
    expect(() => parseHandmadeMap(tiny({ ground: ['..,.', '.===.', '....w'] }))).toThrow(/длина/);
    expect(() => parseHandmadeMap(tiny({ ground: ['..,..', '.===.', '..w.w'] }))).toThrow(/непроходима/);
    expect(() => parseHandmadeMap(tiny({ objects: ['X ## ', '#A#c ', '##E  '] }))).toThrow(/выходы/);
  });

  it('loadHandmadeMap отдаёт копию', () => {
    const a = loadHandmadeMap(HUB_ID);
    a.props[0] = Prop.Crate;
    a.exits.push({ x: 1, y: 1 });
    const b = loadHandmadeMap(HUB_ID);
    expect(b.props[0]).not.toBe(Prop.Crate);
    expect(b.exits.length).toBe(a.exits.length - 1);
  });
});

describe('хаб «Колодец»', () => {
  it('есть в content/maps и разбирается', () => {
    expect(handmadeMapIds()).toContain(HUB_ID);
    const { map, spawns } = loadHandmade(HUB_ID);
    expect([map.width, map.height]).toEqual([HUB_SIZE.w, HUB_SIZE.h]);
    expect(spawns).toBe(false);
    expect(checkConnectivity(map).exitsOk).toBe(true);
    expect(map.exits.length).toBeGreaterThanOrEqual(2);
    for (const e of map.exits) expect(e.x === 0 || e.y === 0 || e.x === map.width - 1 || e.y === map.height - 1).toBe(true);
  });

  it('все 9 NPC состава и доска отмечены, до каждого можно дойти', () => {
    const { map, npcs } = loadHandmade(HUB_ID);
    const reach = reachable(map);
    expect(Object.keys(npcs).sort()).toEqual([...HUB_NPCS, 'board_well'].sort());
    for (const [id, p] of Object.entries(npcs)) {
      const def = findNpcDef(id);
      expect(def, id).toBeDefined();
      expect(NPC_SPRITES[def!.sprite], `${id}: спрайт ${def!.sprite}`).toBeDefined();
      expect(isWalkable(map, p.x, p.y)).toBe(true);
      let near = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && reach[idx(map, p.x + dx, p.y + dy)]) near = true;
      expect(near, `к ${id} не подойти`).toBe(true);
    }
  });

  it('диалоги NPC хаба — узлы с именем id; доска — объект доски', () => {
    for (const id of HUB_NPCS) {
      const d = findNpcDef(id)!;
      expect(d.dialogue).toBe(id);
      expect(d.lines?.length).toBeGreaterThan(0);
    }
    expect(findNpcDef('board_well')!.kind).toBe('board');
    expect(findNpcDef('scribe_ilya')!.faction).toBe('order');
    expect(findNpcDef('broker_kos')!.faction).toBe('rust');
    expect(findNpcDef('medic_lena')!.trader).toBeDefined();
  });

  it('карта читается: стены домов, улицы, колодец в центре', () => {
    const { map } = loadHandmade(HUB_ID);
    let walls = 0;
    let asphalt = 0;
    for (let i = 0; i < map.props.length; i++) {
      if (map.props[i] === Prop.ConcreteWall) walls++;
      if (map.ground[i] === Ground.Asphalt) asphalt++;
    }
    expect(walls).toBeGreaterThan(300);
    expect(asphalt).toBeGreaterThan(200);
    const cx = map.width / 2;
    const cy = map.height / 2;
    let well = false;
    for (let y = cy - 4; y <= cy + 4; y++) for (let x = cx - 4; x <= cx + 4; x++) if (map.ground[idx(map, x, y)] === Ground.Chasm) well = true;
    expect(well).toBe(true);
  });

  describe('размещение NPC', () => {
    afterEach(() => {
      clearGame();
      setWorldGenerator(null);
    });

    it('NPC встают ровно на метки карты, повторный вход — те же клетки', () => {
      setWorldGenerator(generateWorld);
      const character = newCharacter('Тест');
      const g = createGameState({ character, inventory: startingKit(character) }, 42);
      setGame(g);
      expect([...rosterFor(g, HUB_ID)].sort()).toEqual([...HUB_NPCS, 'board_well'].sort());
      const { map, npcs } = loadHandmade(HUB_ID);
      const placed = ensurePlacements(g, HUB_ID, map);
      expect(placed).toHaveLength(10);
      for (const p of placed) expect({ x: p.x, y: p.y }).toEqual(npcs[p.npcId]);
      const again = ensurePlacements(g, HUB_ID, loadHandmadeMap(HUB_ID));
      expect(again).toEqual(placed);
    });
  });
});
