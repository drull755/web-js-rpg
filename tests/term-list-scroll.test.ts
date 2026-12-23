/** Прокрутка TermList: переживает пересоздание списка на каждый тап (перки, инвентарь, журнал). */
import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({
  default: {
    GameObjects: { Container: class {} },
    Scene: class {},
    Input: {
      Events: {
        GAMEOBJECT_POINTER_DOWN: 'down',
        GAMEOBJECT_POINTER_OUT: 'out',
        GAMEOBJECT_POINTER_UP: 'up',
        GAMEOBJECT_POINTER_WHEEL: 'wheel',
        POINTER_MOVE: 'move',
      },
    },
    Math: { Clamp: (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)) },
  },
}));

import type Phaser from 'phaser';
import { TermList } from '../src/ui/termkit';

vi.stubGlobal('window', { devicePixelRatio: 1 });

const ROW_H = 40;
const VISIBLE = 5;

/** Объект Phaser, у которого любой метод ничего не делает и возвращает его самого. */
function stub(handlers: Record<string, (...a: never[]) => void>): unknown {
  const o: unknown = new Proxy(
    {},
    {
      get: (_t, k) => {
        if (k === 'on') return (ev: string, fn: (...a: never[]) => void) => ((handlers[ev] = fn), o);
        return () => o;
      },
    },
  );
  return o;
}

/** Экран, который, как LevelUpScene, на каждый тап строит список заново. */
class Screen {
  selected = 0;
  scroll?: number;
  private zone: Record<string, (...a: never[]) => void> = {};

  constructor(public total: number) {
    this.rebuild();
  }

  rebuild(): void {
    this.zone = {};
    const other = {};
    const add = { rectangle: () => stub(other), text: () => stub(other), image: () => stub(other), zone: () => stub(this.zone) };
    const scene = { add, input: { on: () => 0, off: () => 0 }, textures: { exists: () => false }, cameras: { main: { zoom: 1 } } };
    const list = new TermList(scene as unknown as Phaser.Scene, 0, 0, 300, ROW_H * VISIBLE, ROW_H, (i) => {
      this.selected = i;
      this.rebuild();
    });
    list.setRows(Array.from({ length: this.total }, (_, i) => ({ text: `строка ${i}` })));
    const first = this.scroll === undefined;
    list.keepScroll(this.scroll, (v) => (this.scroll = v));
    list.setSelected(this.selected, first);
  }

  wheel(n: number): void {
    for (let i = 0; i < n; i++) this.zone.wheel?.(...([{}, 0, 1] as never[]));
  }

  /** Тап по строке, видимой на экране `at`-й сверху. */
  tap(at: number): void {
    const ptr = { x: 10, y: at * ROW_H + 5, worldY: at * ROW_H + 5 };
    const { down, up } = this.zone;
    down?.(...([ptr] as never[]));
    up?.(...([ptr] as never[]));
  }
}

describe('TermList: прокрутка при пересоздании', () => {
  it('тап по второй сверху строке не сдвигает список', () => {
    const s = new Screen(20);
    s.wheel(7);
    s.tap(1);
    expect(s.selected).toBe(8);
    expect(s.scroll).toBe(7);
    s.tap(1); // та же точка экрана — та же строка
    expect(s.selected).toBe(8);
  });

  it('при первом показе прокручивает к выбранной строке', () => {
    const s = new Screen(20);
    s.selected = 12;
    s.scroll = undefined;
    s.rebuild();
    expect(s.scroll).toBe(12 - VISIBLE + 1);
  });

  it('позиция ограничена новой длиной списка', () => {
    const s = new Screen(20);
    s.wheel(30);
    expect(s.scroll).toBe(15);
    s.total = 8;
    s.selected = 0;
    s.rebuild();
    s.tap(0);
    expect(s.selected).toBe(3);
    s.total = 2;
    s.rebuild();
    s.tap(0);
    expect(s.selected).toBe(0);
  });

  it('keepScroll до setRows: позиция ждёт строк и прижимается к их числу', () => {
    const build = (rows: number) => {
      const other = {};
      const o = () => stub(other);
      const scene = { add: { rectangle: o, text: o, image: o, zone: o }, input: { on: () => 0, off: () => 0 }, textures: { exists: () => false } };
      let seen: number | undefined;
      const list = new TermList(scene as unknown as Phaser.Scene, 0, 0, 300, ROW_H * VISIBLE, ROW_H, () => undefined);
      list.keepScroll(7, (v) => (seen = v));
      expect(seen).toBeUndefined();
      list.setRows(Array.from({ length: rows }, () => ({ text: 'x' })));
      return seen;
    };
    expect(build(20)).toBe(7);
    expect(build(9)).toBe(4);
  });
});
