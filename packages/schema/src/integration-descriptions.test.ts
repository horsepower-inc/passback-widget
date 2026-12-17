import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { jsonSchemaOf } from './json-schema';
import { WebhookSaved } from './index';

const NAMES = [
  'VerifyRequest',
  'SaveIntegration',
  'UpdateIntegration',
  'VerifyResponse',
  'SaveWebhook',
  'WebhookSaved',
  'WebhookDeliveryView',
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
  if (n.items !== undefined) missing.push(...undescribed(n.items, `${path}[]`));
  return missing;
}

describe('integration and webhook schemas', () => {
  it('describes every schema and nested property the integration and webhook operations reference', () => {
    for (const name of NAMES) {
      for (const direction of ['input', 'output'] as const) {
        const json = jsonSchemaOf(name, direction);
        expect(described(json), `${name} ${direction} root`).toBe(true);
        expect(undescribed(json, name), `${name} ${direction}`).toEqual([]);
      }
    }
  });

  it('states the format and limit of the address, data source, failure and secret fields', () => {
    const found = new Map<string, string[]>();
    const walk = (node: unknown): void => {
      if (node === null || typeof node !== 'object') return;
      const n = node as Record<string, unknown>;
      for (const [key, child] of Object.entries((n.properties ?? {}) as Record<string, unknown>)) {
        const d = (child as { description?: unknown } | null)?.description;
        if (typeof d === 'string') found.set(key, [...(found.get(key) ?? []), d]);
        walk(child);
      }
      for (const key of ['oneOf', 'anyOf', 'allOf'] as const) {
        ((n[key] ?? []) as unknown[]).forEach(walk);
      }
      if (n.items !== undefined) walk(n.items);
    };
    for (const name of NAMES) walk(jsonSchemaOf(name, 'output'));
    for (const name of NAMES) walk(jsonSchemaOf(name, 'input'));
    const all = (key: string): string[] => {
      const ds = found.get(key) ?? [];
      expect(ds.length, key).toBeGreaterThan(0);
      return ds;
    };
    for (const key of ['planeUrl', 'gitlabUrl']) {
      for (const d of all(key)) {
        expect(d, key).toContain('HTTPS host');
        expect(d, key).toContain('253');
      }
    }
    expect(
      all('project').some((d) => /UUID with hyphens/.test(d) && /32 hexadecimal/.test(d)),
    ).toBe(true);
    for (const d of all('failure')) {
      expect(d).toContain('unreachable');
      expect(d).toContain('http_100 to http_599');
    }
    for (const d of all('signingSecret')) {
      expect(d).toContain('whsec_');
      expect(d).toContain('43');
    }
  });

  it('keeps every generated saved-webhook answer valid against its schema', () => {
    fc.assert(
      fc.property(
        fc.string({
          unit: fc.constantFrom(
            ...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-',
          ),
          minLength: 43,
          maxLength: 43,
        }),
        fc.date({ min: new Date(0), max: new Date('2100-01-01') }).map((d) => d.toISOString()),
        (tail, createdAt) => {
          const answer = {
            site: {
              siteId: 's_1',
              name: 'Docs',
              origins: ['https://docs.example.com'],
              snippet: '<script></script>',
              integration: null,
              createdAt,
            },
            signingSecret: `whsec_${tail}`,
          };
          expect(WebhookSaved.safeParse(answer).success).toBe(true);
          expect(WebhookSaved.safeParse({ ...answer, extra: 1 }).success).toBe(false);
        },
      ),
      { seed: 6159 },
    );
  });
});
