import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { BILLING_INTERVALS, BillingIntervalAnswer, StripeWebhookEvent, WebhookAck } from './index';
import { jsonSchemaOf } from './json-schema';

const NAMES = ['BillingIntervalAnswer', 'WebhookAck'] as const;

function text(node: unknown): string {
  const d = (node as { description?: unknown } | undefined)?.description;
  return typeof d === 'string' ? d.trim() : '';
}

describe('billing answers', () => {
  it('describes the interval answer and the webhook acknowledgement and every property', () => {
    for (const name of NAMES) {
      for (const direction of ['input', 'output'] as const) {
        const json = jsonSchemaOf(name, direction) as {
          properties?: Record<string, unknown>;
        };
        expect(text(json), `${name} root`).not.toBe('');
        const props = Object.entries(json.properties ?? {});
        expect(props.length).toBeGreaterThan(0);
        for (const [key, child] of props) expect(text(child), `${name}.${key}`).not.toBe('');
      }
    }
  });

  it('accepts every generated answer of the controllers and rejects any other member', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...BILLING_INTERVALS),
        fc.string().filter((k) => k !== 'interval'),
        fc.anything(),
        (interval, extra, other) => {
          expect(BillingIntervalAnswer.safeParse({ interval }).success).toBe(true);
          expect(BillingIntervalAnswer.safeParse({ interval, [extra]: 1 }).success).toBe(false);
          expect(BillingIntervalAnswer.safeParse({ interval: other }).success).toBe(
            other === 'month' || other === 'year',
          );
        },
      ),
      { seed: 6208 },
    );
    fc.assert(
      fc.property(
        fc.string().filter((k) => k !== 'received'),
        fc.anything().filter((v) => v !== true),
        (extra, other) => {
          expect(WebhookAck.safeParse({ received: true }).success).toBe(true);
          expect(WebhookAck.safeParse({ received: true, [extra]: 1 }).success).toBe(false);
          expect(WebhookAck.safeParse({ received: other }).success).toBe(false);
          expect(WebhookAck.safeParse({}).success).toBe(false);
        },
      ),
      { seed: 6208 },
    );
  });

  it('describes the payment webhook event and every property', () => {
    for (const direction of ['input', 'output'] as const) {
      const json = jsonSchemaOf('StripeWebhookEvent', direction) as {
        properties?: Record<string, { properties?: Record<string, unknown> }>;
      };
      expect(text(json), 'root').not.toBe('');
      expect(Object.keys(json.properties ?? {}).sort()).toEqual(['created', 'data', 'type']);
      for (const [key, child] of Object.entries(json.properties ?? {})) {
        expect(text(child), key).not.toBe('');
      }
      const object = json.properties?.data?.properties?.object;
      expect(text(object), 'data.object').not.toBe('');
    }
  });

  it('accepts every generated event with extra members and rejects one without a type, a creation time or a data object', () => {
    fc.assert(
      fc.property(
        fc.string(),
        fc.integer({ min: 0, max: 4_000_000_000 }),
        fc.dictionary(
          fc.string().filter((k) => k !== 'type'),
          fc.jsonValue(),
        ),
        fc.dictionary(fc.string(), fc.jsonValue()),
        fc.string().filter((k) => !['type', 'created', 'data'].includes(k)),
        (type, created, object, extraData, extra) => {
          const data = { ...extraData, object };
          const event = { type, created, data, [extra]: 1 };
          const parsed = StripeWebhookEvent.safeParse(event);
          expect(parsed.success).toBe(true);
          expect(parsed.data).toMatchObject({ [extra]: 1, type, created });
          expect(StripeWebhookEvent.safeParse({ created, data }).success).toBe(false);
          expect(StripeWebhookEvent.safeParse({ type, data }).success).toBe(false);
          expect(StripeWebhookEvent.safeParse({ type, created }).success).toBe(false);
          expect(StripeWebhookEvent.safeParse({ type, created, data: {} }).success).toBe(false);
        },
      ),
      { seed: 6212 },
    );
  });
});
