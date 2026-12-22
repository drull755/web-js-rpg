/** Главы 4 и 5: проверка, что все узлы локаций и NPC существуют (общая для двух файлов тестов). */
import { expect } from 'vitest';
import { findNpcDef } from '../src/npcs/content';
import { getZone } from '../src/world/zones';
import { startGame, walk, type Gender } from './story-ch67-fixtures';
import { setLocale } from '../src/core/i18n';

export const GENDERS: Gender[] = ['m', 'f'];

/** [узел, npc] для каждого NPC и объекта зоны. */
export function zoneKnots(zoneId: string): [string, string?][] {
  const out: [string, string?][] = [];
  for (const l of getZone(zoneId)!.storyLocations) {
    for (const n of l.npcs ?? []) {
      const id = typeof n === 'string' ? n : n.id;
      const own = typeof n === 'string' ? undefined : n.knot;
      if (!own) expect(findNpcDef(id), id).toBeDefined();
      out.push([own ?? findNpcDef(id)!.dialogue!, id]);
    }
    for (const p of l.pois ?? []) if (p.type === 'object') out.push([p.id]);
  }
  return out;
}

export function walkBoth(knot: string, npc: string | undefined, setup: (i: number) => void, tries: number): void {
  for (const loc of ['ru', 'en'] as const) {
    setLocale(loc);
    const lines = walk(knot, npc, setup, tries);
    expect(lines.length, knot).toBeGreaterThan(0);
    if (loc === 'en') for (const l of lines) expect(l, knot).not.toMatch(/[А-Яа-яЁё]/);
  }
  setLocale('ru');
}
export { startGame };
