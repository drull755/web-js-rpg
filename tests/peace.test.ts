import { beforeEach, describe, expect, it } from 'vitest';
import { newCharacter } from '../src/model/character';
import { addRep, clearGame, getFlag, getGame, getRep, newGame, setFlag } from '../src/model/game';
import { emptyInventory } from '../src/model/inventory';
import { allNpcDefs } from '../src/npcs/content';
import { canAffordPeace, makePeace, PEACE_PRICE, PEACE_REP, peaceOffered } from '../src/npcs/peace';
import { tradeRefused } from '../src/npcs/prices';

describe('мировая с Ржавыми', () => {
  beforeEach(() => {
    clearGame();
    newGame({ character: newCharacter('Т'), inventory: emptyInventory() }, 1);
    getGame().player.inventory.money = PEACE_PRICE + 5;
  });

  it('за 300 жетонов торговля открывается, вражда снята', () => {
    addRep('rust', -80);
    setFlag('ch3_rust_hostile', true);
    setFlag('ch3_toll_fight', true);
    expect(peaceOffered('rust')).toBe(true);
    expect(makePeace('rust')).toBe(true);
    expect(getGame().player.inventory.money).toBe(5);
    expect(getRep('rust')).toBe(PEACE_REP);
    expect(tradeRefused(getRep('rust'))).toBe(false);
    expect(getFlag('ch3_rust_hostile')).toBe(false);
    expect(getFlag('ch3_toll_fight')).toBe(false);
  });

  it('без ссоры, без денег и у других фракций — нельзя, деньги целы', () => {
    expect(makePeace('rust')).toBe(false);
    addRep('voice', -80);
    expect(makePeace('voice')).toBe(false);
    expect(getGame().player.inventory.money).toBe(PEACE_PRICE + 5);
    addRep('rust', -50);
    getGame().player.inventory.money = PEACE_PRICE - 1;
    expect(canAffordPeace()).toBe(false);
    expect(makePeace('rust')).toBe(false);
    expect(getGame().player.inventory.money).toBe(PEACE_PRICE - 1);
    expect(getRep('rust')).toBe(-50);
  });

  it('бой у Шлагбаума уже был — след о нём остаётся', () => {
    addRep('rust', -60);
    setFlag('ch3_toll_fight', true);
    setFlag('ch3_toll_cleared', true);
    makePeace('rust');
    expect(getFlag('ch3_toll_fight')).toBe(true);
  });

  it('торговцы Ржавых есть и вне Крюка', () => {
    expect(allNpcDefs().filter((n) => n.trader && n.faction === 'rust').map((n) => n.id)).toEqual(expect.arrayContaining(['road_trader', 'trader_jay']));
  });
});
