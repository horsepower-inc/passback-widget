import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import * as billing from './billing';
import { jsonSchemaNames, jsonSchemaOf } from './json-schema';

const NAMES = Object.entries(billing)
  .flatMap(([name, value]) => (value instanceof z.ZodType ? [name] : []))
  .sort();

function described(node: unknown): boolean {
  const d = (node as { description?: unknown } | undefined)?.description;
  return typeof d === 'string' && d.trim() !== '';
}

function missing(node: unknown, path: string, out: string[]): void {
  if (!node || typeof node !== 'object') return;
  const n = node as { properties?: Record<string, unknown>; items?: unknown; anyOf?: unknown[] };
  for (const branch of n.anyOf ?? []) missing(branch, path, out);
  for (const [key, child] of Object.entries(n.properties ?? {})) {
    if (!described(child)) out.push(`${path}.${key}`);
    missing(child, `${path}.${key}`, out);
  }
  if (n.items) {
    if (!described(n.items)) out.push(`${path}[]`);
    missing(n.items, `${path}[]`, out);
  }
}

describe('billing schemas', () => {
  it('covers the schemas of the file', () => {
    expect(NAMES).toEqual(
      expect.arrayContaining(['BillingView', 'InvoiceView', 'BillingSiteLine', 'BillingRedirect']),
    );
  });

  it('names every billing schema in the registry and fails when one is missing', () => {
    const exported = new Set(jsonSchemaNames());
    const absent = NAMES.filter((name) => !exported.has(name));
    expect(absent, `billing schemas missing from the registry: ${absent.join(', ')}`).toEqual([]);
  });

  it('lists the interval values and the account states in the descriptions', () => {
    const view = jsonSchemaOf('BillingView', 'output') as {
      properties: Record<string, { description?: string }>;
    };
    const interval = view.properties.interval?.description ?? '';
    for (const value of billing.BILLING_INTERVALS) expect(interval).toContain(value);
    const state = view.properties.state?.description ?? '';
    for (const value of billing.ACCOUNT_STATES) expect(state).toContain(value);
  });

  it('describes every schema and nested property of the billing schemas', () => {
    const gaps: string[] = [];
    for (const name of NAMES) {
      for (const direction of ['input', 'output'] as const) {
        const json = jsonSchemaOf(name, direction);
        if (!described(json)) gaps.push(`${name} (${direction}) root`);
        missing(json, `${name} (${direction})`, gaps);
      }
    }
    expect(gaps).toEqual([]);
  });

  it('keeps every generated billing view valid against its schema', () => {
    const when = fc
      .date({ noInvalidDate: true, min: new Date(0), max: new Date(4e12) })
      .map((d) => d.toISOString());
    const cents = fc.nat({ max: 1_000_000 });
    fc.assert(
      fc.property(
        fc.record({
          state: fc.constantFrom(...billing.ACCOUNT_STATES),
          subscribed: fc.boolean(),
          trialEndsAt: fc.option(when),
          graceEndsAt: fc.option(when),
          cancelAt: fc.option(when),
          nextInvoiceAt: fc.option(when),
          perMonthCents: cents,
          interval: fc.option(fc.constantFrom(...billing.BILLING_INTERVALS), { nil: undefined }),
          sites: fc.array(
            fc.record({
              siteId: fc.string(),
              name: fc.string(),
              plan: fc.constantFrom(...billing.PLANS),
            }),
          ),
          cardLast4: fc.option(fc.stringMatching(/^\d{4}$/)),
          perYearCents: fc.option(cents, { nil: undefined }),
          amountDueCents: fc.option(cents, { nil: undefined }),
          nextRetryAt: fc.option(when, { nil: undefined }),
          refundUntil: fc.option(when, { nil: undefined }),
          refundCents: fc.option(cents, { nil: undefined }),
          invoices: fc.array(
            fc.record({
              id: fc.string(),
              createdAt: when,
              amountCents: fc.integer(),
              status: fc.constantFrom('draft', 'open', 'paid', 'uncollectible', 'void'),
              pdfUrl: fc.option(fc.constant('https://example.com/invoice.pdf')),
            }),
          ),
        }),
        (view) => {
          const clean = JSON.parse(JSON.stringify(view));
          expect(billing.BillingView.safeParse(clean).success).toBe(true);
        },
      ),
      { seed: 6177 },
    );
  });
});
