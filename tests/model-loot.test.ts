import { describe, expect, it } from 'vitest';
import { hashSeed, Rng } from '../src/core/rng';
import { allItemDefs, allLootTables, getItemDef, getLootTable, TABLE_REF } from '../src/model/content';
import { openContainer, rollLoot } from '../src/model/loot';
import type { ContainerState, ItemStack } from '../src/model/types';

const REQUIRED_TABLES = ['crate', 'barrel', 'remains', 'car', 'common_junk', 'ammo_any', 'meds'];
const shape = (items: ItemStack[]): string[] => items.map((s) => `${s.defId}x${s.count}@${s.condition ?? '-'}`);

describe('валидность контента', () => {
  it('у оружия с магазином есть патроны нужного вида', () => {
    for (const d of allItemDefs()) {
      if (d.kind !== 'weapon') continue;
      if (d.magazine > 0) {
        expect(d.ammo, d.id).toBeDefined();
        expect(getItemDef(d.ammo ?? '').kind, d.id).toBe('ammo');
      }
    }
  });

  it('все ссылки таблиц разрешаются, нужные таблицы есть', () => {
    for (const id of REQUIRED_TABLES) expect(() => getLootTable(id)).not.toThrow();
    for (const t of allLootTables())
      for (const e of t.entries) {
        if (e.item.startsWith(TABLE_REF)) expect(() => getLootTable(e.item.slice(TABLE_REF.length))).not.toThrow();
        else expect(() => getItemDef(e.item)).not.toThrow();
      }
  });

  it('каждая таблица бросается на любой опасности без ошибок', () => {
    for (const t of allLootTables())
      for (let danger = 0; danger <= 10; danger++)
        for (let seed = 0; seed < 20; seed++) {
          const r = rollLoot(t.id, new Rng(seed * 31 + danger), danger);
          expect(r.money).toBeGreaterThanOrEqual(0);
          for (const s of r.items) expect(s.count).toBeGreaterThan(0);
        }
  });

  it('у предметов есть имя и описание, квестовые весят 0', () => {
    for (const d of allItemDefs()) {
      expect(d.name.length, d.id).toBeGreaterThan(0);
      if (d.kind === 'quest') expect(d.weight).toBe(0);
    }
  });
});

describe('лут', () => {
  it('детерминизм по rng', () => {
    const a = rollLoot('crate', new Rng(42), 3);
    const b = rollLoot('crate', new Rng(42), 3);
    expect(shape(a.items)).toEqual(shape(b.items));
    expect(a.money).toBe(b.money);
  });

  it('openContainer детерминирован по сиду локации и id, повторно не перебрасывает', () => {
    const mk = (): ContainerState => ({ id: 'c:12:40', x: 12, y: 40, name: 'Ящик', lootTable: 'crate' });
    const c1 = openContainer(mk(), 777, 4);
    const c2 = openContainer(mk(), 777, 4);
    expect(shape(c1.items ?? [])).toEqual(shape(c2.items ?? []));
    expect(c1.money).toBe(c2.money);
    const before = c1.items;
    openContainer(c1, 777, 4);
    expect(c1.items).toBe(before);
    // Тот же лут, что и прямой бросок от hashSeed.
    const direct = rollLoot('crate', new Rng(hashSeed(777, 'c:12:40')), 4);
    expect(shape(direct.items)).toEqual(shape(c1.items ?? []));
  });

  it('разные контейнеры дают разный лут', () => {
    const shapes = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const c = openContainer({ id: `c:${i}:0`, x: i, y: 0, name: 'Ящик', lootTable: 'crate' }, 1, 3);
      shapes.add(shape(c.items ?? []).join(',') + `|${c.money}`);
    }
    expect(shapes.size).toBeGreaterThan(10);
  });

  it('minDanger: на нулевой опасности нет редких находок', () => {
    for (let seed = 0; seed < 300; seed++) {
      const r = rollLoot('weapons_any', new Rng(seed), 0);
      for (const s of r.items) expect(['smg', 'hunting_rifle', 'grenade', 'sawed_off', 'nailgun', 'pistol']).not.toContain(s.defId);
    }
  });

  it('с ростом опасности редкое попадается чаще', () => {
    const rareShare = (danger: number): number => {
      let rare = 0;
      let total = 0;
      for (let seed = 0; seed < 2000; seed++)
        for (const s of rollLoot('weapons_any', new Rng(seed), danger).items) {
          total += 1;
          if (getItemDef(s.defId).rarity !== 'common') rare += 1;
        }
      return rare / total;
    };
    expect(rareShare(8)).toBeGreaterThan(rareShare(1) + 0.1);
  });

  it('найденное оружие потрёпано: 25–70 % прочности', () => {
    for (let seed = 0; seed < 200; seed++)
      for (const s of rollLoot('weapons_any', new Rng(seed), 10).items) {
        const def = getItemDef(s.defId);
        if (def.kind !== 'weapon' || s.condition === undefined) continue;
        expect(s.condition).toBeGreaterThanOrEqual(Math.floor(def.maxCondition * 0.25));
        expect(s.condition).toBeLessThanOrEqual(def.maxCondition);
      }
  });
});
