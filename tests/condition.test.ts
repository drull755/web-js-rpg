/** Износ и ремонт снаряжения (src/model/condition.ts) и его действие в бою. */
import { beforeEach, describe, expect, it } from 'vitest';
import { newCharacter } from '../src/model/character';
import { REPAIR_MATERIALS, repairMaterial, masterList, masterPrice, MASTER_RATE, repairByMaster, repairCap, repairItem, repairPlan, wearable, wearDown, wearTier, wornGear } from '../src/model/condition';
import { allItemDefs, getItemDef, getLootTable } from '../src/model/content';
import { addItem, countItem, emptyInventory, equip, equippedFirst, unequip } from '../src/model/inventory';
import type { ItemStack } from '../src/model/types';
import { sellPrice } from '../src/npcs/prices';
import { rollShop } from '../src/npcs/shop';
import { allNpcDefs } from '../src/npcs/content';
import { armorFor, attackOf } from '../src/rules/combat/rules';
import type { Combatant } from '../src/rules/combat/types';

const RIFLE = 'ch3_battle_rifle';
const PLATE = 'ch3_scrap_plate';
let inv: ReturnType<typeof emptyInventory>;
let rifle: ItemStack;
let plate: ItemStack;
const max = (s: ItemStack): number => wearable(s)!.maxCondition;
const me = (): Combatant => ({ character: newCharacter('Тест'), inventory: inv, faction: 'player' }) as unknown as Combatant;

beforeEach(() => {
  inv = emptyInventory();
  rifle = addItem(inv, RIFLE, 1, { loaded: 5 });
  plate = addItem(inv, PLATE, 1);
  equip(inv, rifle.uid, 'weapon1');
  equip(inv, plate.uid, 'body');
  inv.activeWeapon = 'weapon1';
});

describe('износ', () => {
  it('степени: штраф только ниже половины, сообщение — при переходе', () => {
    rifle.condition = max(rifle) * 0.5 + 0.25;
    expect(wearDown(rifle, 0.25)).toBeNull();
    expect(wearTier(rifle)).toBe('good');
    expect(wearDown(rifle, 0.25)).toBe('worn');
    expect(wearDown(rifle, 0.25)).toBeNull();
    expect(wearDown(rifle, 1000)).toBe('bad');
    expect(rifle.condition).toBe(0);
  });

  it('изношенное — только из надетого; надетое в списке сверху, прочее не переставлено', () => {
    expect(wornGear(inv)).toEqual([]);
    const spare = addItem(inv, 'pistol', 1);
    spare.condition = 1; // лежит в рюкзаке — не считается
    expect(wornGear(inv)).toEqual([]);
    plate.condition = max(plate) * 0.49;
    rifle.condition = max(rifle) * 0.5;
    expect(wornGear(inv)).toEqual([plate]);
    rifle.condition -= 1;
    expect(wornGear(inv)).toEqual([rifle, plate]);
    const bag = [spare, addItem(inv, 'gears', 2), plate, rifle];
    expect(equippedFirst(inv, bag).map((s) => s.defId)).toEqual([RIFLE, PLATE, 'pistol', 'gears']);
    unequip(inv, 'body');
    expect(wornGear(inv)).toEqual([rifle]);
  });

  it('гранаты и прочее одноразовое не изнашиваются', () => {
    const g = addItem(inv, 'ch3_dynamite', 1);
    expect(wearable(g)).toBeNull();
    expect(wearDown(g, 5)).toBeNull();
    expect(repairPlan(inv, g, 100)).toBeNull();
  });

  it('оружие: урон и осечки; холодное не даёт осечек', () => {
    expect(attackOf(me())?.wear).toBeUndefined();
    rifle.condition = max(rifle) * 0.4;
    expect(attackOf(me())?.wear).toEqual({ damage: 0.9, misfire: 0.03 });
    rifle.condition = 0;
    expect(attackOf(me())?.wear).toEqual({ damage: 0.75, misfire: 0.08 });
    const sledge = addItem(inv, 'ch3_sledge', 1);
    sledge.condition = 1;
    equip(inv, sledge.uid, 'weapon1');
    expect(attackOf(me())?.wear).toEqual({ damage: 0.75, misfire: 0 });
  });

  it('броня: защита слабеет ступенями', () => {
    const full = armorFor(me(), 'torso', 'normal');
    plate.condition = max(plate) * 0.4;
    const worn = armorFor(me(), 'torso', 'normal');
    expect(worn.threshold).toBeCloseTo(full.threshold * 0.85);
    expect(worn.resist).toBeCloseTo(full.resist * 0.85);
    plate.condition = 0;
    expect(armorFor(me(), 'torso', 'normal').threshold).toBeCloseTo(full.threshold * 0.65);
  });
});

describe('ремонт', () => {
  it('своими руками: предел по навыку, расход металлолома', () => {
    rifle.condition = 51;
    expect(repairPlan(inv, rifle, 22)?.blocked).toBe('inv.repair.noMaterial');
    addItem(inv, 'scrap_metal', 20);
    expect(repairPlan(inv, rifle, 22)?.blocked).toBe('inv.repair.noMaterial'); // для ружья нужны шестерёнки
    addItem(inv, 'gears', 20);
    const done = repairItem(inv, rifle, 22)!;
    expect(rifle.condition).toBe(Math.floor(max(rifle) * repairCap(22)));
    expect(countItem(inv, 'gears')).toBe(20 - done.units);
    expect(countItem(inv, 'scrap_metal')).toBe(20);
    expect(repairPlan(inv, rifle, 22)?.blocked).toBe('inv.repair.skill');
    repairItem(inv, rifle, 100);
    expect(rifle.condition).toBe(max(rifle));
    expect(repairPlan(inv, rifle, 100)?.blocked).toBe('inv.repair.full');
  });

  it('сырьё зависит от вещи, и для каждого вида есть что чинить', () => {
    const by = (id: string) => repairMaterial(wearable({ defId: id })!);
    expect(['ch3_battle_rifle', 'zip_gun', 'ch3_sledge', 'ch3_scrap_plate', 'leather_armor', 'gas_mask', 'ch6_arc_pistol', 'ch2_static_baton'].map(by)).toEqual([
      'gears', 'gears', 'scrap_metal', 'scrap_metal', 'duct_tape', 'duct_tape', 'wires', 'wires',
    ]);
    const used = new Set(allItemDefs().flatMap((d) => wearable({ defId: d.id }) ?? []).map(repairMaterial));
    expect([...used].sort()).toEqual([...REPAIR_MATERIALS].sort());
  });

  it('сырьё есть в ящиках каждой главы и у каждого мастера', () => {
    for (let n = 2; n <= 10; n++) for (const m of REPAIR_MATERIALS) expect(getLootTable(`ch${n}_crate`).entries.some((e) => e.item === m), `ch${n} ${m}`).toBe(true);
    for (const n of allNpcDefs().filter((x) => x.trader?.repair)) {
      const ids = rollShop(n, 1, 3).items.map((s) => s.defId);
      for (const m of REPAIR_MATERIALS) expect(ids, n.id).toContain(m);
    }
  });

  it('у мастера: до 100 % за деньги, без денег — никак', () => {
    rifle.condition = 51;
    expect(masterList(inv).map((s) => s.uid)).toEqual([rifle.uid]);
    const price = masterPrice(rifle);
    inv.money = price - 1;
    expect(repairByMaster(inv, new Set([rifle.uid]))).toBeNull();
    inv.money = price + 7;
    expect(repairByMaster(inv, new Set([rifle.uid]))).toBe(price);
    expect(inv.money).toBe(7);
    expect(rifle.condition).toBe(max(rifle));
    expect(masterList(inv)).toEqual([]);
  });

  it('чинить у мастера на продажу невыгодно даже лучшему торговцу', () => {
    const best = { barter: 100, cha: 10, rep: 100, bonus: 1 };
    for (const def of allItemDefs()) {
      const s = { uid: 'x', defId: def.id, count: 1, condition: 1 } as ItemStack;
      if (!wearable(s)) continue;
      const gain = sellPrice(def, { condition: max(s) }, best) - sellPrice(def, s, best);
      expect(gain, def.id).toBeLessThanOrEqual(masterPrice(s) + 1);
    }
    expect(MASTER_RATE).toBeGreaterThan(0.52);
  });

  it('мастера есть в главах и все они торговцы', () => {
    const m = allNpcDefs().filter((n) => n.trader?.repair);
    expect(m.length).toBeGreaterThanOrEqual(8);
    expect(getItemDef('scrap_metal').kind).not.toBe('quest');
  });
});
