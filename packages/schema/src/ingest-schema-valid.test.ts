import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { IngestAck } from './ingest-answers';
import { jsonSchemaOf } from './json-schema';

type Node = Record<string, unknown>;

function children(n: Node): { path: string; node: unknown }[] {
  const out: { path: string; node: unknown }[] = [];
  for (const [k, v] of Object.entries((n.properties as Node | undefined) ?? {}))
    out.push({ path: `.${k}`, node: v });
  if (n.items) out.push({ path: '[]', node: n.items });
  for (const key of ['anyOf', 'oneOf', 'allOf', 'prefixItems'] as const)
    ((n[key] as unknown[] | undefined) ?? []).forEach((v, i) =>
      out.push({ path: `.${key}${i}`, node: v }),
    );
  if (n.additionalProperties && typeof n.additionalProperties === 'object')
    out.push({ path: '{}', node: n.additionalProperties });
  if (n.propertyNames && typeof n.propertyNames === 'object')
    out.push({ path: '<key>', node: n.propertyNames });
  return out;
}

const run = promisify(execFile);
const PACKAGE_ROOT = fileURLToPath(new URL('..', import.meta.url));

type Finding = { code: string; message: string; path: Array<string | number> };

// Lints a document holding the schemas as components with the OpenAPI 3.1 document schema
// (Spectral's oas3-schema rule, the validator the API tests already run, declared here too).
async function dialectFindings(schemas: Record<string, unknown>): Promise<string[]> {
  const dir = mkdtempSync(join(tmpdir(), 'pb-dialect-'));
  try {
    const docPath = join(dir, 'doc.json');
    const rulesetPath = join(dir, 'ruleset.json');
    writeFileSync(
      docPath,
      JSON.stringify({
        openapi: '3.1.0',
        info: { title: 'Dialect check', version: '1' },
        paths: {},
        components: { schemas },
      }),
    );
    writeFileSync(
      rulesetPath,
      JSON.stringify({
        extends: [['spectral:oas', 'off']],
        rules: { 'oas3-schema': 'error' },
      }),
    );
    const out = await run(
      'pnpm',
      [
        'exec',
        'spectral',
        'lint',
        docPath,
        '--ruleset',
        rulesetPath,
        '--format',
        'json',
        '--quiet',
      ],
      { cwd: PACKAGE_ROOT, maxBuffer: 64 * 1024 * 1024 },
    ).then(
      (ok) => ok.stdout,
      (err: { code?: number; stdout?: string; message: string }) => {
        if (err.code === 1 && err.stdout) return err.stdout;
        throw new Error(`Spectral could not run: ${err.message}`);
      },
    );
    return (JSON.parse(out === '' ? '[]' : out) as Finding[]).map(
      (f) => `${f.code} ${f.path.join('.')}: ${f.message}`,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function walk(node: unknown, path: string, visit: (n: Node, path: string) => void): void {
  if (!node || typeof node !== 'object') return;
  visit(node as Node, path);
  for (const c of children(node as Node)) walk(c.node, path + c.path, visit);
}

describe('ingest schema', () => {
  it('generates a valid OpenAPI schema for every acknowledgment variant', () => {
    for (const direction of ['input', 'output'] as const) {
      const json = jsonSchemaOf('IngestAck', direction);
      const branches = (json.anyOf ?? json.oneOf) as unknown[];
      expect(branches).toHaveLength(6);
      const bad: string[] = [];
      walk(json, 'IngestAck', (n, path) => {
        // OpenAPI 3.1 requires at least one entry in prefixItems.
        if (Array.isArray(n.prefixItems) && n.prefixItems.length === 0)
          bad.push(`${path} prefixItems`);
        if (Array.isArray(n.items)) bad.push(`${path} items is an array`);
        if (n.type === 'array' && n.maxItems === 0 && n.items === undefined)
          bad.push(`${path} array without items`);
      });
      expect(bad).toEqual([]);
    }
  });

  it('validates every acknowledgment variant against the OpenAPI 3.1 dialect', async () => {
    const schemas: Record<string, unknown> = {};
    for (const direction of ['input', 'output'] as const) {
      const json = jsonSchemaOf('IngestAck', direction);
      schemas[`IngestAck_${direction}`] = json;
      ((json.anyOf ?? json.oneOf) as unknown[]).forEach((branch, i) => {
        schemas[`IngestAck_${direction}_variant${i}`] = branch;
      });
    }
    expect(await dialectFindings(schemas)).toEqual([]);
    // The check fails on an invalid keyword value.
    const planted = await dialectFindings({ Bad: { type: 'string', minLength: -1 } });
    expect(planted.length).toBeGreaterThan(0);
  }, 120_000);

  it('describes the key schemas of the mark map members', () => {
    for (const direction of ['input', 'output'] as const) {
      const json = jsonSchemaOf('ChannelMark', direction);
      const keys: string[] = [];
      const gaps: string[] = [];
      walk(json, 'ChannelMark', (n, path) => {
        if (!path.endsWith('<key>')) return;
        keys.push(path);
        if (typeof n.description !== 'string' || n.description.trim() === '') gaps.push(path);
      });
      expect(keys.length).toBeGreaterThanOrEqual(3);
      expect(gaps).toEqual([]);
    }
  });

  it('describes every schema and property reachable from the mark envelope', () => {
    for (const direction of ['input', 'output'] as const) {
      const json = jsonSchemaOf('ChannelMark', direction);
      const gaps: string[] = [];
      walk(json, 'ChannelMark', (n, path) => {
        if (typeof n.description !== 'string' || n.description.trim() === '') gaps.push(path);
      });
      expect(gaps).toEqual([]);
    }
  });

  it('keeps every generated review answer valid and refuses an entry in trimmed', () => {
    fc.assert(
      fc.property(
        fc.array(fc.string()),
        fc.string(),
        fc.array(fc.string(), { minLength: 1 }),
        (accepted, batchId, entries) => {
          const review = { v: 1, ok: true, accepted, trimmed: [], batchId };
          expect(IngestAck.safeParse(review).success).toBe(true);
          expect(IngestAck.safeParse({ ...review, trimmed: entries }).success).toBe(false);
        },
      ),
    );
  });
});
