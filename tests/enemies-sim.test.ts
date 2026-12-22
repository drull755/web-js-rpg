/**
 * Баланс M6–M7: headless-бои на настоящем движке и настоящем ИИ (src/ai) с обеих сторон.
 * Новые враги один на один; персонаж 3–5 уровня против босса акта 1 (целый, раненый турелями) и волны
 * тревоги. Результаты пишутся в консоль ([enemies-sim]). Помощники — tests/sim.ts.
 * Долгие серии лежат в соседних файлах, чтобы идти параллельно (vitest распараллеливает по файлам):
 * группы по опасности — enemies-sim-groups, боевые перки — perks-sim-N (общий код — perks-sim.ts).
 */
import { describe, expect, it } from 'vitest';
import { STORY_ALARMS, STORY_BOSSES } from '../src/world/storySpawns';
import { aggregate, fight, line, SCALE, starter, veteran, winRate } from './sim';

const NEW_ENEMIES = ['dog_alpha', 'acid_slug', 'raider_sniper', 'raider_brute', 'bunker_turret', 'security_bot', 'bunker_drone'];
const BOSS = STORY_BOSSES.signal_bunker!;
const WAVE = STORY_ALARMS.signal_bunker!.enemies;

describe('баланс: симуляция с настоящим ИИ', () => {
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
});
