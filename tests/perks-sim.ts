/**
 * Баланс боевых перков: каждый против одинаковых противников, сравнение с тем же персонажем без перка.
 * Серия долгая, поэтому разбита на PARTS частей — по файлу perks-sim-N.test.ts на часть (идут параллельно).
 * Не тест: импортируется из них.
 */
import { expect } from 'vitest';
import { allPerks } from '../src/model/perks';
import { STORY_BOSSES } from '../src/world/storySpawns';
import { aggregate, fight, line, SCALE, veteran, winRate, type SimResult } from './sim';

export const PARTS = 8;

type Weapon = 'pistol' | 'nail_bat' | 'nailgun';
const BOSS = STORY_BOSSES.signal_bunker!.enemy;
const GROUPS = [['raider_knife', 'raider_gunner', 'raider_medic'], ['security_bot', 'bunker_turret'], ['dog_alpha', 'mad_dog', 'mad_dog'], ['acid_beetle', 'acid_slug'], [BOSS]];
/** Реалистичный стрелок середины игры: основной навык ~65, не в потолке шанса. */
const CAP = 65;

const weaponOf = (id: string): Weapon => (id === 'brawler' || id === 'butcher' ? 'nail_bat' : id === 'scrap_gunsmith' ? 'nailgun' : 'pistol');

/** Боевые перки одной части; по порядку оружия и уровня, чтобы у соседей по части была общая база. */
export function perksOf(part: number): { id: string; lvl: number; weapon: Weapon }[] {
  const all = allPerks()
    .filter((p) => p.category === 'combat' || ['tough', 'tanned_hide', 'field_medic', 'iron_gut'].includes(p.id))
    .map((p) => ({ id: p.id, lvl: (p.requires?.level ?? 3) >= 6 ? 6 : 4, weapon: weaponOf(p.id) }))
    .sort((a, b) => a.lvl - b.lvl || a.weapon.localeCompare(b.weapon) || a.id.localeCompare(b.id));
  return all.slice(Math.floor((part * all.length) / PARTS), Math.floor(((part + 1) * all.length) / PARTS));
}

export function checkPerks(part: number): void {
  const N = Math.max(12, Math.round(120 * SCALE));
  const out: string[] = [];
  const run = (label: string, lvl: number, weapon: Weapon, perks: string[]): number => {
    const res: SimResult[] = [];
    for (let i = 0; i < N; i++)
      for (const g of GROUPS) res.push(fight(i, g, () => veteran(lvl, weapon, perks, 'leather_armor', CAP), g[0] === BOSS ? { minX: 14, maxX: 19 } : {}));
    const a = aggregate(res);
    out.push(line(label, a));
    expect(a.errors).toBe(0);
    return winRate(a);
  };
  const base = new Map<string, number>();
  const diff: [string, number][] = [];
  for (const p of perksOf(part)) {
    const key = `— ${p.weapon} ур.${p.lvl}`;
    if (!base.has(key)) base.set(key, run(key, p.lvl, p.weapon, []));
    diff.push([p.id, run(p.id, p.lvl, p.weapon, [p.id]) - base.get(key)!]);
  }
  console.log(`[enemies-sim] перки ${part + 1}/${PARTS}: навык ${CAP}, ${GROUPS.length} сценариев × N=${N}\n${out.join('\n')}`);
  for (const [id, d] of diff) {
    // Каждый боевой перк — не хуже «без перка» и не выброс вверх.
    expect(d, `${id}: ${(100 * d).toFixed(1)} п.п. к базе`).toBeGreaterThanOrEqual(-0.03);
    expect(d, `${id}: ${(100 * d).toFixed(1)} п.п. к базе`).toBeLessThanOrEqual(0.12);
  }
}
