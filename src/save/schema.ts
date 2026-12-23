/**
 * Проверка схемы GameState при загрузке (spec 11): битый или чужой файл даёт понятную ошибку
 * с путём к полю, а не падение где-то в сцене.
 */
import { t as tr } from '../core/i18n';
import { GAME_STATE_VERSION } from '../model/gameState';
import type { GameState } from '../model/gameState';

export class SaveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SaveError';
  }
}

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function fail(path: string, expected: string): never {
  throw new SaveError(tr('save.err.field', { path, expected }));
}

function obj(v: unknown, path: string): Obj {
  if (!isObj(v)) fail(path, tr('save.err.type.object'));
  return v;
}

function arr(v: unknown, path: string): unknown[] {
  if (!Array.isArray(v)) fail(path, tr('save.err.type.list'));
  return v;
}

function num(v: unknown, path: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(path, tr('save.err.type.number'));
  return v;
}

function str(v: unknown, path: string): string {
  if (typeof v !== 'string') fail(path, tr('save.err.type.string'));
  return v;
}

function optStr(v: unknown, path: string): void {
  if (v !== undefined) str(v, path);
}

/** Проверить, что `raw` — GameState текущей версии. Возвращает его же с нужным типом. */
export function validateGameState(raw: unknown): GameState {
  const s = obj(raw, tr('save.err.type.state'));

  const version = num(s.version, 'version');
  if (version > GAME_STATE_VERSION) {
    throw new SaveError(
      tr('save.err.newer', { v: version, max: GAME_STATE_VERSION }),
    );
  }
  if (version !== GAME_STATE_VERSION) fail('version', tr('save.err.type.version', { v: GAME_STATE_VERSION }));
  num(s.worldSeed, 'worldSeed');

  const time = obj(s.time, 'time');
  num(time.day, 'time.day');
  num(time.minute, 'time.minute');

  const player = obj(s.player, 'player');
  const ch = obj(player.character, 'player.character');
  str(ch.name, 'player.character.name');
  // пол появился позже первых сохранений: нет поля — мужчина (формат и версия не меняются)
  if (ch.gender === undefined) ch.gender = 'm';
  else if (ch.gender !== 'm' && ch.gender !== 'f') fail('player.character.gender', "'m' | 'f'");
  num(ch.level, 'player.character.level');
  num(ch.xp, 'player.character.xp');
  num(ch.hp, 'player.character.hp');
  if (ch.attrRaised !== undefined) num(ch.attrRaised, 'player.character.attrRaised');
  obj(ch.attributes, 'player.character.attributes');
  obj(ch.skillInvested, 'player.character.skillInvested');
  arr(ch.tagSkills, 'player.character.tagSkills');
  arr(ch.traits, 'player.character.traits');
  arr(ch.perks, 'player.character.perks');
  const inv = obj(player.inventory, 'player.inventory');
  arr(inv.items, 'player.inventory.items').forEach((it, i) => {
    const p = `player.inventory.items[${i}]`;
    const o = obj(it, p);
    str(o.uid, `${p}.uid`);
    str(o.defId, `${p}.defId`);
    num(o.count, `${p}.count`);
  });
  obj(inv.equipped, 'player.inventory.equipped');
  num(inv.money, 'player.inventory.money');

  const world = obj(s.world, 'world');
  const w = num(world.width, 'world.width');
  const h = num(world.height, 'world.height');
  const cells = arr(world.cells, 'world.cells');
  if (cells.length !== w * h) fail('world.cells', tr('save.err.type.cells', { n: w * h }));
  num(world.px, 'world.px');
  num(world.py, 'world.py');
  const locs = obj(world.locations, 'world.locations');
  for (const [id, l] of Object.entries(locs)) {
    const p = `world.locations.${id}`;
    const o = obj(l, p);
    str(o.id, `${p}.id`);
    str(o.kind, `${p}.kind`);
    num(o.seed, `${p}.seed`);
  }

  optStr(s.currentLocation, 'currentLocation');
  if (typeof s.currentLocation === 'string' && !locs[s.currentLocation]) {
    fail('currentLocation', tr('save.err.type.locationId'));
  }

  for (const [id, d] of Object.entries(obj(s.locations, 'locations'))) {
    const o = obj(d, `locations.${id}`);
    obj(o.containers, `locations.${id}.containers`);
    arr(o.killed, `locations.${id}.killed`);
  }
  arr(s.npcs, 'npcs');
  arr(s.quests, 'quests').forEach((q, i) => {
    const o = obj(q, `quests[${i}]`);
    str(o.id, `quests[${i}].id`);
    str(o.status, `quests[${i}].status`);
  });
  obj(s.flags, 'flags');
  obj(s.factions, 'factions');
  optStr(s.inkState, 'inkState');
  const stats = obj(s.stats, 'stats');
  num(stats.fights, 'stats.fights');
  num(stats.kills, 'stats.kills');
  num(stats.daysSurvived, 'stats.daysSurvived');

  return raw as GameState;
}
