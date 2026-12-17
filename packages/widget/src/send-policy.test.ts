// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChannelAck, ChannelMark, Payload } from '@passback/schema';
import {
  NO_ANSWER,
  SEND_TIMEOUT_MS,
  TOO_LARGE,
  sendMark,
  sendMarks,
  sendReviewMarks,
} from './send';
import { postReview } from './send';
import { startRelayPolicy } from './relay-policy';

const ENDPOINT = 'http://relay.example/mark';
const MIB5 = 5_242_880;
const FIXED = { newId: () => '01HZZZZZZZZZZZZZZZZZZZZZZZ', now: () => new Date(0) };

function basePayload(comment = 'Broken'): Payload {
  return {
    schemaVersion: 1,
    code: { framework: 'react', chain: [{ name: 'Root' }], buildId: 'abc123' },
    element: {
      selectors: [
        { kind: 'css', value: 'button' },
        { kind: 'react', value: 'App > Button' },
      ],
      tag: 'button',
      attrs: {},
      text: 'Click',
      outerHTML: '<button>Click</button>',
    },
    visual: {
      rects: {
        self: { x: 0, y: 0, width: 10, height: 10 },
        parent: { x: 0, y: 0, width: 20, height: 20 },
      },
      styles: {},
      flags: { clipped: false, covered: false, offViewport: false },
    },
    runtime: { url: 'http://localhost/', route: '/' },
    timeline: [],
    environment: {
      ua: 'test-agent',
      viewport: [1024, 768],
      dpr: 1,
      locale: 'en-US',
      tz: 'UTC',
      colorScheme: 'light',
      reducedMotion: false,
    },
    intent: { comment, category: 'functional', annotations: [] },
  };
}

function withHtml(size: number, comment = 'Broken'): Payload {
  const p = basePayload(comment);
  p.element.outerHTML = 'x'.repeat(size);
  return p;
}

const bytes = (s: string) => new TextEncoder().encode(s).length;

type Seen = { body: Uint8Array<ArrayBuffer>; headers: Record<string, string> };

function recorder(status = 202) {
  const seen: Seen[] = [];
  const fetchFn = vi.fn(async (_url: unknown, init?: RequestInit) => {
    const raw = init?.body;
    const body =
      typeof raw === 'string' ? new TextEncoder().encode(raw) : (raw as Uint8Array<ArrayBuffer>);
    seen.push({ body, headers: (init?.headers ?? {}) as Record<string, string> });
    const text =
      init?.headers && (init.headers as Record<string, string>)['content-encoding'] === 'gzip'
        ? await inflate(body)
        : new TextDecoder().decode(body);
    const mark = JSON.parse(text) as ChannelMark;
    const ack: ChannelAck = {
      v: 1,
      batchId: mark.batch?.id ?? '',
      accepted: (mark.batch?.marks ?? []).map((_m, i) => `id${i}`),
      trimmed: [],
    };
    return new Response(JSON.stringify(ack), { status });
  }) as unknown as typeof fetch;
  return { seen, fetchFn };
}

async function inflate(body: Uint8Array<ArrayBuffer>): Promise<string> {
  const stream = new Blob([body]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

const text = (s: Seen) => new TextDecoder().decode(s.body);

/** Payloads whose complete batch body is exactly `total` bytes. */
async function exactly(total: number, count: number, comment = 'm'): Promise<Payload[]> {
  const make = (len: number) =>
    Array.from({ length: count }, (_, i) =>
      withHtml(Math.floor(len / count) + (i < len % count ? 1 : 0), `${comment}${i}`),
    );
  const { seen, fetchFn } = recorder();
  const probe = make(1000);
  await sendMarks({ payloads: probe, endpoint: ENDPOINT, fetchFn, ...FIXED });
  const base = seen[0]?.body.length ?? 0;
  const out = make(1000 + total - base);
  const check = recorder();
  await sendMarks({
    payloads: out,
    endpoint: ENDPOINT,
    fetchFn: check.fetchFn,
    policy: { maxBytes: MIB5, gzip: false },
    ...FIXED,
  });
  expect(check.seen[0]?.body.length).toBe(total);
  return out;
}

function stubCompression(make: () => TransformStream<Uint8Array, Uint8Array>) {
  vi.stubGlobal('CompressionStream', function () {
    return make();
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('send policy', () => {
  it('sends a 200 KiB mark whole with the supplied policy', async () => {
    const payload = withHtml(200_000);
    payload.timeline = Array.from({ length: 20 }, (_, i) => ({
      t: i,
      kind: 'console' as const,
      level: 'error' as const,
      message: 'y'.repeat(50),
    }));
    payload.element.outerHTML = 'x'.repeat(200_000 + 204_800 - bytes(JSON.stringify(payload)));
    expect(bytes(JSON.stringify(payload))).toBe(204_800);
    const policy = { maxBytes: MIB5, gzip: false };
    const one = recorder();
    const fetchSpy = vi.fn(one.fetchFn);
    const r = await sendMark({ payload, endpoint: ENDPOINT, fetchFn: fetchSpy, policy });
    expect(r.ok && r.trimmed).toBe(false);
    expect(JSON.parse(text(one.seen[0] as Seen)).batch.marks).toEqual([payload]);
    const many = recorder();
    const b = await sendMarks({
      payloads: [payload],
      endpoint: ENDPOINT,
      fetchFn: many.fetchFn,
      policy,
    });
    expect(b.ok && b.trimmed).toEqual([false]);
    expect(JSON.parse(text(many.seen[0] as Seen)).batch.marks).toEqual([payload]);
    // Only the one POST per send; no policy GET.
    expect(fetchSpy.mock.calls.every(([, init]) => init?.method === 'POST')).toBe(true);
    expect(many.seen).toHaveLength(1);
  });

  it('gzips a negotiated 100 KiB batch without changing its JSON', async () => {
    const payloads = await exactly(102_400, 2);
    const { seen, fetchFn } = recorder();
    const r = await sendMarks({
      payloads,
      endpoint: ENDPOINT,
      fetchFn,
      policy: { maxBytes: MIB5, gzip: true },
      ...FIXED,
    });
    expect(r.ok && r.ids).toEqual(['id0', 'id1']);
    expect(seen).toHaveLength(1);
    expect(seen[0]?.headers['content-encoding']).toBe('gzip');
    expect(seen[0]?.headers['content-type']).toBe('application/json');
    const json = await inflate(seen[0]?.body as Uint8Array<ArrayBuffer>);
    expect(bytes(json)).toBe(102_400);
    expect((JSON.parse(json) as ChannelMark).batch?.marks).toEqual(payloads);
  });

  it('sends large plain JSON when gzip is disabled or unavailable', async () => {
    const payloads = await exactly(102_400, 2);
    const off = recorder();
    await sendMarks({
      payloads,
      endpoint: ENDPOINT,
      fetchFn: off.fetchFn,
      policy: { maxBytes: MIB5, gzip: false },
      ...FIXED,
    });
    vi.stubGlobal('CompressionStream', undefined);
    const missing = recorder();
    await sendMarks({
      payloads,
      endpoint: ENDPOINT,
      fetchFn: missing.fetchFn,
      policy: { maxBytes: MIB5, gzip: true },
      ...FIXED,
    });
    for (const s of [off.seen[0], missing.seen[0]]) {
      expect(s?.body.length).toBe(102_400);
      expect(s?.headers['content-encoding']).toBeUndefined();
    }
  });

  it('compresses only above 32768 request bytes', async () => {
    const policy = { maxBytes: MIB5, gzip: true };
    const small = recorder();
    await sendMarks({
      payloads: await exactly(32_768, 1),
      endpoint: ENDPOINT,
      fetchFn: small.fetchFn,
      policy,
      ...FIXED,
    });
    expect(small.seen[0]?.headers['content-encoding']).toBeUndefined();
    expect(small.seen[0]?.body.length).toBe(32_768);
    const big = recorder();
    const payloads = await exactly(32_769, 1);
    await sendMarks({ payloads, endpoint: ENDPOINT, fetchFn: big.fetchFn, policy, ...FIXED });
    expect(big.seen[0]?.headers['content-encoding']).toBe('gzip');
    expect(bytes(await inflate(big.seen[0]?.body as Uint8Array<ArrayBuffer>))).toBe(32_769);
  });

  it('fits the complete batch to the announced byte budget', async () => {
    const policy = { maxBytes: 262_144, gzip: false };
    const fits = await exactly(262_144, 2);
    const a = recorder();
    const ra = await sendMarks({
      payloads: fits,
      endpoint: ENDPOINT,
      fetchFn: a.fetchFn,
      policy,
      ...FIXED,
    });
    expect(ra.ok && ra.trimmed).toEqual([false, false]);
    expect(JSON.parse(text(a.seen[0] as Seen)).batch.marks).toEqual(fits);
    const over = await exactly(262_145, 2);
    // The first mark is the larger one; the second must stay whole.
    const b = recorder();
    const rb = await sendMarks({
      payloads: over,
      endpoint: ENDPOINT,
      fetchFn: b.fetchFn,
      policy,
      ...FIXED,
    });
    expect(b.seen[0]?.body.length).toBeLessThanOrEqual(262_144);
    expect(rb.ok && rb.trimmed).toEqual([true, false]);
    const sent = JSON.parse(text(b.seen[0] as Seen)).batch.marks as Payload[];
    expect(sent.map((m) => m.intent.comment)).toEqual(['m0', 'm1']);
    expect(sent[1]).toEqual(over[1]);
  });

  it('keeps legacy budgets and encoding without maxBytes', async () => {
    const policy = { gzip: true } as unknown as { maxBytes: number; gzip: boolean };
    const one = recorder();
    const r = await sendMark({
      payload: withHtml(204_800),
      endpoint: ENDPOINT,
      fetchFn: one.fetchFn,
      policy,
    });
    expect(r.ok && r.trimmed).toBe(true);
    expect(
      bytes(JSON.stringify(JSON.parse(text(one.seen[0] as Seen)).batch.marks[0])),
    ).toBeLessThanOrEqual(51_200);
    expect(one.seen[0]?.headers['content-encoding']).toBeUndefined();
    const two = recorder();
    const b = await sendMarks({
      payloads: [withHtml(40_000, 'a'), withHtml(40_000, 'b')],
      endpoint: ENDPOINT,
      fetchFn: two.fetchFn,
      policy,
    });
    expect(b.ok).toBe(true);
    expect(two.seen[0]?.body.length).toBeLessThanOrEqual(65_536);
    expect(two.seen[0]?.headers['content-encoding']).toBeUndefined();
  });

  it('sends plain JSON when compressed bytes exceed the budget', async () => {
    const payloads = await exactly(102_400, 2);
    stubCompression(
      () =>
        new TransformStream({
          flush(controller) {
            controller.enqueue(new Uint8Array(102_401));
          },
        }),
    );
    const { seen, fetchFn } = recorder();
    const r = await sendMarks({
      payloads,
      endpoint: ENDPOINT,
      fetchFn,
      policy: { maxBytes: 102_400, gzip: true },
      ...FIXED,
    });
    expect(r.ok && r.trimmed).toEqual([false, false]);
    expect(seen).toHaveLength(1);
    expect(seen[0]?.headers['content-encoding']).toBeUndefined();
    expect(seen[0]?.body.length).toBe(102_400);
  });

  it('leaves review budgets and encoding unchanged', async () => {
    const { seen, fetchFn } = recorder(202);
    await sendReviewMarks({
      payloads: [withHtml(40_000, 'a'), withHtml(40_000, 'b')],
      endpoint: ENDPOINT,
      fetchFn,
      review: 'r1',
      // A review send takes no policy; one passed anyway is ignored.
      ...({ policy: { maxBytes: MIB5, gzip: true } } as object),
    });
    expect(seen[0]?.body.length).toBeLessThanOrEqual(65_536);
    expect(seen[0]?.headers['content-encoding']).toBeUndefined();
    const direct = recorder();
    const body = 'z'.repeat(102_400);
    await postReview(direct.fetchFn, ENDPOINT, body).catch(() => undefined);
    expect(direct.seen[0]?.body.length).toBe(102_400);
    expect(direct.seen[0]?.headers['content-encoding']).toBeUndefined();
  });

  it('keeps legacy sending after the shared policy probe fails', async () => {
    // The page's own probe fails: it leaves no policy, and sending asks again for none.
    const probe = vi.fn(async () => {
      throw new Error('offline');
    });
    const script = {
      getAttribute: (n: string) => (n === 'data-passback-endpoint' ? ENDPOINT : null),
    };
    vi.stubGlobal('document', { querySelector: () => script, currentScript: null });
    vi.stubGlobal('window', { fetch: probe });
    startRelayPolicy(document, window);
    await vi.advanceTimersByTimeAsync(0);
    expect(probe).toHaveBeenCalledTimes(1);
    const one = recorder();
    const fetchSpy = vi.fn(one.fetchFn);
    const r = await sendMark({ payload: withHtml(204_800), endpoint: ENDPOINT, fetchFn: fetchSpy });
    expect(r.ok && r.trimmed).toBe(true);
    expect(
      bytes(JSON.stringify(JSON.parse(text(one.seen[0] as Seen)).batch.marks[0])),
    ).toBeLessThanOrEqual(51_200);
    const two = recorder();
    await sendMarks({
      payloads: [withHtml(40_000, 'a'), withHtml(40_000, 'b')],
      endpoint: ENDPOINT,
      fetchFn: two.fetchFn,
    });
    expect(two.seen[0]?.body.length).toBeLessThanOrEqual(65_536);
    expect(two.seen[0]?.headers['content-encoding']).toBeUndefined();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(probe).toHaveBeenCalledTimes(1);
  });

  it('refuses irreducible and over-count batches before posting', async () => {
    const policy = { maxBytes: 262_144, gzip: true };
    const { seen, fetchFn } = recorder();
    const big = withHtml(0);
    big.element.attrs = { a: 'y'.repeat(262_200) };
    const r = await sendMark({ payload: big, endpoint: ENDPOINT, fetchFn, policy });
    expect(r).toEqual({ ok: false, reason: 'rejected', message: TOO_LARGE });
    const many = await sendMarks({
      payloads: Array.from({ length: 21 }, (_, i) => withHtml(10, `s${i}`)),
      endpoint: ENDPOINT,
      fetchFn,
      policy,
    });
    expect(many).toEqual({ ok: false, reason: 'rejected', message: TOO_LARGE });
    expect(seen).toHaveLength(0);
  });

  it('settles failed or stalled compression without a late POST', async () => {
    const payloads = await exactly(102_400, 2);
    const policy = { maxBytes: MIB5, gzip: true };
    const failing = recorder();
    stubCompression(
      () =>
        new TransformStream({
          transform() {
            throw new Error('boom');
          },
        }),
    );
    const failed = await sendMarks({
      payloads,
      endpoint: ENDPOINT,
      fetchFn: failing.fetchFn,
      policy,
    });
    expect(failed).toEqual({ ok: false, reason: 'network', message: NO_ANSWER });
    expect(failing.seen).toHaveLength(0);

    let release: () => void = () => undefined;
    stubCompression(
      () =>
        new TransformStream({
          flush: () => new Promise<void>((resolve) => (release = resolve)),
        }),
    );
    const stalled = recorder();
    const pending = sendMarks({ payloads, endpoint: ENDPOINT, fetchFn: stalled.fetchFn, policy });
    await vi.advanceTimersByTimeAsync(SEND_TIMEOUT_MS);
    expect(await pending).toEqual({ ok: false, reason: 'network', message: NO_ANSWER });
    release();
    await vi.advanceTimersByTimeAsync(100);
    expect(stalled.seen).toHaveLength(0);
  });

  it('preserves relay failures and independent retry after gzip', async () => {
    const payloads = await exactly(102_400, 2);
    const policy = { maxBytes: MIB5, gzip: true };
    const refused = recorder(413);
    const r413 = await sendMarks({
      payloads,
      endpoint: ENDPOINT,
      fetchFn: refused.fetchFn,
      policy,
    });
    expect(r413).toEqual({ ok: false, reason: 'rejected', message: TOO_LARGE });
    expect(refused.seen[0]?.headers['content-encoding']).toBe('gzip');

    const down = vi.fn(async () => {
      throw new TypeError('offline');
    }) as unknown as typeof fetch;
    const rDown = await sendMarks({ payloads, endpoint: ENDPOINT, fetchFn: down, policy });
    expect(rDown).toEqual({ ok: false, reason: 'network', message: NO_ANSWER });
    expect(down).toHaveBeenCalledTimes(1);

    const hang = vi.fn(async (_u: unknown, init?: RequestInit) => {
      const body = new ReadableStream({
        start(c) {
          init?.signal?.addEventListener('abort', () => c.error(new Error('aborted')));
        },
      });
      return new Response(body, { status: 202 });
    }) as unknown as typeof fetch;
    const pending = sendMarks({ payloads, endpoint: ENDPOINT, fetchFn: hang, policy });
    await vi.advanceTimersByTimeAsync(SEND_TIMEOUT_MS);
    expect(await pending).toEqual({ ok: false, reason: 'network', message: NO_ANSWER });

    const ok = recorder();
    const again = await sendMarks({ payloads, endpoint: ENDPOINT, fetchFn: ok.fetchFn, policy });
    expect(again.ok).toBe(true);
    expect(ok.seen).toHaveLength(1);
  });
});
