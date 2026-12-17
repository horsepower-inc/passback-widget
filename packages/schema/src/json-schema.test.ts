import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import * as root from './index';
import { convert, jsonSchemaNames, jsonSchemaOf } from './json-schema';

/** Schemas whose JSON Schema is lossy: name -> reason. A new one must be listed. */
const LOSSY: Record<string, string> = {
  ChannelClear:
    'the rule that settings needs the workspace scope is a cross-field check with no JSON Schema form.',
  ChannelItems:
    'the rule that item ids are unique is a cross-field check with no JSON Schema form.',
  CreateSite: 'it inherits the lost origin-format and wildcard-count checks of SiteOrigins.',
  SaveIntegration: 'it inherits the lost address check of PlaneAddress (a refinement).',
  SaveWebhook: 'it inherits the lost address check of WebhookUrl.',
  SiteOrigin: 'the origin-format check has no JSON Schema form.',
  SiteOrigins:
    'the at-most-one-wildcard check and the inherited origin-format check have no JSON Schema form.',
  UpdateSite:
    'the at-least-one-field check and the inherited origin checks have no JSON Schema form.',
  VerifyRequest: 'it inherits the lost address check of PlaneAddress (a refinement).',
  WebhookDelivery: 'it inherits the lost status-code range check of WebhookFailure.',
  WebhookDeliveryView: 'it inherits the lost status-code range check of WebhookFailure.',
  WebhookFailure: 'the status-code range check (100 or more) has no JSON Schema form.',
  WebhookUrl: 'the address check has no JSON Schema form.',
};

/** True when a zod definition holds a custom check or a transform anywhere inside it. */
function isLossy(schema: z.ZodType): boolean {
  const seen = new Set<object>();
  const walk = (node: unknown): boolean => {
    if (typeof node !== 'object' || node === null || seen.has(node)) return false;
    seen.add(node);
    const zod = (node as { _zod?: { def?: unknown } })._zod;
    if (zod) return walk(zod.def);
    const record = node as Record<string, unknown>;
    if (record.check === 'custom' || record.type === 'transform' || record.type === 'custom') {
      return true;
    }
    return Object.values(record).some(walk);
  };
  return walk(schema);
}

describe('json-schema', () => {
  it('answers CreateSite as a request body and SiteView as a response', () => {
    const input = jsonSchemaOf('CreateSite', 'input');
    expect(input.type).toBe('object');
    expect(Array.isArray(input.required)).toBe(true);
    expect(input).not.toHaveProperty('$schema');
    const output = jsonSchemaOf('SiteView', 'output');
    expect(output.type).toBe('object');
    expect((output.required as string[]).length).toBeGreaterThan(0);
    expect(Object.keys(output.properties as object).length).toBeGreaterThan(0);
  });

  it('answers the exact required properties of CreateSite and SiteView', () => {
    const input = jsonSchemaOf('CreateSite', 'input');
    expect([...(input.required as string[])].sort()).toEqual(['name', 'origins']);
    const output = jsonSchemaOf('SiteView', 'output');
    expect([...(output.required as string[])].sort()).toEqual(
      ['createdAt', 'integration', 'name', 'origins', 'siteId', 'snippet'].sort(),
    );
  });

  it('lists every lossy schema the package root exports', () => {
    const found = Object.entries(root as Record<string, unknown>)
      .flatMap(([name, value]) => (value instanceof z.ZodType && isLossy(value) ? [name] : []))
      .sort();
    expect(found).toEqual(Object.keys(LOSSY).sort());
    for (const reason of Object.values(LOSSY)) expect(reason.length).toBeGreaterThan(0);
  });

  it('answers every zod schema the package root exports in both directions', () => {
    const names = jsonSchemaNames();
    expect(names.length).toBeGreaterThan(20);
    for (const name of names) {
      for (const direction of ['input', 'output'] as const) {
        expect(jsonSchemaOf(name, direction), `${name} ${direction}`).toBeTypeOf('object');
      }
    }
    for (const name of Object.keys(LOSSY)) expect(names).toContain(name);
  });

  it('keeps a zod description as the property description', () => {
    const described = z.object({ a: z.string().describe('the a') });
    expect(convert(described, 'input').properties).toMatchObject({ a: { description: 'the a' } });
    const meta = z.object({ b: z.string().meta({ description: 'the b' }) });
    expect(convert(meta, 'output').properties).toMatchObject({ b: { description: 'the b' } });
  });

  it('throws on an unknown schema name', () => {
    expect(() => jsonSchemaOf('NoSuchSchema', 'input')).toThrow('NoSuchSchema');
  });

  it('answers plain JSON', () => {
    for (const name of jsonSchemaNames()) {
      for (const direction of ['input', 'output'] as const) {
        const answer = jsonSchemaOf(name, direction);
        expect(JSON.parse(JSON.stringify(answer))).toEqual(answer);
      }
    }
  });
});
