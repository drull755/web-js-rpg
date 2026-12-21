/**
 * Визуальные эффекты (M7): пулы без роста памяти, частицы в кольцевом буфере, выбор объектов для
 * подсветки, точка маркера квеста, «бегущий» путь и мерцание на карте мира, форма ЭЛТ-перехода,
 * вибрация, детектор новых предметов, значки статусов. Phaser не нужен — подменяем пустышкой.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: { Scene: class {}, Scenes: { Events: {} }, Scale: { Events: {} } } }));

import { Pool } from '../src/fx/pool';
import { FX_COLORS, ParticleField, dustPreset, explosionPresets, hitPreset } from '../src/fx/particles';
import { haptic, HAPTIC_PATTERNS } from '../src/fx/haptics';
import { distanceTo, nearInteractives, type Interactive } from '../src/fx/proximity';
import { questPoint } from '../src/fx/questMarker';
import { FLICKER_MS, PATH_TAIL, flickerOn, marchCells } from '../src/fx/world';
import { powerOffShape, powerOnShape } from '../src/fx/transition';
import { ItemGainDetector, itemCount } from '../src/fx/itemGain';
import { StatusTracker, isMarked } from '../src/fx/statusMarks';
import type { Inventory } from '../src/model/types';

/** Детерминированный ГСЧ для частиц. */
function lcg(seed = 1): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

describe('Pool', () => {
  const make = (cap: number) => {
    let n = 0;
    const log: string[] = [];
    const pool = new Pool<{ id: number }>(
      {
        create: () => ({ id: n++ }),
        activate: (o) => log.push(`on${o.id}`),
        deactivate: (o) => log.push(`off${o.id}`),
      },
      cap,
    );
    return { pool, log };
  };

  it('создаёт не больше capacity объектов, переиспользуя самый старый', () => {
    const { pool, log } = make(3);
    const got = Array.from({ length: 10 }, () => pool.acquire());
    expect(pool.size).toBe(3);
    expect(pool.active).toBe(3);
    expect(new Set(got.map((o) => o.id))).toEqual(new Set([0, 1, 2]));
    // четвёртая выдача забрала нулевой — он был деактивирован
    expect(log.slice(0, 5)).toEqual(['on0', 'on1', 'on2', 'off0', 'on0']);
  });

  it('возвращённые объекты выдаются снова; повторный возврат безопасен', () => {
    const { pool } = make(4);
    const a = pool.acquire();
    pool.release(a);
    pool.release(a);
    expect(pool.active).toBe(0);
    expect(pool.acquire()).toBe(a);
    expect(pool.size).toBe(1);
  });

  it('долгий бой: тысячи выдач и возвратов — объектов не прибавляется', () => {
    const { pool } = make(8);
    for (let i = 0; i < 5000; i++) {
      const o = pool.acquire();
      if (i % 3) pool.release(o);
    }
    expect(pool.size).toBeLessThanOrEqual(8);
    pool.releaseAll();
    expect(pool.active).toBe(0);
  });

  it('capacity < 1 — ошибка', () => {
    expect(() => new Pool({ create: () => 1 }, 0)).toThrow();
  });
});

describe('ParticleField', () => {
  it('частицы живут свой срок и исчезают', () => {
    const f = new ParticleField(16, lcg());
    f.emit({ x: 0, y: 0, count: 5, colors: [0xff0000], speed: [10, 10], life: [100, 100] });
    expect(f.count).toBe(5);
    f.step(50);
    expect(f.count).toBe(5);
    let n = 0;
    f.forEach((x, y, c, size, a) => {
      n++;
      expect(c).toBe(0xff0000);
      expect(size).toBe(1);
      expect(a).toBeGreaterThan(0);
      expect(Math.hypot(x, y)).toBeCloseTo(0.5, 1); // 10 px/с × 0.05 с
    });
    expect(n).toBe(5);
    f.step(60);
    expect(f.count).toBe(0);
  });

  it('переполнение затирает старые частицы, буфер не растёт', () => {
    const f = new ParticleField(32, lcg(7));
    const buf = f.x;
    for (let i = 0; i < 200; i++) f.emit(hitPreset(10, 10, 0, i % 2 === 0, i % 5 === 0));
    expect(f.count).toBe(32);
    expect(f.x).toBe(buf);
    expect(f.capacity).toBe(32);
    f.clear();
    expect(f.count).toBe(0);
  });

  it('гравитация тянет вниз, торможение гасит скорость', () => {
    const f = new ParticleField(1, () => 0.5);
    f.emit({ x: 0, y: 0, count: 1, colors: [1], speed: [0, 0], life: [1000, 1000], gravity: 100 });
    f.step(100);
    f.step(100);
    expect(f.y[0]!).toBeGreaterThan(0);
    const g = new ParticleField(1, () => 0.5);
    g.emit({ x: 0, y: 0, count: 1, colors: [1], speed: [100, 100], angle: 0, spread: 0, life: [1000, 1000], drag: 5 });
    g.step(100);
    expect(Math.abs(g.vx[0]!)).toBeLessThan(100);
  });

  it('длинный кадр не «телепортирует» частицы', () => {
    const f = new ParticleField(1, () => 0.5);
    f.emit({ x: 0, y: 0, count: 1, colors: [1], speed: [100, 100], angle: 0, spread: 0, life: [5000, 5000] });
    f.step(3000);
    expect(f.x[0]!).toBeLessThanOrEqual(10.01);
  });

  it('пресеты: кровь у живых, искры у машин; взрыв — огонь, дым и искры; пыль', () => {
    expect(hitPreset(0, 0, 0, false, false).colors).toBe(FX_COLORS.blood);
    expect(hitPreset(0, 0, 0, true, false).colors).toBe(FX_COLORS.sparks);
    expect(hitPreset(0, 0, 0, false, true).count).toBeGreaterThan(hitPreset(0, 0, 0, false, false).count);
    expect(explosionPresets(0, 0).map((p) => p.colors)).toEqual([FX_COLORS.fire, FX_COLORS.smoke, FX_COLORS.sparks]);
    expect(dustPreset(0, 0).count).toBeLessThanOrEqual(4);
  });
});

describe('подсветка объектов рядом', () => {
  const list: Interactive[] = [
    { x: 5, y: 5, kind: 'container' },
    { x: 8, y: 5, w: 2, kind: 'container' },
    { x: 5, y: 9, kind: 'npc' },
    { x: 4, y: 4, kind: 'exit' },
  ];

  it('расстояние Чебышёва учитывает ширину объекта', () => {
    expect(distanceTo(list[1]!, { x: 10, y: 5 })).toBe(1);
    expect(distanceTo(list[1]!, { x: 9, y: 6 })).toBe(1);
    expect(distanceTo(list[1]!, { x: 6, y: 5 })).toBe(2);
  });

  it('в радиусе 2 и в поле зрения; клетка игрока не подсвечивается', () => {
    const near = nearInteractives(list, { x: 5, y: 5 }, () => true);
    expect(near.map((o) => o.kind)).toEqual(['exit']);
    const near2 = nearInteractives(list, { x: 6, y: 6 }, () => true);
    expect(near2.map((o) => `${o.x},${o.y}`)).toEqual(['5,5', '8,5', '4,4']);
    expect(nearInteractives(list, { x: 6, y: 6 }, (x) => x !== 8)).toHaveLength(2);
  });
});

describe('маркер цели квеста', () => {
  const pois = [
    { id: 'cache', type: 'container' as const, x: 3, y: 4 },
    { id: 'npc_poi', type: 'npc' as const, npcId: 'rusty', x: 7, y: 7 },
    { id: 'unplaced', type: 'object' as const },
  ];
  const npc = (id: string) => (id === 'rusty' ? { x: 9, y: 9 } : undefined);

  it('цель в другой локации или без точки — маркера нет', () => {
    expect(questPoint({ locationId: 'b', poi: 'cache', known: true }, 'a', pois, npc)).toBeUndefined();
    expect(questPoint({ locationId: 'a', known: true }, 'a', pois, npc)).toBeUndefined();
    expect(questPoint(undefined, 'a', pois, npc)).toBeUndefined();
    expect(questPoint({ locationId: 'a', poi: 'unplaced', known: true }, 'a', pois, npc)).toBeUndefined();
  });

  it('POI — по координатам; NPC — там, где он стоит сейчас', () => {
    expect(questPoint({ locationId: 'a', poi: 'cache', known: true }, 'a', pois, npc)).toEqual({ x: 3, y: 4 });
    expect(questPoint({ locationId: 'a', poi: 'rusty', known: true }, 'a', pois, npc)).toEqual({ x: 9, y: 9 });
    expect(questPoint({ locationId: 'a', poi: 'npc_poi', known: true }, 'a', pois, npc)).toEqual({ x: 9, y: 9 });
    expect(questPoint({ locationId: 'a', poi: 'npc_poi', known: true }, 'a', pois, () => undefined)).toEqual({ x: 7, y: 7 });
  });
});

describe('глобальная карта', () => {
  it('огонёк бежит по пути с хвостом и начинает сначала', () => {
    expect(marchCells(0, 3)).toEqual([]);
    expect(marchCells(5, 0)).toEqual([0]);
    expect(marchCells(5, 2)).toEqual([2, 1, 0]);
    expect(marchCells(5, 6)).toEqual([4]);
    expect(marchCells(5, 5 + PATH_TAIL)).toEqual([0]);
    for (let s = 0; s < 50; s++) for (const i of marchCells(4, s)) expect(i).toBeLessThan(4);
  });

  it('открытая локация мерцает, потом горит ровно', () => {
    const states = Array.from({ length: 20 }, (_, i) => flickerOn(i * 70));
    expect(states).toContain(true);
    expect(states).toContain(false);
    expect(flickerOn(FLICKER_MS)).toBe(true);
    expect(flickerOn(FLICKER_MS + 1000)).toBe(true);
  });
});

describe('ЭЛТ-переход', () => {
  it('выключение: картинка сжимается в линию, линия — в точку', () => {
    expect(powerOffShape(0)).toEqual({ open: 1, line: 1 });
    expect(powerOffShape(0.5).open).toBeGreaterThan(0);
    expect(powerOffShape(0.5).open).toBeLessThan(1);
    expect(powerOffShape(0.8)).toMatchObject({ open: 0 });
    expect(powerOffShape(0.8).line).toBeLessThan(1);
    expect(powerOffShape(1)).toEqual({ open: 0, line: 0 });
    expect(powerOffShape(5)).toEqual({ open: 0, line: 0 });
  });

  it('включение — обратный ход', () => {
    expect(powerOnShape(0)).toEqual({ open: 0, line: 0 });
    expect(powerOnShape(1)).toEqual({ open: 1, line: 1 });
    expect(powerOnShape(0.3)).toEqual(powerOffShape(0.7));
  });
});

describe('вибрация', () => {
  it('зовёт navigator.vibrate с паттерном, если включена и есть API', () => {
    const vibrate = vi.fn(() => true);
    expect(haptic('hurt', { vibrate }, true)).toBe(true);
    expect(vibrate).toHaveBeenCalledWith(HAPTIC_PATTERNS.hurt);
    expect(haptic('kill', { vibrate }, false)).toBe(false);
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it('без API или с ошибкой — молча false', () => {
    expect(haptic('kill', {}, true)).toBe(false);
    expect(haptic('kill', undefined, true)).toBe(false);
    expect(
      haptic(
        'explosion',
        {
          vibrate: () => {
            throw new Error('denied');
          },
        },
        true,
      ),
    ).toBe(false);
  });
});

describe('вспышка HUD: новый предмет', () => {
  const inv = (counts: number[]): Inventory => ({
    items: counts.map((count, i) => ({ uid: `u${i}`, defId: `d${i}`, count })),
    equipped: {},
    activeWeapon: 'weapon1',
    money: 0,
  });

  it('считает штуки и замечает только прибавку в том же инвентаре', () => {
    const a = inv([1, 2]);
    expect(itemCount(a)).toBe(3);
    const d = new ItemGainDetector();
    expect(d.observe(a)).toBe(false); // первое наблюдение — запоминаем
    a.items[0]!.count = 2;
    expect(d.observe(a)).toBe(true);
    a.items.pop();
    expect(d.observe(a)).toBe(false); // потратили патроны — не вспышка
    expect(d.observe(inv([5, 5, 5]))).toBe(false); // загрузка другой игры
  });
});

describe('значки статусов', () => {
  it('отслеживает только кровотечение, яд и оглушение', () => {
    const t = new StatusTracker();
    expect(isMarked('prone')).toBe(false);
    t.set('e1', 'prone', true);
    expect(t.size).toBe(0);
    t.set('e1', 'poisoned', true);
    t.set('e1', 'bleeding', true);
    t.set('e1', 'bleeding', true);
    expect(t.of('e1')).toEqual(['bleeding', 'poisoned']);
    t.set('e1', 'bleeding', false);
    expect(t.of('e1')).toEqual(['poisoned']);
    t.set('e2', 'stunned', true);
    t.clear('e1');
    expect(t.of('e1')).toEqual([]);
    expect(t.size).toBe(1);
    t.clear();
    expect(t.size).toBe(0);
  });
});
