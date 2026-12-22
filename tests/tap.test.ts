import { describe, expect, it } from 'vitest';
import { onTap } from '../src/ui/tap';

describe('onTap: нажатие считается, только если началось на этой кнопке', () => {
  const run = (...ev: string[]): number => {
    const handlers = new Map<string, () => void>();
    let n = 0;
    onTap({ on: (event, fn) => handlers.set(event, fn as () => void) }, () => n++);
    ev.forEach((x) => handlers.get(x)?.());
    return n;
  };
  it('обычный тап', () => expect(run('pointerdown', 'pointerup')).toBe(1));
  it('палец пришёл с другого места (прокрутка списка)', () => expect(run('pointerover', 'pointerup')).toBe(0));
  it('палец ушёл с кнопки и вернулся', () => expect(run('pointerdown', 'pointerout', 'pointerover', 'pointerup')).toBe(0));
  it('два отпускания — одно нажатие', () => expect(run('pointerdown', 'pointerup', 'pointerup')).toBe(1));
});
