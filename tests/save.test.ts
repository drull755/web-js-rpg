import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { appEvents } from '../src/core/events';
import { newCharacter } from '../src/model/character';
import {
  addRep,
  advanceTime,
  clearGame,
  getGame,
  hasGame,
  locationDiff,
  newGame,
  setFlag,
} from '../src/model/game';
import { GAME_STATE_VERSION, type GameState } from '../src/model/gameState';
import { addItem, makeUid } from '../src/model/inventory';
import { startingKit } from '../src/model/session';
import {
  SAVE_SLOTS,
  SaveError,
  autosave,
  deleteSave,
  exportSave,
  importSave,
  latestSave,
  listSaves,
  loadGame,
  makeMeta,
  migrate,
  parseSaveFile,
  restoreState,
  saveGame,
  setSaveBlocked,
  snapshot,
  validateGameState,
  type Migration,
} from '../src/save';
import { formatSlotLine } from '../src/ui/save/format';

function startGame(name = 'Ива'): GameState {
  const character = newCharacter(name);
  return newGame({ character, inventory: startingKit(character) }, 1234);
}

/** Игра с заполненными разделами — чтобы туда-обратно проверялось не на пустом. */
function richGame(): GameState {
  const g = startGame();
  setFlag('met_trader', true);
  setFlag('stage', 'two');
  setFlag('count', 3);
  addRep('raiders', -40);
  advanceTime(2000);
  const d = locationDiff('start');
  d.killed.push('g1:0', 'npc_bob');
  d.containers['c:1:2'] = {
    id: 'c:1:2',
    x: 1,
    y: 2,
    name: 'Ящик',
    lootTable: 'crate_common',
    items: [{ uid: 'i9999', defId: 'water', count: 2 }],
    money: 5,
  };
  d.explored = 'AAEC';
  d.playerPos = { x: 3, y: 4 };
  g.npcs.push({ npcId: 'bob', locationId: 'start', x: 5, y: 6 });
  g.quests.push({
    id: 'q1',
    status: 'active',
    stage: 's1',
    progress: { kill: 2 },
    notes: ['улика'],
    startedDay: 1,
  });
  g.inkState = '{"flow":1}';
  g.stats.kills = 3;
  return g;
}

beforeEach(async () => {
  clearGame();
  setSaveBlocked(null);
  await Promise.all(SAVE_SLOTS.map((s) => deleteSave(s)));
});

describe('сериализация GameState', () => {
  it('JSON туда-обратно без потерь и проходит валидацию', () => {
    const g = richGame();
    const back = JSON.parse(JSON.stringify(g)) as unknown;
    expect(back).toEqual(g);
    expect(validateGameState(back)).toEqual(g);
    expect(restoreState(back)).toEqual(g);
  });

  it('snapshot отвязан от живого состояния', () => {
    const g = richGame();
    const s = snapshot(g);
    g.flags['met_trader'] = false;
    expect(s.flags['met_trader']).toBe(true);
  });
});

describe('миграции', () => {
  it('фиктивная v0 → v1 по цепочке', () => {
    const v0 = JSON.parse(JSON.stringify(startGame())) as Record<string, unknown>;
    delete v0.version;
    delete v0.factions;
    delete v0.npcs;
    delete v0.stats;
    const migrated = migrate(v0);
    expect(migrated.version).toBe(GAME_STATE_VERSION);
    const g = validateGameState(migrated);
    expect(g.factions).toEqual({});
    expect(g.npcs).toEqual([]);
    expect(g.stats).toEqual({ fights: 0, kills: 0, daysSurvived: 0 });
  });

  it('цепочка применяет шаги по порядку до целевой версии', () => {
    const calls: number[] = [];
    const table: Record<number, Migration> = {
      0: (s) => (calls.push(0), { ...s, a: 1 }),
      1: (s) => (calls.push(1), { ...s, b: (s.a as number) + 1 }),
      2: (s) => (calls.push(2), { ...s, c: (s.b as number) + 1 }),
    };
    const out = migrate({ version: 0 }, table, 3);
    expect(calls).toEqual([0, 1, 2]);
    expect(out).toEqual({ version: 3, a: 1, b: 2, c: 3 });
    expect(migrate({ version: 2, b: 5 }, table, 3)).toEqual({ version: 3, b: 5, c: 6 });
  });

  it('нет шага — понятная ошибка', () => {
    expect(() => migrate({ version: 0 }, {}, 1)).toThrow(/Нет миграции сохранения с версии 0/);
  });
});

describe('валидация', () => {
  it('битые поля дают ошибку с путём', () => {
    const g = JSON.parse(JSON.stringify(startGame())) as Record<string, any>;
    g.player.character.name = 42;
    expect(() => validateGameState(g)).toThrow(SaveError);
    expect(() => validateGameState(g)).toThrow(/player\.character\.name.*строка/);
  });

  it('не объект, лишние клетки, неизвестная локация, будущая версия', () => {
    expect(() => validateGameState(null)).toThrow(SaveError);
    const base = () => JSON.parse(JSON.stringify(startGame())) as Record<string, any>;
    const a = base();
    a.world.cells.push(a.world.cells[0]);
    expect(() => validateGameState(a)).toThrow(/world\.cells/);
    const b = base();
    b.currentLocation = 'nowhere';
    expect(() => validateGameState(b)).toThrow(/currentLocation/);
    const c = base();
    c.version = GAME_STATE_VERSION + 1;
    expect(() => validateGameState(c)).toThrow(/более новой версии/);
  });

  it('parseSaveFile: не JSON и не сохранение', async () => {
    await expect(parseSaveFile(new Blob(['abc']))).rejects.toThrow(/не JSON/);
    await expect(parseSaveFile(new Blob(['[1,2]']))).rejects.toThrow(SaveError);
    await expect(parseSaveFile(new Blob(['{"state":{"version":1}}']))).rejects.toThrow(
      /Сохранение повреждено/,
    );
  });
});

describe('IndexedDB: слоты', () => {
  it('saveGame → listSaves → loadGame', async () => {
    const g = richGame();
    const meta = await saveGame(1);
    expect(meta).toMatchObject({ name: 'Ива', level: 1, location: 'Пустошь', day: 2, version: 1 });

    const list = await listSaves();
    expect(list.map((e) => e.slot)).toEqual([1]);
    expect(list[0]?.meta).toEqual(meta);

    const expected = snapshot(g);
    clearGame();
    const loaded = await loadGame(1);
    expect(hasGame()).toBe(true);
    expect(getGame()).toBe(loaded);
    expect(loaded).toEqual(expected);
  });

  it('после загрузки новые uid не совпадают с сохранёнными', async () => {
    richGame();
    await saveGame(2);
    clearGame();
    await loadGame(2);
    const uid = makeUid();
    const all = [
      ...getGame().player.inventory.items.map((s) => s.uid),
      ...(getGame().locations['start']?.containers['c:1:2']?.items ?? []).map((s) => s.uid),
    ];
    expect(all).not.toContain(uid);
    expect(parseInt(uid.slice(1), 36)).toBeGreaterThan(parseInt('9999', 36));
  });

  it('listSaves упорядочен, latestSave — самый свежий', async () => {
    startGame();
    const now = vi.spyOn(Date, 'now');
    now.mockReturnValue(1000);
    await saveGame(3);
    now.mockReturnValue(3000);
    await saveGame('auto');
    now.mockReturnValue(2000);
    await saveGame(1);
    now.mockRestore();
    expect((await listSaves()).map((e) => e.slot)).toEqual(['auto', 1, 3]);
    expect((await latestSave())?.slot).toBe('auto');
    await deleteSave('auto');
    expect((await latestSave())?.slot).toBe(1);
  });

  it('пустой слот и игра без состояния — ошибки', async () => {
    await expect(loadGame(2)).rejects.toThrow(/Слот пуст/);
    await expect(saveGame(1)).rejects.toThrow(/Нет начатой игры/);
  });

  it('сохранение не видит последующих изменений состояния', async () => {
    const g = startGame();
    const p = saveGame(1);
    g.player.character.name = 'Другой';
    await p;
    clearGame();
    expect((await loadGame(1)).player.character.name).toBe('Ива');
  });
});

describe('автосохранение', () => {
  it('пишет в slot:auto', async () => {
    startGame();
    expect(await autosave()).toBe(true);
    expect((await listSaves()).map((e) => e.slot)).toEqual(['auto']);
  });

  it('без игры ничего не делает', async () => {
    expect(await autosave()).toBe(false);
    expect(await listSaves()).toEqual([]);
  });

  it('во время боя откладывается до снятия блокировки', async () => {
    startGame();
    setSaveBlocked('бой');
    expect(await autosave()).toBe(false);
    await expect(saveGame(1)).rejects.toThrow(/бой/);
    expect(await listSaves()).toEqual([]);
    setSaveBlocked(null);
    await vi.waitFor(async () => expect((await listSaves()).map((e) => e.slot)).toEqual(['auto']));
  });

  it('уход в фон вызывает автосохранение', async () => {
    startGame();
    appEvents.emit('background', undefined);
    await vi.waitFor(async () => expect((await listSaves()).map((e) => e.slot)).toEqual(['auto']));
  });
});

describe('экспорт / импорт', () => {
  it('экспорт (gzip) → импорт в другой слот', async () => {
    const g = richGame();
    addItem(g.player.inventory, 'water', 1);
    await saveGame(1);
    const blob = await exportSave(1);
    const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
    expect([head[0], head[1]]).toEqual([0x1f, 0x8b]);

    const meta = await importSave(blob, 3);
    expect(meta.name).toBe('Ива');
    const expected = snapshot(g);
    clearGame();
    expect(await loadGame(3)).toEqual(expected);
  });

  it('импорт голого JSON старой версии мигрирует', async () => {
    const raw = JSON.parse(JSON.stringify(startGame('Старый'))) as Record<string, unknown>;
    delete raw.version;
    delete raw.flags;
    await importSave(new Blob([JSON.stringify(raw)]), 2);
    clearGame();
    const g = await loadGame(2);
    expect(g.version).toBe(GAME_STATE_VERSION);
    expect(g.flags).toEqual({});
    expect(g.player.character.name).toBe('Старый');
  });

  it('битый файл не трогает слот', async () => {
    startGame();
    await saveGame(1);
    await expect(importSave(new Blob([new Uint8Array([0x1f, 0x8b, 1, 2, 3])]), 1)).rejects.toThrow(
      SaveError,
    );
    expect((await listSaves()).map((e) => e.slot)).toEqual([1]);
  });
});

describe('мета и строки слотов', () => {
  it('мета на глобальной карте и строка слота укладывается в ширину', () => {
    const g = startGame('Очень-Длинное-Имя-Персонажа');
    g.currentLocation = undefined;
    const meta = makeMeta(g, new Date(2026, 11, 21, 16, 52).getTime());
    expect(meta.location).toBe('Глобальная карта');
    const line = formatSlotLine(1, meta, 50);
    expect(line.length).toBeLessThanOrEqual(50);
    expect(line).toContain('21.12 16:52');
    expect(formatSlotLine(2, undefined)).toBe('СЛОТ 2 · [ПУСТО]');
    expect(formatSlotLine('auto', meta, 200)).toBe(
      'АВТО · ОЧЕНЬ-ДЛИННОЕ-ИМЯ-ПЕРСОНАЖА · УР.1 · ГЛОБАЛЬНАЯ КАРТА · ДЕНЬ 1 · 21.12 16:52',
    );
  });
});
