import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import * as customer from './customer';
import * as integration from './customer-integration';
import * as members from './customer-members';
import { jsonSchemaOf } from './json-schema';
import { MeView } from './index';

// Every zod schema customer.ts and customer-members.ts declare themselves;
// what customer.ts re-exports from customer-integration.ts is not theirs.
const NAMES = [
  ...new Set(
    [...Object.entries(customer), ...Object.entries(members)].flatMap(([name, value]) =>
      value instanceof z.ZodType && !(name in integration) ? [name] : [],
    ),
  ),
].sort();

function described(node: unknown): boolean {
  const d = (node as { description?: unknown } | undefined)?.description;
  return typeof d === 'string' && d.trim() !== '';
}

function missing(node: unknown, path: string, out: string[]): void {
  if (!node || typeof node !== 'object') return;
  const n = node as {
    properties?: Record<string, unknown>;
    items?: unknown;
    anyOf?: unknown[];
  };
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

describe('account schemas', () => {
  it('covers every schema of both files', () => {
    expect(NAMES).toEqual(expect.arrayContaining(['MeView', 'UpdateMyData', 'InviteMember']));
    expect(NAMES).toEqual(expect.arrayContaining(['SiteView', 'SiteList', 'CustomerError']));
    expect(NAMES).not.toContain('GithubSink');
  });

  it('describes every schema and nested property of the customer and member schemas', () => {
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

  it('keeps every generated me view valid against its schema', () => {
    fc.assert(
      fc.property(
        fc.record({
          user: fc.record({
            id: fc.string(),
            email: fc.string(),
            name: fc.option(fc.string(), { nil: undefined }),
          }),
          org: fc.record({ id: fc.string(), name: fc.string() }),
          csrf: fc.string(),
          role: fc.option(fc.constantFrom('owner', 'member'), { nil: undefined }),
        }),
        (view) => {
          const clean = JSON.parse(JSON.stringify(view));
          expect(MeView.safeParse(clean).success).toBe(true);
        },
      ),
      { seed: 6172 },
    );
  });
});
