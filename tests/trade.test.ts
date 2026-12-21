import { beforeEach, describe, expect, it } from 'vitest';
import { newCharacter } from '../src/model/character';
import { getItemDef } from '../src/model/content';
import { clearGame, newGame } from '../src/model/game';
import { addItem, emptyInventory, syncUidCounter } from '../src/model/inventory';
import { startingKit } from '../src/model/session';
import { getNpcDef } from '../src/npcs/content';
import {
  buyMultiplier,
  buyPrice,
  conditionFactor,
  sellMultiplier,
  sellPrice,
  tradeAdvantage,
  tradeRefused,
  type PriceContext,
} from '../src/npcs/prices';
import { executeDeal, loadShop, nextQty, rollShop, shopFlag, summarizeDeal, type Selection, type ShopState } from '../src/npcs/shop';

const base: PriceContext = { barter: 0, cha: 5, rep: 0 };

describe('trade: цены', () => {
  it('нейтральный игрок: покупка ×1.6, продажа ×0.4', () => {
    expect(tradeAdvantage(base)).toBe(0);
    expect(buyMultiplier(base)).toBeCloseTo(1.6);
    expect(sellMultiplier(base)).toBeCloseTo(0.4);
  });

  it('Торговля, Харизма и репутация улучшают обе цены', () => {
    const def = getItemDef('pistol');
    const s = { condition: def.kind === 'weapon' ? def.maxCondition : undefined };
    const better = [{ ...base, barter: 60 }, { ...base, cha: 9 }, { ...base, rep: 80 }];
    for (const ctx of better) {
      expect(buyPrice(def, s, ctx)).toBeLessThan(buyPrice(def, s, base));
      expect(sellPrice(def, s, ctx)).toBeGreaterThan(sellPrice(def, s, base));
    }
  });

  it('плохая репутация и низкая Харизма — дороже; −50 — отказ торговать', () => {
    const def = getItemDef('stim');
    expect(buyPrice(def, {}, { ...base, rep: -40, cha: 2 })).toBeGreaterThan(buyPrice(def, {}, base));
    expect(tradeRefused(-49)).toBe(false);
    expect(tradeRefused(-50)).toBe(true);
  });

  it('покупка всегда не дешевле продажи, даже на максимуме преимущества', () => {
    const top: PriceContext = { barter: 150, cha: 10, rep: 100 };
    expect(tradeAdvantage(top)).toBe(1);
    for (const id of ['ammo_scrap', 'stim', 'pistol', 'leather_armor', 'wires']) {
      const def = getItemDef(id);
      for (const ctx of [base, top, { barter: 0, cha: 1, rep: -100 }]) {
        expect(buyPrice(def, {}, ctx)).toBeGreaterThanOrEqual(sellPrice(def, {}, ctx));
        expect(buyPrice(def, {}, ctx)).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('износ снижает цену оружия, но не расходников', () => {
    const gun = getItemDef('pistol');
    if (gun.kind !== 'weapon') throw new Error('pistol — не оружие');
    expect(conditionFactor(gun, { condition: gun.maxCondition })).toBe(1);
    expect(conditionFactor(gun, { condition: 0 })).toBeCloseTo(0.2);
    expect(buyPrice(gun, { condition: gun.maxCondition / 2 }, base)).toBeLessThan(buyPrice(gun, { condition: gun.maxCondition }, base));
    expect(conditionFactor(getItemDef('stim'), { condition: 1 })).toBe(1);
  });

  it('квестовые предметы не продаются', () => {
    const quest = getItemDef('garage_key');
    expect(quest.kind).toBe('quest');
    expect(sellPrice(quest, {}, base)).toBe(0);
  });
});

describe('trade: ассортимент на день', () => {
  beforeEach(() => {
    clearGame();
    syncUidCounter([]);
  });

  it('один и тот же день и сид — тот же товар; другой день — другой', () => {
    const jay = getNpcDef('trader_jay');
    const a = rollShop(jay, 7, 1);
    const b = rollShop(jay, 7, 1);
    const ids = (s: ShopState) => s.items.map((i) => `${i.defId}×${i.count}`);
    expect(ids(a)).toEqual(ids(b));
    expect(a.items.length).toBeGreaterThan(0);
    expect(a.money).toBeGreaterThanOrEqual(jay.trader!.money);
    const days = [2, 3, 4, 5].map((d) => ids(rollShop(jay, 7, d)).join());
    expect(days.some((d) => d !== ids(a).join())).toBe(true);
  });

  it('хранится во флагах shop:<npcId>, завоз раз в день', () => {
    const c = newCharacter('Тест');
    const g = newGame({ character: c, inventory: startingKit(c) }, 11);
    const jay = getNpcDef('trader_jay');
    const s1 = loadShop(g, jay);
    expect(typeof g.flags[shopFlag('trader_jay')]).toBe('string');
    s1.money = 5;
    s1.items.length = 0;
    g.flags[shopFlag('trader_jay')] = JSON.stringify(s1);
    expect(loadShop(g, jay).money).toBe(5);
    g.time.day += 1;
    const s2 = loadShop(g, jay);
    expect(s2.day).toBe(g.time.day);
    expect(s2.items.length).toBeGreaterThan(0);
  });
});

describe('trade: сделка', () => {
  beforeEach(() => syncUidCounter([]));

  function setup() {
    const shop: ShopState = { day: 1, items: [], money: 100 };
    const stockInv = emptyInventory();
    addItem(stockInv, 'stim', 3);
    addItem(stockInv, 'pistol', 1);
    shop.items = stockInv.items;
    const inv = emptyInventory();
    inv.money = 500;
    addItem(inv, 'wires', 4);
    addItem(inv, 'garage_key', 1);
    return { shop, inv };
  }

  it('баланс: покупка минус продажа; жетоны переходят по балансу', () => {
    const { shop, inv } = setup();
    const stim = shop.items.find((s) => s.defId === 'stim')!;
    const wires = inv.items.find((s) => s.defId === 'wires')!;
    const buy: Selection = new Map([[stim.uid, 3]]);
    const sell: Selection = new Map([[wires.uid, 4]]);
    const sum = summarizeDeal(shop, inv, buy, sell, base);
    expect(sum.buyTotal).toBe(buyPrice(getItemDef('stim'), stim, base) * 3);
    expect(sum.sellTotal).toBe(sellPrice(getItemDef('wires'), wires, base) * 4);
    expect(sum.balance).toBe(sum.buyTotal - sum.sellTotal);
    const before = inv.money + shop.money;
    const done = executeDeal(shop, inv, buy, sell, base);
    expect(done).not.toBeNull();
    expect(inv.items.find((s) => s.defId === 'stim')?.count).toBe(3);
    expect(inv.items.some((s) => s.defId === 'wires')).toBe(false);
    expect(shop.items.find((s) => s.defId === 'wires')?.count).toBe(4);
    expect(shop.items.some((s) => s.defId === 'stim')).toBe(false);
    expect(inv.money + shop.money).toBe(before);
  });

  it('не хватает жетонов у игрока или торговца — сделки нет, ничего не меняется', () => {
    const { shop, inv } = setup();
    const pistol = shop.items.find((s) => s.defId === 'pistol')!;
    inv.money = 0;
    const buy: Selection = new Map([[pistol.uid, 1]]);
    expect(summarizeDeal(shop, inv, buy, new Map(), base).blocked).toBe('playerMoney');
    expect(executeDeal(shop, inv, buy, new Map(), base)).toBeNull();
    expect(shop.items).toContain(pistol);

    shop.money = 0;
    const wires = inv.items.find((s) => s.defId === 'wires')!;
    expect(summarizeDeal(shop, inv, new Map(), new Map([[wires.uid, 4]]), base).blocked).toBe('traderMoney');
    expect(summarizeDeal(shop, inv, new Map(), new Map(), base).blocked).toBe('empty');
  });

  it('квестовый предмет в продаже не уходит торговцу', () => {
    const { shop, inv } = setup();
    const key = inv.items.find((s) => s.defId === 'garage_key')!;
    executeDeal(shop, inv, new Map(), new Map([[key.uid, 1]]), base);
    expect(inv.items).toContain(key);
    expect(shop.items.some((s) => s.defId === 'garage_key')).toBe(false);
  });
});

describe('trade: количество по тапу', () => {
  it('1 → половина → все → снять; одиночный — вкл/выкл', () => {
    const seq = (total: number) => {
      const out: number[] = [];
      let n = 0;
      do {
        n = nextQty(n, total);
        out.push(n);
      } while (n !== 0 && out.length < 10);
      return out;
    };
    expect(seq(10)).toEqual([1, 5, 10, 0]);
    expect(seq(2)).toEqual([1, 2, 0]);
    expect(seq(1)).toEqual([1, 0]);
  });

  it('частичная покупка стопки: у торговца остаётся остаток', () => {
    syncUidCounter([]);
    const stock = emptyInventory();
    addItem(stock, 'stim', 5);
    const shop: ShopState = { day: 1, items: stock.items, money: 0 };
    const inv = emptyInventory();
    inv.money = 1000;
    const stim = shop.items[0]!;
    executeDeal(shop, inv, new Map([[stim.uid, 2]]), new Map(), base);
    expect(inv.items.find((s) => s.defId === 'stim')?.count).toBe(2);
    expect(shop.items[0]?.count).toBe(3);
  });
});
