/**
 * Графика: у каждого предмета есть иконка в атласе, у каждого врага — существующий кадр в своём листе.
 * Атласы собирает tools/art (items.mjs, actors.mjs); размеры листов читаются из заголовков PNG (импорт ?inline).
 */
import { describe, expect, it } from 'vitest';
import actorsPng from '../public/assets/sprites/actors.png?inline';
import itemsPng from '../public/assets/icons/items.png?inline';
import cobraladPng from '../public/assets/tiles/cobralad-apocalypse.png?inline';
import { ACTOR_FRAMES } from '../src/art/actorFrames';
import { ITEM_ICON_FRAMES, ITEM_ICON_SIZE } from '../src/art/itemIcons';
import { allItemDefs } from '../src/model/content';
import { allEnemyDefs } from '../src/rules/combat/enemies';
import { ENEMY_SPRITES } from '../src/rules/combat/sprites';

/** Размер PNG из data-URL (?inline): ширина и высота лежат в IHDR, байты 16..23. */
function pngSize(dataUrl: string): { w: number; h: number } {
  const bin = atob(dataUrl.slice(dataUrl.indexOf(',') + 1, dataUrl.indexOf(',') + 1 + 40));
  const u32 = (o: number) => ((bin.charCodeAt(o) << 24) | (bin.charCodeAt(o + 1) << 16) | (bin.charCodeAt(o + 2) << 8) | bin.charCodeAt(o + 3)) >>> 0;
  expect(bin.slice(1, 4)).toBe('PNG');
  return { w: u32(16), h: u32(20) };
}

describe('иконки предметов', () => {
  const items = allItemDefs();
  const atlas = pngSize(itemsPng);
  const capacity = (atlas.w / ITEM_ICON_SIZE) * (atlas.h / ITEM_ICON_SIZE);

  it('предметы найдены', () => {
    expect(items.length).toBeGreaterThan(200);
  });

  it('у каждого предмета есть icon, и он есть в атласе', () => {
    const bad = items.filter((it) => !it.icon || ITEM_ICON_FRAMES[it.icon] === undefined).map((it) => it.id);
    expect(bad).toEqual([]);
  });

  it('кадры атласа помещаются в PNG', () => {
    for (const f of Object.values(ITEM_ICON_FRAMES)) expect(f).toBeLessThan(capacity);
  });
});

describe('кадры врагов', () => {
  const sheets = {
    cobralad: pngSize(cobraladPng),
    actors: pngSize(actorsPng),
  };
  const enemies = allEnemyDefs() as unknown as { id: string; sprite: string; phases?: { sprite?: string }[] }[];
  const used = enemies.flatMap((e) => [
    { who: e.id, sprite: e.sprite },
    ...(e.phases ?? []).filter((p) => p.sprite).map((p, i) => ({ who: `${e.id}#${i}`, sprite: p.sprite! })),
  ]);

  it('у каждого врага кадр есть в таблице спрайтов', () => {
    const bad = used.filter((u) => !ENEMY_SPRITES[u.sprite]).map((u) => `${u.who} → ${u.sprite}`);
    expect(bad).toEqual([]);
  });

  it('каждый кадр лежит внутри своего листа', () => {
    for (const [key, f] of Object.entries(ENEMY_SPRITES)) {
      const s = sheets[f.sheet ?? 'cobralad'];
      expect(f.x + f.w, key).toBeLessThanOrEqual(s.w);
      expect(f.y + f.h, key).toBeLessThanOrEqual(s.h);
    }
  });

  it('героиня и все кадры листа actors на месте', () => {
    expect(ACTOR_FRAMES['hero-f']).toBeDefined();
    for (const [key, f] of Object.entries(ACTOR_FRAMES)) {
      expect(f.x + f.w, key).toBeLessThanOrEqual(sheets.actors.w);
      expect(f.y + f.h, key).toBeLessThanOrEqual(sheets.actors.h);
    }
  });
});
