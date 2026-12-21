import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { newCharacter } from '../src/model/character';
import {
  addRep,
  advanceTime,
  clearGame,
  gameEvents,
  getFlag,
  getGame,
  getRep,
  hasGame,
  locationDiff,
  newGame,
  setCurrentLocation,
  setFlag,
  setWorldGenerator,
  stubWorld,
} from '../src/model/game';
import { GAME_STATE_VERSION } from '../src/model/gameState';
import { clearPlayer, getPlayer, hasPlayer, playerEvents, setPlayer, startingKit } from '../src/model/session';
import type { PlayerState } from '../src/model/types';

function player(name = 'Тест'): PlayerState {
  const character = newCharacter(name);
  return { character, inventory: startingKit(character) };
}

beforeEach(() => clearGame());
afterEach(() => setWorldGenerator(null));

describe('game: новая игра', () => {
  it('newGame ставит состояние со стартовой локацией из заглушки мира', () => {
    const p = player();
    const g = newGame(p, 42);
    expect(hasGame()).toBe(true);
    expect(getGame()).toBe(g);
    expect(g.version).toBe(GAME_STATE_VERSION);
    expect(g.worldSeed).toBe(42);
    expect(g.player).toBe(p);
    expect(g.world.width * g.world.height).toBe(g.world.cells.length);
    expect(g.world.locations['start']?.kind).toBe('wasteland');
    expect(g.currentLocation).toBe('start');
    expect(g.time).toEqual({ day: 1, minute: 480 });
  });

  it('использует зарегистрированный генератор мира', () => {
    setWorldGenerator((seed) => ({ ...stubWorld(seed), px: 0, py: 0 }));
    const g = newGame(player(), 7);
    expect(g.world.locations['start']?.seed).toBe(7);
  });

  it('getGame без игры бросает', () => {
    expect(() => getGame()).toThrow();
  });

  it('setGame/newGame шлёт changed и locationChanged', () => {
    const events: string[] = [];
    const off1 = gameEvents.on('changed', () => events.push('changed'));
    const off2 = gameEvents.on('locationChanged', (id) => events.push(`loc:${String(id)}`));
    newGame(player(), 1);
    setCurrentLocation(undefined);
    off1();
    off2();
    expect(events).toEqual(['changed', 'loc:start', 'loc:undefined', 'changed']);
    expect(getGame().currentLocation).toBeUndefined();
  });
});

describe('game: флаги, репутация, время, диффы', () => {
  beforeEach(() => {
    newGame(player(), 1);
  });

  it('флаги: установка, событие, удаление', () => {
    const seen: unknown[] = [];
    const off = gameEvents.on('flagChanged', (e) => seen.push(e));
    setFlag('met_trader', true);
    setFlag('met_trader', true); // без изменения — без события
    setFlag('count', 3);
    setFlag('count', undefined);
    off();
    expect(getFlag('met_trader')).toBe(true);
    expect(getFlag('count')).toBeUndefined();
    expect(seen).toEqual([
      { name: 'met_trader', value: true },
      { name: 'count', value: 3 },
      { name: 'count', value: undefined },
    ]);
  });

  it('репутация зажата в −100..100', () => {
    expect(getRep('raiders')).toBe(0);
    expect(addRep('raiders', -30)).toBe(-30);
    expect(addRep('raiders', -500)).toBe(-100);
    expect(addRep('traders', 150)).toBe(100);
    expect(getGame().factions).toEqual({ raiders: -100, traders: 100 });
  });

  it('время переносит дни и считает прожитые', () => {
    advanceTime(15 * 60 + 59); // 08:00 + 15:59 = 23:59
    expect(getGame().time).toEqual({ day: 1, minute: 1439 });
    advanceTime(1);
    expect(getGame().time).toEqual({ day: 2, minute: 0 });
    advanceTime(3 * 24 * 60 + 30);
    expect(getGame().time).toEqual({ day: 5, minute: 30 });
    expect(getGame().stats.daysSurvived).toBe(4);
    advanceTime(-10);
    expect(getGame().time.day).toBe(5);
  });

  it('locationDiff создаёт пустой при первом обращении и возвращает тот же', () => {
    const d = locationDiff('start');
    expect(d).toEqual({ containers: {}, killed: [] });
    d.killed.push('g1:0');
    expect(locationDiff('start').killed).toEqual(['g1:0']);
    expect(getGame().locations['start']).toBe(d);
  });
});

describe('session поверх game', () => {
  it('setPlayer без игры начинает новую, getPlayer читает game.player', () => {
    expect(hasPlayer()).toBe(false);
    const p = player('Ива');
    let emitted: PlayerState | undefined;
    const off = playerEvents.on('changed', (x) => (emitted = x));
    setPlayer(p);
    off();
    expect(hasGame()).toBe(true);
    expect(getPlayer()).toBe(p);
    expect(getGame().player).toBe(p);
    expect(emitted).toBe(p);
  });

  it('setPlayer при идущей игре заменяет игрока, мир сохраняется', () => {
    const g = newGame(player('А'), 5);
    const p2 = player('Б');
    setPlayer(p2);
    expect(getGame()).toBe(g);
    expect(getPlayer().character.name).toBe('Б');
  });

  it('clearPlayer сбрасывает игру', () => {
    setPlayer(player());
    clearPlayer();
    expect(hasGame()).toBe(false);
    expect(() => getPlayer()).toThrow();
  });
});
