// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChannelMark } from '@passback/schema';
import { collect } from './collect';
import type { Collector } from './collect';
import { takeEarly } from './collector-loader';
import { EARLY_MAX_ENTRIES, installEarlyRecorder, stopEarlyRecorder } from './early-recorder';

type Scope = { __passback?: Record<string, unknown> };

function hotThatAcks() {
  const handlers = new Map<string, Set<(data: unknown) => void>>();
  const sent: ChannelMark['batch'][] = [];
  return {
    sent,
    send(_event: string, data: unknown) {
      const { batch } = data as ChannelMark;
      sent.push(batch);
      for (const cb of handlers.get('passback:ack') ?? []) {
        cb({ v: 1, batchId: batch.id, accepted: batch.marks.map(() => 'm1'), trimmed: [] });
      }
    },
    on(event: string, cb: (data: unknown) => void) {
      handlers.set(event, (handlers.get(event) ?? new Set()).add(cb));
    },
    off(event: string, cb: (data: unknown) => void) {
      handlers.get(event)?.delete(cb);
    },
  };
}

let collector: Collector | undefined;
const nativeFetch = window.fetch;

beforeEach(() => {
  document.body.innerHTML =
    '<button id="go">Go</button><input id="name" type="text"><table><tr><td id="cell">Ada Lovelace</td><td id="other">Grace Hopper</td></tr></table>';
  (window as unknown as Scope).__passback = {};
});

afterEach(() => {
  collector?.dispose();
  collector = undefined;
  stopEarlyRecorder(window);
  window.fetch = nativeFetch;
  delete (window as unknown as Scope).__passback;
  vi.restoreAllMocks();
});

describe('the early recorder', () => {
  it('errors, warnings, requests and clicks before the widget opens reach the first mark', async () => {
    window.fetch = vi.fn(async (input: RequestInfo | URL) =>
      String(input).includes('missing')
        ? new Response('nope', { status: 404 })
        : new Response('{"rows":[{"name":"Ada Lovelace"},{"name":"Grace Hopper"}]}', {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
    ) as typeof fetch;
    const quiet = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const quietError = vi.spyOn(console, 'error').mockImplementation(() => {});
    installEarlyRecorder(window);

    console.warn('before-warning');
    console.error(new Error('before-error'));
    await window.fetch('/missing.json');
    await window.fetch('/rows.json');
    await window.fetch(
      'https://files.example.test/report.pdf?X-Amz-Signature=deadbeef42&X-Amz-Expires=600#p2',
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
    document.getElementById('go')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    // The widget opens: the collector takes the buffer, then records on its own.
    const early = takeEarly<NonNullable<Parameters<typeof collect>[0]['early']>>(window);
    expect(early?.entries.length).toBeGreaterThan(0);
    const hot = hotThatAcks();
    collector = collect({ win: window, hot, early, onStatus: () => {} });
    await collector.send(document.getElementById('go')!, 'Broken');
    // Every mark, not only the first, finds the response the page loaded its rows from.
    await collector.send(document.getElementById('cell')!, 'First cell');
    await collector.send(document.getElementById('other')!, 'Second cell');

    const timeline = hot.sent[0]!.marks[0]!.timeline;
    const kinds = timeline.map((e) => e.kind);
    expect(timeline.some((e) => e.kind === 'console' && e.message === 'before-warning')).toBe(true);
    expect(timeline.some((e) => e.kind === 'console' && e.message === 'before-error')).toBe(true);
    expect(
      timeline.some((e) => e.kind === 'network' && e.url === '/missing.json' && e.status === 404),
    ).toBe(true);
    expect(
      timeline.some((e) => e.kind === 'network' && e.url === '/rows.json' && e.status === 200),
    ).toBe(true);
    expect(timeline.some((e) => e.kind === 'action' && e.type === 'click')).toBe(true);
    // A presigned address keeps its path and query keys, never the signature.
    expect(
      timeline.some(
        (e) =>
          e.kind === 'network' &&
          e.url === 'https://files.example.test/report.pdf?X-Amz-Signature&X-Amz-Expires',
      ),
    ).toBe(true);
    expect(JSON.stringify(hot.sent)).not.toContain('deadbeef42');
    expect(hot.sent).toHaveLength(3);
    expect(JSON.stringify(hot.sent[1]!.marks[0])).toContain('GET /rows.json → *[0].*');
    expect(JSON.stringify(hot.sent[2]!.marks[0])).toContain('GET /rows.json → *[1].*');
    // Oldest first, and the early entries come before the collector's own.
    expect(kinds.indexOf('console')).toBeLessThan(kinds.lastIndexOf('action'));
    // The early recorder is gone: a second take has nothing.
    expect(takeEarly<{ entries: unknown[] }>(window)?.entries ?? []).toEqual([]);
    expect(quiet).toHaveBeenCalled();
    expect(quietError).toHaveBeenCalled();
  });

  it('the early recorder keeps a bounded buffer and masks inputs', () => {
    const quiet = vi.spyOn(console, 'warn').mockImplementation(() => {});
    installEarlyRecorder(window);
    const field = document.getElementById('name') as HTMLInputElement;
    field.value = 'secret-typed-value';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    for (let i = 0; i < EARLY_MAX_ENTRIES + 50; i++) console.warn(`warn ${i}`);
    console.warn('x'.repeat(10_000));
    // The last input stays in the buffer, so its masking is checked, not its eviction.
    field.dispatchEvent(new Event('input', { bubbles: true }));

    const taken = takeEarly<{ entries: { entry: { kind: string; type?: string } }[] }>(window)!;
    expect(taken.entries.length).toBeLessThanOrEqual(EARLY_MAX_ENTRIES);
    expect(taken.entries.at(-1)!.entry).toMatchObject({ kind: 'action', type: 'input' });
    const text = JSON.stringify(taken.entries);
    expect(text).not.toContain('secret-typed-value');
    expect(text).toContain('warn ' + (EARLY_MAX_ENTRIES + 49));
    expect(text).not.toContain('warn 0"');
    expect(text.length).toBeLessThan(80_000);
    expect(quiet).toHaveBeenCalled();
  });
});
