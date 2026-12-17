import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { jsonSchemaOf } from './json-schema';
import { SeenCapabilities, SiteList, SiteStatsView, SiteView, TestMarkResponse } from './index';

const SITE = {
  siteId: 's_1',
  name: 'Docs',
  origins: ['https://docs.example.com'],
  snippet: '<script src="https://cdn.example.com/p.js"></script>',
  integration: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const NAMES = [
  'SiteView',
  'SiteList',
  'SeenCapabilities',
  'CreateSite',
  'UpdateSite',
  'SiteStatsView',
  'TestMarkRequest',
  'TestMarkResponse',
] as const;

function described(node: unknown): boolean {
  return (
    typeof (node as { description?: unknown })?.description === 'string' &&
    (node as { description: string }).description.trim() !== ''
  );
}

describe('site schemas', () => {
  it('exports the site list and the seen capabilities as the controllers answer them', () => {
    expect(SiteList.parse([SITE, { ...SITE, siteId: 's_2' }])).toHaveLength(2);
    expect(SiteList.parse([])).toEqual([]);
    expect(SiteList.safeParse([{ ...SITE, extra: 1 }]).success).toBe(false);
    for (const subscription of ['active', 'none']) {
      for (const tracker of ['linear', null]) {
        const answer = { subscription, tracker };
        expect(SeenCapabilities.parse(answer)).toEqual(answer);
      }
    }
    expect(SeenCapabilities.safeParse({ subscription: 'paused', tracker: null }).success).toBe(
      false,
    );
    expect(SeenCapabilities.safeParse({ subscription: 'none' }).success).toBe(false);
  });

  it('describes every nested property of the site, stats and seen schemas', () => {
    const missing = (node: unknown, path: string): string | undefined => {
      if (node === null || typeof node !== 'object') return undefined;
      const n = node as Record<string, unknown>;
      for (const [key, child] of Object.entries((n.properties ?? {}) as Record<string, unknown>)) {
        const at = `${path}.${key}`;
        if (!described(child)) return at;
        const found = missing(child, at);
        if (found) return found;
      }
      if (n.items && typeof n.items === 'object') {
        if (!Array.isArray(n.items)) {
          const found = missing(n.items, `${path}[]`);
          if (found) return found;
        }
      }
      for (const combinator of ['anyOf', 'oneOf', 'allOf']) {
        for (const variant of (n[combinator] ?? []) as unknown[]) {
          const found = missing(variant, path);
          if (found) return found;
        }
      }
      return undefined;
    };
    for (const name of NAMES) {
      const json = jsonSchemaOf(name, 'output');
      expect(described(json), `${name} root`).toBe(true);
      expect(missing(json, name), 'first property without a description').toBeUndefined();
    }
    for (const name of ['CreateSite', 'UpdateSite', 'TestMarkRequest'] as const) {
      const json = jsonSchemaOf(name, 'input');
      expect(missing(json, name), 'first property without a description').toBeUndefined();
    }
    expect(Object.keys(jsonSchemaOf('SiteView', 'output').properties as object)).toContain('plan');
    expect(TestMarkResponse.safeParse({ ref: 'x' }).success).toBe(true);
    expect(SiteStatsView).toBeDefined();
  });

  it('keeps every generated site view valid against its schema', () => {
    fc.assert(
      fc.property(
        fc.record({
          siteId: fc.string(),
          name: fc.string(),
          origins: fc.array(fc.string()),
          snippet: fc.string(),
          integration: fc.constant(null),
          createdAt: fc
            .date({ min: new Date(0), max: new Date('2100-01-01'), noInvalidDate: true })
            .map((d) => d.toISOString()),
          plan: fc.option(fc.constantFrom('base', 'premium'), { nil: undefined }),
          filing: fc.option(fc.constantFrom('one', 'sub-tickets'), { nil: undefined }),
        }),
        (view) => {
          const clean = JSON.parse(JSON.stringify(view));
          expect(SiteView.safeParse(clean).success).toBe(true);
          expect(SiteList.safeParse([clean]).success).toBe(true);
        },
      ),
      { seed: 6149 },
    );
  });
});
