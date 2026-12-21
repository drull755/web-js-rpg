/// <reference lib="webworker" />
/** Web Worker генерации карт. Протокол: WorkerRequest → WorkerResponse (см. index.ts). */
import { generateLocation, type WorkerRequest, type WorkerResponse } from './generate';

const ctx = self as unknown as DedicatedWorkerGlobalScope;

ctx.onmessage = (ev: MessageEvent<WorkerRequest>) => {
  const { id, params } = ev.data;
  let res: WorkerResponse;
  try {
    const map = generateLocation(params);
    res = { id, ok: true, map };
    ctx.postMessage(res, [map.ground.buffer, map.props.buffer]);
  } catch (e) {
    res = { id, ok: false, error: e instanceof Error ? e.message : String(e) };
    ctx.postMessage(res);
  }
};
