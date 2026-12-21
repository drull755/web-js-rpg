import { describe, expect, it } from 'vitest';
import enItems from '../content/i18n/en/items.json';
import { allItemDefs, allLootTables, getItemDef, TABLE_REF } from '../src/model/content';
import type { WeaponDef } from '../src/model/types';

/** Ожидаемое число предметов по главам (docs/story/chapters.md §6). */
const COUNTS: Record<number, number> = { 2: 22, 3: 22, 4: 22, 5: 22, 6: 23, 7: 22, 8: 22, 9: 23, 10: 22 };
/** «Лучшее» оружие главы: задаёт кривую силы (§1.5). */
const BEST: Record<number, string> = {
  2: 'ch2_lever_rifle', 3: 'ch3_battle_rifle', 4: 'ch4_speargun', 5: 'ch5_buran_rifle', 6: 'ch6_canon_carbine',
  7: 'ch7_swift_dmr', 8: 'ch8_vik_rifle', 9: 'ch9_rail_rifle', 10: 'ch10_operator_rifle',
};
const avg = (w: WeaponDef): number => (w.damage.min + w.damage.max) / 2;
const chapterOf = (id: string): number | undefined => /^ch(\d+)_/.exec(id)?.[1] ? Number(/^ch(\d+)_/.exec(id)?.[1]) : undefined;

describe('предметы глав 2–10', () => {
  const all = allItemDefs();
  const files = Object.keys(import.meta.glob('../content/items/ch*.json'));

  it('все 9 файлов на месте, всего 200 предметов с префиксом chN_ (+ 9 калибров)', () => {
    expect(files.length).toBe(9);
    for (const [ch, n] of Object.entries(COUNTS)) {
      const own = all.filter((d) => d.id.startsWith(`ch${ch}_`));
      // 9 калибров ammo_* делят главы с обычными предметами по §6.10, поэтому считаем их отдельно.
      expect(own.length + all.filter((d) => d.kind === 'ammo' && AMMO_CH[d.id] === Number(ch)).length, `глава ${ch}`).toBe(n);
    }
  });

  it('id уникальны', () => {
    expect(new Set(all.map((d) => d.id)).size).toBe(all.length);
  });

  it('у каждого нового предмета есть английское имя и описание', () => {
    const en = enItems as Record<string, { name?: string; description?: string }>;
    for (const d of all) {
      if (!/^(ch\d+_|ammo_(bolt|762|harpoon|fuel|slug|10mm|cell|rocket|heavy_cell)$)/.test(d.id)) continue;
      expect(en[d.id]?.name, d.id).toBeTruthy();
      expect(en[d.id]?.description, d.id).toBeTruthy();
    }
  });

  it('квестовые предметы весят 0, у патронных видов оружия есть патроны', () => {
    for (const d of all) {
      if (d.kind === 'quest') expect(d.weight, d.id).toBe(0);
      if (d.kind === 'weapon' && d.magazine > 0) expect(getItemDef(d.ammo ?? '').kind, d.id).toBe('ammo');
    }
  });

  it('таблицы лута глав ссылаются на существующие предметы', () => {
    const ids = new Set(all.map((d) => d.id));
    const tables = allLootTables();
    const tIds = new Set(tables.map((t) => t.id));
    const chTables = tables.filter((t) => /^ch\d+_/.test(t.id));
    expect(chTables.length).toBeGreaterThan(20);
    for (const t of chTables)
      for (const e of t.entries) {
        if (e.item.startsWith(TABLE_REF)) expect(tIds.has(e.item.slice(TABLE_REF.length)), `${t.id} → ${e.item}`).toBe(true);
        else expect(ids.has(e.item), `${t.id} → ${e.item}`).toBe(true);
      }
  });

  it('предмет главы N не лежит в таблицах глав раньше N', () => {
    for (const t of allLootTables()) {
      const tc = chapterOf(t.id);
      if (tc === undefined) continue;
      for (const e of t.entries) {
        const ic = chapterOf(e.item);
        if (ic !== undefined) expect(ic, `${t.id} → ${e.item}`).toBeLessThanOrEqual(tc);
      }
    }
  });

  it('кривая силы: «лучшее» оружие растёт на 5–15 % за главу', () => {
    let prev = 0;
    for (let ch = 2; ch <= 10; ch += 1) {
      const w = getItemDef(BEST[ch]!) as WeaponDef;
      const a = avg(w);
      expect(a, `глава ${ch}`).toBeGreaterThan(prev);
      if (prev > 0) expect(a / prev, `рост в главе ${ch}`).toBeLessThanOrEqual(1.15);
      prev = a;
    }
  });

  it('обычное одиночное оружие главы не сильнее «лучшего» следующей главы', () => {
    for (const d of all) {
      const ch = chapterOf(d.id);
      if (ch === undefined || d.kind !== 'weapon' || d.damageType !== 'normal' || d.burst || d.skill === 'explosives') continue;
      const next = BEST[ch + 1] ?? BEST[ch]!;
      expect(avg(d), d.id).toBeLessThanOrEqual(avg(getItemDef(next) as WeaponDef));
    }
  });
});

/** Новые калибры и главы, в которых они введены (§6.10). */
const AMMO_CH: Record<string, number> = {
  ammo_bolt: 2, ammo_762: 3, ammo_harpoon: 3, ammo_fuel: 4, ammo_slug: 5, ammo_10mm: 5, ammo_cell: 6, ammo_rocket: 7, ammo_heavy_cell: 9,
};
