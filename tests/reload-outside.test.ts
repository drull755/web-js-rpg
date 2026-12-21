import { describe, expect, it } from 'vitest';
import { getItemDef, isWeapon } from '../src/model/content';
import { activeWeapon, addItem, countItem, equip, emptyInventory, reloadBlocker, reloadOutOfCombat } from '../src/model/inventory';

describe('перезарядка вне боя', () => {
  it('дозаряжает магазин из инвентаря без ОД, потом «магазин полон»', () => {
    const inv = emptyInventory();
    const gun = addItem(inv, 'pistol', 1)!;
    equip(inv, gun.uid, 'weapon1');
    inv.activeWeapon = 'weapon1';
    const def = getItemDef('pistol');
    if (!isWeapon(def) || !def.ammo) throw new Error('нет патронов у оружия');
    const w = activeWeapon(inv)!;
    w.loaded = 0;
    expect(reloadBlocker(inv, w)).toBe('combat.err.noAmmo');
    addItem(inv, def.ammo, def.magazine + 3);
    reloadOutOfCombat(inv);
    expect(w.loaded).toBe(def.magazine);
    expect(countItem(inv, def.ammo)).toBe(3);
    expect(reloadBlocker(inv, w)).toBe('combat.err.magFull');
  });
});
