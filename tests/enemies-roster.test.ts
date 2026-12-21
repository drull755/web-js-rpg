/**
 * Ростер врагов глав 2–10 (docs/story/chapters.md §5): загрузка, уникальные id, en-переводы,
 * ровно один босс на главу, таблицы спавна по зонам ссылаются на существующих врагов.
 */
import { describe, expect, it } from 'vitest';
import { allEnemyDefs } from '../src/rules/combat/enemies';
import { ENEMY_SPRITES } from '../src/rules/combat/sprites';
import spawns from '../content/enemies/spawns.json';
import en from '../content/i18n/en/enemies.json';

type Def = ReturnType<typeof allEnemyDefs>[number] & { boss?: boolean; tint?: string };
const defs = allEnemyDefs() as Def[];
const byChapter = (n: number): Def[] => defs.filter((d) => d.id.startsWith(`ch${n}_`));
const CHAPTERS = [2, 3, 4, 5, 6, 7, 8, 9, 10];

describe('ростер врагов глав 2–10', () => {
  it('по 8 врагов в каждой главе, всего 72', () => {
    for (const n of CHAPTERS) expect(byChapter(n), `гл. ${n}`).toHaveLength(8);
    expect(CHAPTERS.reduce((s, n) => s + byChapter(n).length, 0)).toBe(72);
  });

  it('id уникальны', () => {
    const ids = defs.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('в каждой главе ровно один босс', () => {
    for (const n of CHAPTERS) expect(byChapter(n).filter((d) => d.boss === true).map((d) => d.id), `гл. ${n}`).toHaveLength(1);
  });

  it('спрайт существует, оттенок — #rrggbb', () => {
    for (const d of CHAPTERS.flatMap(byChapter)) {
      expect(ENEMY_SPRITES[d.sprite], d.id).toBeDefined();
      if (d.tint !== undefined) expect(d.tint, d.id).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it('у каждого есть английское имя и название атаки', () => {
    const tr = en as Record<string, { name?: string; naturalAttack?: { name?: string } }>;
    for (const d of CHAPTERS.flatMap(byChapter)) {
      expect(tr[d.id]?.name, `${d.id}.name`).toBeTruthy();
      if (d.naturalAttack) expect(tr[d.id]?.naturalAttack?.name, `${d.id}.naturalAttack.name`).toBeTruthy();
    }
  });

  it('таблицы спавна по зонам: зона zone_chN, враги существуют, группа ≤ 4, боссов нет', () => {
    const ids = new Set(defs.map((d) => d.id));
    const tables = (spawns as unknown as { zoneTables: { zones: string[]; groups: { weight: number; enemies: { id: string; count: { min: number; max: number } }[] }[] }[] }).zoneTables;
    expect(tables.map((t) => t.zones[0])).toEqual(CHAPTERS.map((n) => `zone_ch${n}`));
    for (const t of tables) {
      const n = Number(/zone_ch(\d+)/.exec(t.zones[0] ?? '')?.[1]);
      for (const g of t.groups) {
        expect(g.weight).toBeGreaterThan(0);
        expect(g.enemies.reduce((s, e) => s + e.count.max, 0)).toBeLessThanOrEqual(4);
        for (const e of g.enemies) {
          expect(ids.has(e.id), e.id).toBe(true);
          expect(e.id.startsWith(`ch${n}_`) || e.id === 'giant_rat', e.id).toBe(true);
          expect(defs.find((d) => d.id === e.id)?.boss, e.id).not.toBe(true);
        }
      }
    }
  });

  it('lootTable каждого врага — существующая таблица', async () => {
    const { getLootTable } = await import('../src/model/content');
    for (const d of CHAPTERS.flatMap(byChapter)) expect(getLootTable(d.lootTable ?? ''), d.id).toBeDefined();
  });
});
