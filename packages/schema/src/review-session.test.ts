import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  ReviewFinishAnswer,
  ReviewFinishRequest,
  ReviewOverruleAnswer,
  ReviewOverruleRequest,
  ReviewReadRequest,
  ReviewRefusal,
  ReviewSession,
} from './index';

const REVIEW = 'abcdefghijklmnopqrstuvwxyz'.slice(0, 26);

const session = {
  v: 1,
  state: 'open',
  title: 'Price tag',
  version: 'v3',
  round: 2,
  check: 'c1',
  labels: [{ key: 'bug', label: 'Bug' }],
  finish: [{ key: 'send_back', label: 'Send back', enabled: true }],
  featureUrl: 'https://tracker.example.test/feature/1',
  expiresAt: '2026-09-19T14:00:00Z',
  cursor: 'cur',
  comments: [
    {
      id: '1',
      mark: 'm1',
      text: 'gap',
      label: null,
      status: 'open',
      tone: 'plain',
      overruled: false,
    },
  ],
};

describe('review session schemas', () => {
  it('accepts the documented review session bodies and answers', () => {
    expect(ReviewReadRequest.safeParse({ v: 1, review: REVIEW }).success).toBe(true);
    expect(ReviewReadRequest.safeParse({ v: 1, review: REVIEW, after: 'x' }).success).toBe(true);
    expect(
      ReviewOverruleRequest.safeParse({ v: 1, review: REVIEW, comment: 'c', label: 'l' }).success,
    ).toBe(true);
    expect(
      ReviewFinishRequest.safeParse({
        v: 1,
        review: REVIEW,
        finish: 'send_back',
        finish_id: 'f1',
        checks: [{ comment: 'c', verdict: 'still_wrong' }],
      }).success,
    ).toBe(true);
    expect(ReviewSession.safeParse(session).success).toBe(true);
    expect(ReviewOverruleAnswer.safeParse({ v: 1, comment: 'c', status: 'open' }).success).toBe(
      true,
    );
    expect(
      ReviewFinishAnswer.safeParse({ v: 1, summary: [{ label: 'Sent', value: '2' }] }).success,
    ).toBe(true);
    for (const code of [
      'bad_review',
      'review_not_found',
      'review_finished',
      'review_expired',
      'file_failed',
    ]) {
      expect(ReviewRefusal.safeParse({ code }).success).toBe(true);
    }
    expect(ReviewRefusal.parse({ code: 'review_held' })).toEqual({
      code: 'review_held',
      comments: [],
    });
    expect(ReviewRefusal.parse({ code: 'review_held', comments: ['a'] })).toEqual({
      code: 'review_held',
      comments: ['a'],
    });
  });

  it('rejects a review body over its limits or without its required field', () => {
    expect(ReviewReadRequest.safeParse({ v: 1 }).success).toBe(false);
    expect(ReviewReadRequest.safeParse({ v: 2, review: REVIEW }).success).toBe(false);
    expect(ReviewReadRequest.safeParse({ v: 1, review: 5 }).success).toBe(false);
    expect(
      ReviewReadRequest.safeParse({ v: 1, review: REVIEW, after: 'x'.repeat(129) }).success,
    ).toBe(false);
    const over = { v: 1, review: REVIEW, comment: 'c', label: 'x'.repeat(65) };
    expect(ReviewOverruleRequest.safeParse(over).success).toBe(false);
    expect(ReviewOverruleRequest.safeParse({ ...over, label: '' }).success).toBe(false);
    const finish = { v: 1, review: REVIEW, finish: 'send_back', finish_id: 'f' };
    expect(ReviewFinishRequest.safeParse({ ...finish, finish: 'pass' }).success).toBe(false);
    expect(ReviewFinishRequest.safeParse({ ...finish, finish_id: 'x'.repeat(65) }).success).toBe(
      false,
    );
    const check = { comment: 'c', verdict: 'fixed' };
    expect(
      ReviewFinishRequest.safeParse({ ...finish, checks: Array(201).fill(check) }).success,
    ).toBe(false);
    expect(
      ReviewFinishRequest.safeParse({ ...finish, checks: [{ comment: 'c', verdict: 'x' }] })
        .success,
    ).toBe(false);
    expect(ReviewSession.safeParse({ ...session, cursor: undefined }).success).toBe(false);
    expect(ReviewSession.safeParse({ ...session, round: '2' }).success).toBe(false);
    expect(ReviewRefusal.safeParse({ code: 'nope' }).success).toBe(false);
  });

  it('round-trips every generated review session through its schema', () => {
    const comment = fc.record({
      id: fc.string(),
      mark: fc.string(),
      text: fc.string(),
      label: fc.option(fc.string(), { nil: null }),
      status: fc.string(),
      tone: fc.constantFrom('plain' as const, 'ask' as const),
      overruled: fc.boolean(),
    });
    const gen = fc.record({
      v: fc.constant(1 as const),
      state: fc.constant('open' as const),
      title: fc.string(),
      version: fc.string(),
      round: fc.integer({ min: 1, max: 1000 }),
      check: fc.string(),
      labels: fc.array(fc.record({ key: fc.string(), label: fc.string() })),
      finish: fc.array(
        fc.record({
          key: fc.constant('send_back' as const),
          label: fc.string(),
          enabled: fc.boolean(),
        }),
      ),
      featureUrl: fc.string(),
      expiresAt: fc.string(),
      cursor: fc.string(),
      comments: fc.array(comment),
    });
    fc.assert(
      fc.property(gen, (value) => {
        const parsed = ReviewSession.parse(value);
        expect(parsed).toEqual(value);
        expect(ReviewSession.parse(JSON.parse(JSON.stringify(parsed)))).toEqual(value);
      }),
    );
  });
});
