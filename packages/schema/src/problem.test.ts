import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { Problem } from './index';

function body(status: number, title: string, code: string, extra: Record<string, unknown> = {}) {
  return {
    type: 'about:blank',
    title,
    status,
    detail: code.replaceAll('_', ' '),
    code,
    ...extra,
  };
}

const MEMBERS = ['type', 'title', 'status', 'detail', 'code'] as const;

function without(obj: Record<string, unknown>, member: string): Record<string, unknown> {
  const rest = { ...obj };
  delete rest[member];
  return rest;
}

describe('Problem', () => {
  it('accepts the error bodies the filter builds for each status', () => {
    const bodies = [
      body(400, 'Bad Request', 'bad_body'),
      body(400, 'Bad Request', 'invalid', { field: 'name' }),
      body(402, 'Payment Required', 'payment_required'),
      body(404, 'Not Found', 'not_found'),
      body(409, 'Conflict', 'conflict', { comments: ['one', 'two'] }),
      body(413, 'Payload Too Large', 'payload_too_large'),
      body(502, 'Bad Gateway', 'upstream_failed'),
    ];
    for (const b of bodies) expect(Problem.parse(b)).toEqual(b);
  });

  it('accepts the real account_paused, review_held and billing_failed bodies', () => {
    const rows = [
      { siteId: 'site_1', name: 'Docs', plan: 'pro', ok: true },
      { siteId: 'site_2', name: 'Blog', ok: false, error: 'store_failed_after_billing' },
    ];
    const bodies = [
      body(402, 'Payment Required', 'account_paused'),
      body(409, 'Conflict', 'review_held', { comments: ['one', 'two'] }),
      body(502, 'Bad Gateway', 'billing_failed'),
      body(502, 'Bad Gateway', 'billing_failed', { rows }),
    ];
    for (const b of bodies) expect(Problem.parse(b)).toEqual(b);
  });

  it('describes the Problem schema at its root', () => {
    expect(Problem.description?.trim()).toBeTruthy();
  });

  it('rejects a problem body with a missing or mistyped member', () => {
    const ok = body(404, 'Not Found', 'not_found');
    for (const m of MEMBERS) {
      expect(Problem.safeParse(without(ok, m)).success).toBe(false);
      expect(Problem.safeParse({ ...ok, [m]: m === 'status' ? '404' : 404 }).success).toBe(false);
    }
  });

  it('accepts every generated body with the five members and refuses one without', () => {
    fc.assert(
      fc.property(
        fc.record({
          type: fc.string(),
          title: fc.string(),
          status: fc.integer({ min: 100, max: 599 }),
          detail: fc.string(),
          code: fc.string(),
        }),
        fc.dictionary(
          fc.string({ minLength: 1 }).map((k) => `x-${k}`),
          fc.jsonValue(),
        ),
        fc.constantFrom(...MEMBERS),
        (members, extra, drop) => {
          const full = { ...extra, ...members };
          expect(Problem.safeParse(full).success).toBe(true);
          expect(Problem.safeParse(without(full, drop)).success).toBe(false);
        },
      ),
      { seed: 6148 },
    );
  });
});
