import { describe, expect, it } from 'vitest';
import { barsVisible } from '../src/platform/bars';

describe('полный экран', () => {
  it('замечает вернувшиеся системные панели', () => {
    expect(barsVisible(360, 360)).toBe(false);
    expect(barsVisible(359, 360)).toBe(false);
    expect(barsVisible(323, 360)).toBe(true);
  });
});
