import { describe, expect, it } from 'vitest';
import { activateWaiting, updateChecker, type WaitingWorker } from '../src/platform/swUpdate';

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

describe('поиск новой версии', () => {
  it('несколько событий одного возврата — одна проверка, следующий возврат — новая', async () => {
    let time = 0;
    let calls = 0;
    const check = updateChecker(async () => void calls++, () => time);
    await Promise.all([check(), check()]);
    time = 1000;
    await check();
    expect(calls).toBe(1);
    time = 10_000;
    expect(await check()).toBe(true);
    expect(calls).toBe(2);
  });

  it('без сети не падает и пробует снова', async () => {
    let time = 0;
    let ok = false;
    const check = updateChecker(() => (ok ? Promise.resolve() : Promise.reject(new Error('offline'))), () => time);
    expect(await check()).toBe(false);
    ok = true;
    time = 10_000;
    expect(await check()).toBe(true);
  });
});
