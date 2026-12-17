import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { jsonSchemaOf } from './json-schema';
import { IngestErrorBody } from './index';

const NAMES = [
  'ScreenshotPolicyAnswer',
  'ScreenshotUploadAnswer',
  'VoiceAvailabilityAnswer',
  'VoiceTranscriptionAnswer',
  'IngestError',
  'IngestAck',
  'IngestErrorBody',
  'ReviewReadRequest',
  'ReviewOverruleRequest',
  'ReviewFinishRequest',
  'ReviewSession',
  'ReviewOverruleAnswer',
  'ReviewFinishAnswer',
  'ReviewRefusal',
] as const;

function described(node: unknown): boolean {
  const d = (node as { description?: unknown } | null)?.description;
  return typeof d === 'string' && d.trim() !== '';
}

/** Names of every property, at every nesting level, that carries no description. */
function undescribed(node: unknown, path: string): string[] {
  if (node === null || typeof node !== 'object') return [];
  const n = node as Record<string, unknown>;
  const missing: string[] = [];
  for (const [key, child] of Object.entries((n.properties ?? {}) as Record<string, unknown>)) {
    if (!described(child)) missing.push(`${path}.${key}`);
    missing.push(...undescribed(child, `${path}.${key}`));
  }
  for (const key of ['oneOf', 'anyOf', 'allOf'] as const) {
    ((n[key] ?? []) as unknown[]).forEach((b, i) =>
      missing.push(...undescribed(b, `${path}.${key}[${i}]`)),
    );
  }
  for (const key of ['items', 'additionalProperties'] as const) {
    if (n[key] !== undefined) missing.push(...undescribed(n[key], `${path}[${key}]`));
  }
  return missing;
}

describe('ingest and review answer descriptions', () => {
  it('describes every schema and nested property of the ingest and review answers', () => {
    for (const name of NAMES) {
      for (const direction of ['input', 'output'] as const) {
        const json = jsonSchemaOf(name, direction);
        expect(described(json), `${name} ${direction} root`).toBe(true);
        expect(undescribed(json, name), `${name} ${direction}`).toEqual([]);
      }
    }
  });

  it('keeps every generated ingest error body valid against its schema', () => {
    const word = fc.string({ minLength: 1, maxLength: 20 });
    const other = word.filter((c) => c !== 'bad_text' && c !== 'text_too_long');
    fc.assert(
      fc.property(
        fc.oneof(
          fc.record({ code: fc.constantFrom('bad_text', 'text_too_long'), field: word }),
          fc.record({ code: other }),
          fc.record({ code: other, field: word, resetsAt: word }),
          fc.record({
            code: fc.constant('quota_exceeded'),
            resetsAt: fc
              .integer({ min: 0, max: 4_102_444_800_000 })
              .map((ms) => new Date(ms).toISOString()),
          }),
        ),
        (body) => {
          expect(IngestErrorBody.safeParse(body).success).toBe(true);
        },
      ),
      { seed: 6198 },
    );
    expect(IngestErrorBody.safeParse({ code: 'bad_text' }).success).toBe(false);
  });
});
