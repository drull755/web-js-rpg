import { describe, expect, it } from 'vitest';
import { activateWaiting, type WaitingWorker } from '../src/platform/swUpdate';

function worker(onMessage: (set: (state: string) => void) => void): WaitingWorker & { sent: unknown[] } {
  const fns: (() => void)[] = [];
  const w = {
    state: 'installed',
    sent: [] as unknown[],
    postMessage(m: unknown) {
      w.sent.push(m);
      onMessage((s) => {
        w.state = s;
        fns.forEach((f) => f());
      });
    },
    addEventListener: (_: 'statechange', f: () => void) => void fns.push(f),
  };
  return w;
}

describe('обновление по кнопке', () => {
  it('ждёт активации нового service worker', async () => {
    const w = worker((set) => setTimeout(() => (set('activating'), set('activated')), 5));
    expect(await activateWaiting(w)).toBe(true);
    expect(w.sent).toEqual([{ type: 'SKIP_WAITING' }]);
  });

  it('не зависает: нет ожидающего или он молчит', async () => {
    expect(await activateWaiting(null)).toBe(false);
    expect(await activateWaiting(worker(() => {}), 10)).toBe(false);
  });
});
