// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assemblePayload } from './assemble';
import { watchNetwork } from './network';
import { WINDOW_MS } from './ring';
import { startTimeline, type TimelineHandle } from './timeline';
import { traceValue } from './value-trace';

const json = (body: unknown): Response =>
  new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

let stop: (() => void) | undefined;

beforeEach(() => {
  (window as unknown as { happyDOM: { setURL(u: string): void } }).happyDOM.setURL(
    'https://app.test/dash',
  );
  document.body.innerHTML = '<div id="el">98</div>';
});

afterEach(() => {
  stop?.();
  stop = undefined;
});

describe('value trace: recent JSON responses', () => {
  it('a value found in a recent JSON response adds the request and the body path to the trace', async () => {
    const sessions = Array.from({ length: 12 }, (_, i) => (i === 11 ? 98 : i));
    window.fetch = vi
      .fn()
      .mockResolvedValueOnce(json({ sessions }))
      .mockResolvedValueOnce(json({ total: 98 }))
      .mockResolvedValueOnce(
        new Response('{"x":98}', { headers: { 'content-type': 'text/plain' } }),
      )
      .mockResolvedValueOnce(json({ x: 98 }));
    stop = watchNetwork(
      window,
      () => {},
      () => 0,
    );
    await window.fetch('/api/stats?token=secret&page=2');
    await settle();
    await window.fetch('/api/total');
    await settle();
    await window.fetch('/api/text');
    await settle();
    // cross-origin: never kept
    await window.fetch('https://other.test/api/x');
    await settle();

    const el = document.getElementById('el')!;
    expect(traceValue(el, undefined, undefined)).toEqual([
      'GET /api/stats?token&page → *[11]',
      'GET /api/total → *',
    ]);
  });

  it('a key of a response body never leaves the page, only its position', async () => {
    window.fetch = vi.fn().mockResolvedValue(json({ counts: { AliceSmith: 98 } }));
    stop = watchNetwork(
      window,
      () => {},
      () => 0,
    );
    await window.fetch('/api/counts');
    await settle();

    const trace = traceValue(document.getElementById('el')!, undefined, undefined);
    expect(trace).toEqual(['GET /api/counts → *.*']);
    expect(JSON.stringify(trace)).not.toContain('AliceSmith');
  });

  it('a mark takes the bodies: the next mark does not match the responses the first one saw', async () => {
    window.fetch = vi.fn().mockResolvedValue(json({ total: 98 }));
    stop = watchNetwork(
      window,
      () => {},
      () => 0,
    );
    await window.fetch('/api/total');
    await settle();
    const el = document.getElementById('el')!;

    expect(traceValue(el, undefined, undefined)).toEqual(['GET /api/total → *']);
    expect(traceValue(el, undefined, undefined)).toBeUndefined();
  });

  it('a mark whose text is not a value still drops the bodies', async () => {
    window.fetch = vi.fn().mockResolvedValue(json({ total: 98 }));
    stop = watchNetwork(
      window,
      () => {},
      () => 0,
    );
    await window.fetch('/api/total');
    await settle();
    document.body.innerHTML = '<div id="prose">a  long  sentence</div><div id="el">98</div>';

    expect(traceValue(document.getElementById('prose')!, undefined, undefined)).toBeUndefined();
    expect(traceValue(document.getElementById('el')!, undefined, undefined)).toBeUndefined();
  });

  it('bodies older than the timeline window are not matched', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    try {
      window.fetch = vi.fn().mockResolvedValue(json({ total: 98 }));
      stop = watchNetwork(
        window,
        () => {},
        () => 0,
      );
      await window.fetch('/api/total');
      await settle();
      now.mockReturnValue(1_000_000 + WINDOW_MS + 1);

      expect(traceValue(document.getElementById('el')!, undefined, undefined)).toBeUndefined();
    } finally {
      now.mockRestore();
    }
  });

  it('response bodies never appear in the payload', async () => {
    window.fetch = vi.fn().mockResolvedValue(json({ total: 98, note: 'zebra-unique-note' }));
    const handle: TimelineHandle = startTimeline(window);
    try {
      await window.fetch('/api/total');
      await settle();
      const el = document.getElementById('el')!;
      const payload = assemblePayload({
        el,
        comment: 'wrong number',
        win: window,
        timeline: handle.snapshot(),
        getters: {},
        measure: () => ({ width: 0 }),
      } as unknown as Parameters<typeof assemblePayload>[0]);
      const text = JSON.stringify(payload);
      expect(payload.runtime.trace).toEqual(['GET /api/total → *']);
      expect(text).not.toContain('zebra-unique-note');
      expect(text).not.toContain('"total":98');
    } finally {
      handle.stop();
    }
  });
});
