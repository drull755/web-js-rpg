/**
 * Баланс M6–M7: headless-бои на настоящем движке и настоящем ИИ (src/ai) с обеих сторон.
 * Стартовый персонаж против групп из spawns.json по опасности и типу локации; персонаж 3–5 уровня
 * против босса акта 1 (целый, раненый турелями) и волны тревоги; каждый боевой перк против одинаковых
 * противников. Результаты пишутся в консоль ([enemies-sim]). Помощники — tests/sim.ts.
 */
import { describe, expect, it } from 'vitest';
import { hashSeed, Rng } from '../src/core/rng';
import { allPerks } from '../src/model/perks';
import { rollSpawnGroup } from '../src/rules/combat/enemies';
import { STORY_ALARMS, STORY_BOSSES } from '../src/world/storySpawns';
import { aggregate, fight, line, SCALE, starter, veteran, winRate, type SimResult } from './sim';

const NEW_ENEMIES = ['dog_alpha', 'acid_slug', 'raider_sniper', 'raider_brute', 'bunker_turret', 'security_bot', 'bunker_drone'];
const BOSS = STORY_BOSSES.signal_bunker!;
const WAVE = STORY_ALARMS.signal_bunker!.enemies;

describe('баланс: симуляция с настоящим ИИ', () => {
  it('стартовый персонаж против групп по опасности: danger 1–3 — побед ≥ 85 %, danger 5 — опасно', () => {
    const N = Math.max(10, Math.round(160 * SCALE));
    const out: string[] = [];
    const win: Record<string, number> = {};
    for (const kind of [undefined, 'cave', 'bunker'] as const) {
      for (const danger of [1, 2, 3, 4, 5]) {
        const res: SimResult[] = [];
        for (let i = 0; i < N; i++) {
          const group = rollSpawnGroup(danger, new Rng(hashSeed('group', i, danger, kind ?? 'any')), kind);
          res.push(fight(i, group, starter));
        }
        const a = aggregate(res);
        win[`${kind ?? 'any'}:${danger}`] = winRate(a);
        out.push(line(`${kind ?? 'пустошь'} danger ${danger}`, a));
        expect(a.errors).toBe(0);
      }
    }
    console.log(`[enemies-sim] стартовый персонаж, N=${N} на клетку\n${out.join('\n')}`);
    for (const kind of ['any', 'cave', 'bunker'])
      for (const d of [1, 2, 3]) expect(win[`${kind}:${d}`], `${kind} danger ${d}`).toBeGreaterThanOrEqual(0.85);
    // Дальние зоны остаются опасными для новичка.
    for (const kind of ['any', 'cave', 'bunker']) expect(win[`${kind}:5`], `${kind} danger 5`).toBeLessThan(0.75);
  }, 300_000);

  it('новые враги один на один со стартовым персонажем', () => {
    const N = Math.max(10, Math.round(150 * SCALE));
    const out: string[] = [];
    for (const id of NEW_ENEMIES) {
      const a = aggregate(Array.from({ length: N }, (_, i) => fight(i, [id], starter)));
      out.push(line(id, a));
      expect(a.errors).toBe(0);
    }
    console.log(`[enemies-sim] 1 на 1, стартовый персонаж, N=${N}\n${out.join('\n')}`);
  }, 120_000);

  it('босс акта 1: стартовый проигрывает, ур. 3–4 с винтовкой — проходимо, раненый турелями — легче', () => {
    const N = Math.max(10, Math.round(150 * SCALE));
    const out: string[] = [];
    const rate: Record<string, number> = {};
    const boss = (label: string, make: () => ReturnType<typeof starter>, hp?: number): void => {
      const a = aggregate(Array.from({ length: N }, (_, i) => fight(i, [BOSS.enemy], make, { minX: 14, maxX: 19, enemyHp: [hp] })));
      rate[label] = winRate(a);
      out.push(line(label, a));
      expect(a.errors).toBe(0);
    };
    boss('стартовый (ур. 1)', starter);
    boss('ур. 3, пистолет', () => veteran(3, 'pistol'));
    boss('ур. 3, охотн. винтовка', () => veteran(3, 'hunting_rifle'));
    boss('ур. 4, пистолет', () => veteran(4, 'pistol'));
    boss('ур. 4, ПП', () => veteran(4, 'smg'));
    boss('ур. 4, охотн. винтовка', () => veteran(4, 'hunting_rifle'));
    boss('ур. 5, охотн. винтовка', () => veteran(5, 'hunting_rifle'));
    boss('ур. 3, пистолет, ранен', () => veteran(3, 'pistol'), BOSS.woundedHp);
    boss('ур. 3, винтовка, ранен', () => veteran(3, 'hunting_rifle'), BOSS.woundedHp);
    console.log(`[enemies-sim] босс ${BOSS.enemy}, N=${N}\n${out.join('\n')}`);
    expect(rate['стартовый (ур. 1)']).toBeLessThan(0.15);
    expect(rate['ур. 3, охотн. винтовка']).toBeGreaterThanOrEqual(0.5);
    expect(rate['ур. 4, охотн. винтовка']).toBeGreaterThanOrEqual(0.6);
    // Босс — испытание: на ур. 4 с пистолетом не прогулка.
    expect(rate['ур. 4, пистолет']).toBeLessThan(0.9);
    expect(rate['ур. 3, пистолет, ранен']).toBeGreaterThanOrEqual(0.7);
  }, 300_000);

  it('волна тревоги в бункере: опасна, но не смертный приговор на ур. 3', () => {
    const N = Math.max(10, Math.round(120 * SCALE));
    const out: string[] = [];
    const rate: Record<string, number> = {};
    for (const [label, make] of [
      ['стартовый (ур. 1)', starter],
      ['ур. 3, пистолет', () => veteran(3, 'pistol')],
      ['ур. 3, охотн. винтовка', () => veteran(3, 'hunting_rifle')],
    ] as const) {
      const a = aggregate(Array.from({ length: N }, (_, i) => fight(i, WAVE, make)));
      rate[label] = winRate(a);
      out.push(line(label, a));
      expect(a.errors).toBe(0);
    }
    console.log(`[enemies-sim] волна тревоги ${WAVE.join('+')}, N=${N}\n${out.join('\n')}`);
    expect(rate['ур. 3, охотн. винтовка']).toBeGreaterThanOrEqual(0.7);
    expect(rate['стартовый (ур. 1)']).toBeLessThan(0.8);
  }, 120_000);

  it('боевые перки: каждый заметно помогает, ни один не ломает баланс', () => {
    const N = Math.max(12, Math.round(120 * SCALE));
    // Реалистичный стрелок середины игры: основной навык ~65, не в потолке шанса.
    const CAP = 65;
    const combat = allPerks().filter((p) => p.category === 'combat' || ['tough', 'tanned_hide', 'field_medic', 'iron_gut'].includes(p.id));
    const groups = [['raider_knife', 'raider_gunner', 'raider_medic'], ['security_bot', 'bunker_turret'], ['dog_alpha', 'mad_dog', 'mad_dog'], ['acid_beetle', 'acid_slug'], [BOSS.enemy]];
    const out: string[] = [];
    const score: Record<string, number> = {};
    const run = (key: string, lvl: number, weapon: 'pistol' | 'nail_bat' | 'nailgun', perks: string[]): void => {
      const res: SimResult[] = [];
      for (let i = 0; i < N; i++)
        for (const g of groups) res.push(fight(i, g, () => veteran(lvl, weapon, perks, 'leather_armor', CAP), g[0] === BOSS.enemy ? { minX: 14, maxX: 19 } : {}));
      const a = aggregate(res);
      score[key] = winRate(a);
      out.push(line(key, a));
      expect(a.errors).toBe(0);
    };
    const style = (id: string): ['pistol' | 'nail_bat' | 'nailgun', string] =>
      id === 'brawler' || id === 'butcher' ? ['nail_bat', 'ближний'] : id === 'scrap_gunsmith' ? ['nailgun', 'самопал'] : ['pistol', 'пистолет'];
    for (const lvl of [4, 6]) for (const w of ['pistol', 'nail_bat', 'nailgun'] as const) run(`— ${w} ур.${lvl}`, lvl, w, []);
    for (const p of combat) {
      const lvl = (p.requires?.level ?? 3) >= 6 ? 6 : 4;
      const [w] = style(p.id);
      run(p.id, lvl, w, [p.id]);
    }
    console.log(`[enemies-sim] перки: навык ${CAP}, ${groups.length} сценариев × N=${N}\n${out.join('\n')}`);
    for (const p of combat) {
      const lvl = (p.requires?.level ?? 3) >= 6 ? 6 : 4;
      const base = score[`— ${style(p.id)[0]} ур.${lvl}`]!;
      const d = score[p.id]! - base;
      // Каждый боевой перк — не хуже «без перка» и не выброс вверх.
      expect(d, `${p.id}: ${(100 * d).toFixed(1)} п.п. к базе`).toBeGreaterThanOrEqual(-0.03);
      expect(d, `${p.id}: ${(100 * d).toFixed(1)} п.п. к базе`).toBeLessThanOrEqual(0.12);
    }
  }, 900_000);
});
