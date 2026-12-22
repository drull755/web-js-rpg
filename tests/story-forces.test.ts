/** Сюжетные отряды (src/world/storyForces.ts): клетки отрядов и союзников на настоящих картах, поправки по полу. */
import { describe, expect, it } from 'vitest';
import { distanceField } from '../src/worldgen/common';
import { generateLocation } from '../src/worldgen/index';
import { idx } from '../src/worldgen/types';
import { activeAllies, activeForces, allyCells, forceCells, forceMods } from '../src/world/storyForces';

const SEEDS = Array.from({ length: 12 }, (_, i) => i * 37 + 5);
const silo = (seed: number) => generateLocation({ kind: 'bunker', seed, width: 48, height: 48, danger: 9 });

describe('расстановка', () => {
  it('отряд в глубине и союзники рядом с ним: все на месте, достижимы, без повторов', () => {
    for (const seed of SEEDS) {
      const map = silo(seed);
      const foes = forceCells(map, { id: 'core', at: 'deep' }, 4);
      expect(foes, `сид ${seed}`).toHaveLength(4);
      expect(forceCells(map, { id: 'core', at: 'deep' }, 4)).toEqual(foes);
      const busy = (x: number, y: number): boolean => foes.some((p) => p.x === x && p.y === y);
      const allies = allyCells(map, foes[0]!, 5, busy);
      expect(allies, `сид ${seed}`).toHaveLength(5);
      const all = [...foes, ...allies];
      expect(new Set(all.map((p) => `${p.x},${p.y}`)).size).toBe(9);
      const walk = distanceField(map, foes[0]!);
      // Не за стеной: дойти до боя можно за пару ходов.
      for (const p of allies) {
        expect(walk[idx(map, p.x, p.y)], `сид ${seed}`).toBeGreaterThan(0);
        expect(walk[idx(map, p.x, p.y)], `сид ${seed}`).toBeLessThanOrEqual(24);
      }
    }
  });
});

describe('шахта «Набата» по флагам', () => {
  const ids = (flags: Record<string, unknown>) => activeForces('ch10_nabat_silo', flags).map((f) => f.id);
  it('разбитое ядро не возвращается, союзники уходят вместе с ним', () => {
    const f = { gender: 'f', ch9_done: true, ch7_drones_allied: true, ch8_voice_stance: 'trust' };
    expect(ids(f)).toContain('core');
    expect(activeAllies('ch10_nabat_silo', f).length).toBeGreaterThan(0);
    const down = { ...f, ch10_core_down: true };
    expect(ids(down)).not.toContain('core');
    expect(activeAllies('ch10_nabat_silo', down)).toEqual([]);
  });
  it('поправки: героиню берут живой, героя бьют сильнее', () => {
    expect(forceMods('ch10_nabat_silo', { gender: 'f', ch10_g_capture_mode: true })).toEqual({ damage: 0.7, apLoss: 2 });
    const m = forceMods('ch10_nabat_silo', { gender: 'm', ch10_g_officer: true });
    expect(m?.damage).toBeCloseTo(1.15);
    expect(m?.apLoss).toBeUndefined();
  });
});
