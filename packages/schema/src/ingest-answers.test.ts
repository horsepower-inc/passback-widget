import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { z } from 'zod';
import {
  IngestAck,
  IngestErrorBody,
  ScreenshotPolicyAnswer,
  ScreenshotUploadAnswer,
  VoiceAvailabilityAnswer,
  VoiceTranscriptionAnswer,
} from './index';

describe('ingest answer schemas', () => {
  it('accepts the documented screenshot, voice and ingest answers', () => {
    expect(
      ScreenshotPolicyAnswer.safeParse({
        screenshots: true,
        drawings: false,
        maxBytes: 262144,
        gzip: true,
      }).success,
    ).toBe(true);
    expect(
      ScreenshotUploadAnswer.safeParse({ id: 'a1', mime: 'image/png', bytes: 10 }).success,
    ).toBe(true);
    expect(VoiceAvailabilityAnswer.safeParse({ voice: false }).success).toBe(true);
    expect(VoiceTranscriptionAnswer.safeParse({ text: 'hello' }).success).toBe(true);
    expect(
      IngestAck.safeParse({
        v: 1,
        ok: true,
        ref: 'PROJ-1',
        batchId: 'b1',
        accepted: ['PROJ-1'],
        trimmed: [],
      }).success,
    ).toBe(true);
    expect(
      IngestAck.safeParse({
        v: 1,
        ok: true,
        duplicate: true,
        accepted: [],
        trimmed: [],
        error: { code: 'duplicate', message: 'this mark was already filed' },
      }).success,
    ).toBe(true);
    expect(
      IngestAck.safeParse({
        v: 1,
        ok: false,
        ref: 'PROJ-2',
        batchId: 'b2',
        accepted: ['PROJ-2'],
        trimmed: [],
        filed: 1,
        total: 2,
        error: { code: 'partial', message: 'filed 1 of 2 marks' },
      }).success,
    ).toBe(true);
    expect(IngestErrorBody.safeParse({ code: 'bad_text', field: 'marks.0.intent' }).success).toBe(
      true,
    );
    expect(IngestErrorBody.safeParse({ code: 'file_failed' }).success).toBe(true);
  });

  it('rejects an ingest answer with a wrong type or a missing field', () => {
    expect(
      ScreenshotPolicyAnswer.safeParse({ screenshots: true, drawings: true, maxBytes: 1 }).success,
    ).toBe(false);
    expect(
      ScreenshotPolicyAnswer.safeParse({
        screenshots: true,
        drawings: true,
        maxBytes: 1,
        gzip: false,
      }).success,
    ).toBe(false);
    expect(
      ScreenshotPolicyAnswer.safeParse({
        screenshots: 'yes',
        drawings: true,
        maxBytes: 1,
        gzip: true,
      }).success,
    ).toBe(false);
    expect(ScreenshotUploadAnswer.safeParse({ id: 'a', mime: 'image/png' }).success).toBe(false);
    expect(VoiceAvailabilityAnswer.safeParse({ voice: 'true' }).success).toBe(false);
    expect(VoiceTranscriptionAnswer.safeParse({}).success).toBe(false);
    expect(IngestAck.safeParse({ v: 1, ok: true, accepted: [] }).success).toBe(false);
    expect(IngestAck.safeParse({ v: 1, ok: 'true', accepted: [], trimmed: [] }).success).toBe(
      false,
    );
    expect(IngestErrorBody.safeParse({ field: 'x' }).success).toBe(false);
    expect(IngestErrorBody.safeParse({ code: 4 }).success).toBe(false);
  });

  const without = (body: Record<string, unknown>, key: string): Record<string, unknown> => {
    const rest = { ...body };
    delete rest[key];
    return rest;
  };

  it('refuses an ordinary or partial acknowledgment with a missing member', () => {
    const base = { v: 1, accepted: [], trimmed: [] };
    const error = { code: 'partial', message: 'filed 1 of 2 marks' };
    expect(IngestAck.safeParse({ ...base, ok: true, ref: 'P-1' }).success).toBe(false);
    expect(IngestAck.safeParse({ ...base, ok: true }).success).toBe(false);
    const partial = { ...base, ok: false, ref: 'P-1', batchId: 'b', filed: 1, total: 2, error };
    expect(IngestAck.safeParse(partial).success).toBe(true);
    for (const key of ['ref', 'batchId', 'filed', 'total']) {
      expect(IngestAck.safeParse(without(partial, key)).success).toBe(false);
    }
    expect(IngestAck.safeParse(without(partial, 'error')).success).toBe(false);
  });

  it('requires field on bad_text and text_too_long', () => {
    expect(IngestErrorBody.safeParse({ code: 'bad_text' }).success).toBe(false);
    expect(IngestErrorBody.safeParse({ code: 'text_too_long' }).success).toBe(false);
    expect(
      IngestErrorBody.safeParse({ code: 'text_too_long', field: 'marks.0.intent' }).success,
    ).toBe(true);
  });

  // A filed or lab body with trimmed: [] and its ref or lab removed is byte for byte the review
  // answer, so the bodies that must be refused trim something.
  it('refuses a filed acknowledgment without ref', () => {
    const filed = { v: 1, ok: true, ref: 'P-1', batchId: 'b', accepted: ['P-1'], trimmed: ['P-1'] };
    expect(IngestAck.safeParse(filed).success).toBe(true);
    expect(IngestAck.safeParse(without(filed, 'ref')).success).toBe(false);
  });

  it('accepts the review acknowledgment and nothing beyond it', () => {
    const review = { v: 1, ok: true, batchId: 'b', accepted: ['10001', '10002'], trimmed: [] };
    expect(IngestAck.parse(review)).toEqual(review);
    expect(IngestAck.safeParse({ ...review, trimmed: ['10001'] }).success).toBe(false);
    expect(IngestAck.safeParse({ ...review, extra: 1 }).success).toBe(false);
    expect(IngestAck.safeParse(without(review, 'batchId')).success).toBe(false);
  });

  const labPayload = {
    batchId: 'b',
    message: { title: 'Lab', body: '' },
    renderings: { jira: { issues: [], comments: [], payloads: [] } },
    payloadJson: { id: 'b' },
  };

  it('accepts the lab acknowledgment with its lab payload', () => {
    const ack = {
      v: 1,
      ok: true,
      batchId: 'b',
      accepted: ['b:0'],
      trimmed: ['b:0'],
      lab: labPayload,
    };
    const parsed = IngestAck.parse(ack);
    expect(parsed).toEqual(ack);
    expect(IngestAck.safeParse(without(ack, 'lab')).success).toBe(false);
    for (const key of ['batchId', 'message', 'renderings', 'payloadJson']) {
      expect(IngestAck.safeParse({ ...ack, lab: without(labPayload, key) }).success).toBe(false);
    }
  });

  it('publishes field as required for bad_text and text_too_long in the JSON Schema', () => {
    const schema = z.toJSONSchema(IngestErrorBody) as unknown as {
      anyOf: { properties: { code: { enum?: string[] } }; required?: string[] }[];
    };
    const text = schema.anyOf.find((b) => b.properties.code.enum !== undefined);
    expect(text?.properties.code.enum).toEqual(['bad_text', 'text_too_long']);
    expect(text?.required).toContain('field');
    const other = schema.anyOf.find((b) => b !== text);
    expect(other?.required ?? []).not.toContain('field');
    const pattern = new RegExp(
      (other?.properties.code as { pattern?: string } | undefined)?.pattern ?? '$^',
    );
    expect(pattern.test('bad_text')).toBe(false);
    expect(pattern.test('text_too_long')).toBe(false);
    expect(pattern.test('file_failed')).toBe(true);
  });

  it('keeps resetsAt on a quota_exceeded answer', () => {
    const parsed = IngestErrorBody.parse({
      code: 'quota_exceeded',
      resetsAt: '2026-11-01T00:00:00.000Z',
    });
    expect(parsed).toEqual({ code: 'quota_exceeded', resetsAt: '2026-11-01T00:00:00.000Z' });
  });

  it('refuses every acknowledgment variant with a required member removed, the 422 refusal included', () => {
    const id = fc.string({ minLength: 1 });
    const count = fc.nat();
    const ids = fc.array(id);
    // trimmed is never empty here: an empty one with ref or lab removed is the review answer.
    const common = { v: fc.constant(1), accepted: ids, trimmed: fc.array(id, { minLength: 1 }) };
    const variants: { arb: fc.Arbitrary<Record<string, unknown>>; required: string[] }[] = [
      {
        arb: fc.record({ ...common, ok: fc.constant(true), ref: id, batchId: id }),
        required: ['ref', 'batchId'],
      },
      {
        arb: fc.record({
          v: fc.constant(1),
          ok: fc.constant(true),
          batchId: id,
          accepted: ids,
          trimmed: fc.constant([]),
        }),
        required: ['batchId'],
      },
      {
        arb: fc.record({
          ...common,
          ok: fc.constant(true),
          batchId: id,
          lab: fc.record({
            batchId: id,
            message: fc.record({ title: fc.string(), body: fc.string() }),
            renderings: fc.constant(labPayload.renderings),
            payloadJson: fc.record({ id }),
          }),
        }),
        required: ['batchId', 'lab'],
      },
      {
        arb: fc.record({ ...common, ok: fc.constant(true), duplicate: fc.constant(true) }),
        required: ['duplicate'],
      },
      {
        arb: fc.record({
          ...common,
          ok: fc.constant(false),
          error: fc.record({ code: id, message: fc.string() }),
        }),
        required: ['error'],
      },
      {
        arb: fc.record({
          ...common,
          ok: fc.constant(false),
          ref: id,
          batchId: id,
          filed: count,
          total: count,
          error: fc.record({ code: id, message: fc.string() }),
        }),
        required: ['ref', 'batchId', 'filed', 'total', 'error'],
      },
    ];
    for (const { arb, required } of variants) {
      fc.assert(
        fc.property(arb, (body) => {
          expect(IngestAck.safeParse(body).success).toBe(true);
          for (const key of [...required, 'ok', 'trimmed']) {
            expect(IngestAck.safeParse(without(body, key)).success).toBe(false);
          }
        }),
      );
    }
  });
});
