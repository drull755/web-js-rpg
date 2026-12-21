import { beforeEach, describe, expect, it } from 'vitest';
import {
  addXp,
  creationPointsLeft,
  derivedStats,
  effectiveAttributes,
  investSkillPoint,
  newCharacter,
  skillBase,
  skillValue,
  validateCreation,
  xpForLevel,
} from '../src/model/character';
import { allItemDefs, allTraits, getItemDef } from '../src/model/content';
import {
  activeWeapon,
  addItem,
  canEquip,
  countItem,
  dropToContainer,
  emptyInventory,
  equip,
  equippedItem,
  isOverloaded,
  overloadState,
  removeItem,
  syncUidCounter,
  totalWeight,
  transfer,
  unequip,
  useConsumable,
} from '../src/model/inventory';
import { clearPlayer, getPlayer, hasPlayer, notifyPlayerChanged, playerEvents, setPlayer, startingKit } from '../src/model/session';
import type { Character, ContainerState } from '../src/model/types';

function validChar(): Character {
  const c = newCharacter('Тест');
  c.attributes.str = 7;
  c.attributes.per = 8;
  c.tagSkills = ['lightGuns', 'medicine', 'lockpick'];
  return c;
}

beforeEach(() => syncUidCounter([]));

describe('персонаж: атрибуты и производные', () => {
  it('новый персонаж — по 5 в атрибутах, полное здоровье', () => {
    const c = newCharacter('Аня');
    expect(Object.values(c.attributes)).toEqual([5, 5, 5, 5, 5, 5]);
    expect(c.level).toBe(1);
    expect(c.hp).toBe(derivedStats(c).maxHp);
  });

  it('формулы spec 5.2 на атрибутах по 5', () => {
    const d = derivedStats(newCharacter('x'));
    expect(d).toEqual({ maxHp: 35, ap: 7, carryWeight: 70, initiative: 10, critChance: 7, skillPointsPerLevel: 16 });
  });

  it('формулы на произвольных атрибутах', () => {
    const c = newCharacter('x');
    c.attributes = { str: 8, agi: 9, end: 3, per: 6, int: 2, cha: 1 };
    expect(derivedStats(c)).toEqual({ maxHp: 34, ap: 9, carryWeight: 100, initiative: 15, critChance: 10, skillPointsPerLevel: 10 });
  });

  it('модификаторы черт и кламп атрибутов 1..10', () => {
    const c = newCharacter('x');
    c.attributes.int = 10;
    c.attributes.str = 1;
    c.traits = ['bookworm']; // +1 Инт, −1 Сила
    const a = effectiveAttributes(c);
    expect(a.int).toBe(10);
    expect(a.str).toBe(1);
    c.traits = ['pack_mule']; // +25 кг, −1 ОД
    expect(derivedStats(c).carryWeight).toBe(20 + 10 + 25);
    expect(derivedStats(c).ap).toBe(6);
  });
});

describe('навыки', () => {
  it('база по spec 5.3', () => {
    const c = newCharacter('x');
    c.attributes = { str: 6, agi: 7, end: 4, per: 8, int: 3, cha: 2 };
    expect(skillBase(c, 'lightGuns')).toBe(33);
    expect(skillBase(c, 'heavyGuns')).toBe(28);
    expect(skillBase(c, 'improvised')).toBe(20);
    expect(skillBase(c, 'melee')).toBe(36);
    expect(skillBase(c, 'explosives')).toBe(30);
    expect(skillBase(c, 'medicine')).toBe(19);
    expect(skillBase(c, 'lockpick')).toBe(35);
    expect(skillBase(c, 'electronics')).toBe(9);
    expect(skillBase(c, 'repair')).toBe(18);
    expect(skillBase(c, 'stealth')).toBe(26);
    expect(skillBase(c, 'speech')).toBe(13);
    expect(skillBase(c, 'barter')).toBe(9);
    expect(skillBase(c, 'survival')).toBe(24);
  });

  it('профильный: +20 и ×2 за очко', () => {
    const c = newCharacter('x');
    c.tagSkills = ['lockpick'];
    c.unspentSkillPoints = 4;
    expect(skillValue(c, 'lockpick')).toBe(25 + 20);
    expect(investSkillPoint(c, 'lockpick')).toBe(true);
    expect(investSkillPoint(c, 'stealth')).toBe(true);
    expect(skillValue(c, 'lockpick')).toBe(25 + 20 + 2);
    expect(skillValue(c, 'stealth')).toBe(20 + 1);
    expect(c.unspentSkillPoints).toBe(2);
  });

  it('модификатор черты к навыку и кламп 0..150', () => {
    const c = newCharacter('x');
    c.traits = ['heavy_hand'];
    expect(skillValue(c, 'melee')).toBe(30 + 15);
    c.skillInvested.melee = 500;
    expect(skillValue(c, 'melee')).toBe(150);
    c.attributes.cha = 1;
    c.traits = ['wasteland_born']; // −10 красноречия
    expect(skillValue(c, 'speech')).toBe(0);
  });

  it('вложение очков: нет очков или навык ≥ 100 — отказ', () => {
    const c = newCharacter('x');
    expect(investSkillPoint(c, 'melee')).toBe(false);
    c.unspentSkillPoints = 1;
    c.skillInvested.melee = 70; // 30 + 70 = 100
    expect(investSkillPoint(c, 'melee')).toBe(false);
    expect(c.unspentSkillPoints).toBe(1);
  });
});

describe('уровни', () => {
  it('кривая опыта', () => {
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(2)).toBe(500);
    expect(xpForLevel(3)).toBe(1500);
    expect(xpForLevel(5)).toBe(5000);
  });

  it('addXp даёт уровни, очки и HP', () => {
    const c = newCharacter('x');
    expect(addXp(c, 499).levelsGained).toBe(0);
    const r = addXp(c, 1001); // 1500 → уровень 3
    expect(r.levelsGained).toBe(2);
    expect(c.level).toBe(3);
    expect(c.unspentSkillPoints).toBe(32);
    expect(c.hp).toBe(35 + 2 * 5);
    expect(derivedStats(c).maxHp).toBe(45);
  });
});

describe('создание персонажа', () => {
  it('корректный персонаж проходит', () => {
    expect(validateCreation(validChar())).toEqual([]);
  });

  it('пул атрибутов, профильные навыки, черты', () => {
    const c = validChar();
    c.attributes.cha = 6;
    expect(creationPointsLeft(c)).toBe(-1);
    expect(validateCreation(c).join()).toMatch(/лишних/);
    c.attributes.cha = 4; // понижение ниже 5 возвращает очко в пул
    expect(creationPointsLeft(c)).toBe(1);
    expect(validateCreation(c).join()).toMatch(/нераспредел/);
    c.attributes.agi = 6;
    expect(validateCreation(c)).toEqual([]);
    const d = validChar();
    d.tagSkills = ['melee', 'melee', 'speech'];
    expect(validateCreation(d).join()).toMatch(/повторяются/);
    d.tagSkills = ['melee'];
    expect(validateCreation(d).join()).toMatch(/3 профильных/);
    const t = validChar();
    t.traits = ['jumpy', 'bookworm', 'tinkerer'];
    expect(validateCreation(t).join()).toMatch(/не больше 2/);
    t.traits = ['nope'];
    expect(validateCreation(t).join()).toMatch(/Неизвестная черта/);
  });
});

describe('инвентарь', () => {
  it('стопки и вес', () => {
    const inv = emptyInventory();
    const a = addItem(inv, 'ammo_9mm', 10);
    const b = addItem(inv, 'ammo_9mm', 5);
    expect(a).toBe(b);
    expect(a.count).toBe(15);
    addItem(inv, 'knife', 2);
    expect(inv.items.filter((s) => s.defId === 'knife')).toHaveLength(2);
    expect(new Set(inv.items.map((s) => s.uid)).size).toBe(inv.items.length);
    expect(totalWeight(inv)).toBeCloseTo(15 * 0.01 + 2 * 0.5);
  });

  it('removeItem: частично и целиком, снимает экипировку', () => {
    const inv = emptyInventory();
    const s = addItem(inv, 'stim', 3);
    equip(inv, s.uid, 'belt1');
    const part = removeItem(inv, s.uid, 1);
    expect(part?.count).toBe(1);
    expect(part?.uid).not.toBe(s.uid);
    expect(countItem(inv, 'stim')).toBe(2);
    removeItem(inv, s.uid);
    expect(countItem(inv, 'stim')).toBe(0);
    expect(inv.equipped.belt1).toBeUndefined();
    expect(removeItem(inv, 'nope')).toBeNull();
  });

  it('перегруз', () => {
    const c = newCharacter('x'); // лимит 70 кг
    const inv = emptyInventory();
    addItem(inv, 'scrap_metal', 35);
    expect(isOverloaded(c, inv)).toBe(false);
    expect(derivedStats(c, inv).ap).toBe(7);
    addItem(inv, 'scrap_metal', 1);
    expect(isOverloaded(c, inv)).toBe(true);
    expect(overloadState(c, inv)).toBe('over');
    expect(derivedStats(c, inv).ap).toBe(5);
    addItem(inv, 'scrap_metal', 20);
    expect(overloadState(c, inv)).toBe('immobile');
  });

  it('экипировка: слоты и требование Силы', () => {
    const c = newCharacter('x');
    const inv = emptyInventory();
    const knife = addItem(inv, 'knife');
    const mask = addItem(inv, 'gas_mask');
    const stim = addItem(inv, 'stim');
    expect(canEquip(c, inv, knife.uid, 'weapon1')).toBeNull();
    expect(canEquip(c, inv, knife.uid, 'body')).toMatch(/не броня/);
    expect(canEquip(c, inv, mask.uid, 'head')).toBeNull();
    expect(canEquip(c, inv, mask.uid, 'body')).toMatch(/голову/);
    expect(canEquip(c, inv, stim.uid, 'belt2')).toBeNull();
    expect(canEquip(c, inv, knife.uid, 'belt2')).toMatch(/пояс/);
    const plate = addItem(inv, 'sign_plate');
    expect(canEquip(c, inv, plate.uid, 'body')).toBeNull();

    const rifle = addItem(inv, 'hunting_rifle'); // Сила 5
    c.attributes.str = 4;
    expect(canEquip(c, inv, rifle.uid, 'weapon1')).toMatch(/Сила 5/);
    c.attributes.str = 5;
    expect(canEquip(c, inv, rifle.uid, 'weapon1')).toBeNull();
    c.traits = ['bookworm']; // −1 Сила
    expect(canEquip(c, inv, rifle.uid, 'weapon1')).toMatch(/Сила/);
  });

  it('двуручное: не больше одного в оружейных слотах', () => {
    const c = newCharacter('x');
    const inv = emptyInventory();
    const rifle = addItem(inv, 'hunting_rifle');
    const bat = addItem(inv, 'nail_bat');
    const pistol = addItem(inv, 'pistol');
    equip(inv, rifle.uid, 'weapon1');
    expect(canEquip(c, inv, bat.uid, 'weapon2')).toMatch(/двуручн/);
    expect(canEquip(c, inv, pistol.uid, 'weapon2')).toBeNull();
    // Переложить ту же винтовку в другой слот можно.
    expect(canEquip(c, inv, rifle.uid, 'weapon2')).toBeNull();
    equip(inv, rifle.uid, 'weapon2');
    expect(inv.equipped.weapon1).toBeUndefined();
    expect(equippedItem(inv, 'weapon2')?.uid).toBe(rifle.uid);
    inv.activeWeapon = 'weapon2';
    expect(activeWeapon(inv)?.defId).toBe('hunting_rifle');
    unequip(inv, 'weapon2');
    expect(activeWeapon(inv)).toBeUndefined();
  });

  it('расходники лечат до максимума и тратятся', () => {
    const c = newCharacter('x');
    c.hp = 20;
    const inv = emptyInventory();
    const s = addItem(inv, 'stim', 2);
    const log = useConsumable(c, inv, s.uid);
    expect(c.hp).toBe(35);
    expect(log[0]).toMatch(/Стимулятор/);
    expect(countItem(inv, 'stim')).toBe(1);
    const k = addItem(inv, 'knife');
    expect(useConsumable(c, inv, k.uid)[0]).toMatch(/нельзя/);
  });

  it('обмен с контейнером', () => {
    const inv = emptyInventory();
    const box: ContainerState = { id: 'c:1:1', x: 1, y: 1, name: 'Ящик', lootTable: 'crate', items: [], money: 0 };
    const ammo = addItem(inv, 'ammo_9mm', 10);
    expect(dropToContainer(inv, box, ammo.uid, 4)).toBe(true);
    expect(countItem(inv, 'ammo_9mm')).toBe(6);
    expect(box.items?.[0]?.count).toBe(4);
    const boxUid = box.items?.[0]?.uid ?? '';
    expect(transfer(box.items ?? [], inv, boxUid)).toBe(true);
    expect(countItem(inv, 'ammo_9mm')).toBe(10);
    expect(inv.items.filter((s) => s.defId === 'ammo_9mm')).toHaveLength(1);
    expect(box.items).toHaveLength(0);
    const key = addItem(inv, 'garage_key');
    expect(dropToContainer(inv, box, key.uid)).toBe(false);
  });
});

describe('сессия и стартовый набор', () => {
  it('стартовый набор: нож, самопал с патронами, 2 стимулятора, вода', () => {
    const c = validChar();
    const inv = startingKit(c);
    expect(inv.money).toBeGreaterThan(0);
    expect(countItem(inv, 'knife')).toBe(1);
    expect(countItem(inv, 'zip_gun')).toBe(1);
    expect(countItem(inv, 'ammo_scrap')).toBeGreaterThan(0);
    expect(countItem(inv, 'stim')).toBe(2);
    expect(countItem(inv, 'water')).toBeGreaterThan(0);
    expect(countItem(inv, 'ammo_9mm')).toBeGreaterThan(0); // lightGuns
    expect(countItem(inv, 'bandage')).toBeGreaterThan(0); // medicine
    expect(activeWeapon(inv)?.defId).toBe('zip_gun');
    expect(isOverloaded(c, inv)).toBe(false);
    for (const slot of Object.keys(inv.equipped) as (keyof typeof inv.equipped)[]) {
      expect(canEquip(c, inv, inv.equipped[slot] ?? '', slot)).toBeNull();
    }
  });

  it('стартовый набор собирается для любого профильного навыка', () => {
    for (const skill of ['melee', 'explosives', 'barter', 'repair', 'electronics', 'lockpick', 'stealth', 'survival', 'heavyGuns'] as const) {
      const c = validChar();
      c.tagSkills = [skill];
      expect(() => startingKit(c)).not.toThrow();
    }
  });

  it('getPlayer / setPlayer / события', () => {
    clearPlayer();
    expect(hasPlayer()).toBe(false);
    expect(() => getPlayer()).toThrow();
    let calls = 0;
    const off = playerEvents.on('changed', () => calls++);
    const c = validChar();
    setPlayer({ character: c, inventory: startingKit(c) });
    notifyPlayerChanged();
    off();
    expect(hasPlayer()).toBe(true);
    expect(getPlayer().character.name).toBe('Тест');
    expect(calls).toBe(2);
    clearPlayer();
  });
});

describe('контент', () => {
  it('объём контента', () => {
    expect(allItemDefs().length).toBeGreaterThanOrEqual(30);
    expect(allTraits()).toHaveLength(8);
    for (const t of allTraits()) {
      expect(t.modifiers.some((m) => m.add > 0)).toBe(true);
      expect(t.modifiers.some((m) => m.add < 0)).toBe(true);
    }
  });

  it('getItemDef бросает на неизвестный id', () => {
    expect(() => getItemDef('no_such_item')).toThrow(/no_such_item/);
  });
});
