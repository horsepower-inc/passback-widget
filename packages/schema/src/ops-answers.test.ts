import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { jsonSchemaOf } from './json-schema';
import {
  AdminMarkList,
  AdminSiteList,
  HealthAnswer,
  LabVerdictAnswer,
  LabVerdictRequest,
  MetricsOutput,
  ReadinessReport,
  ScreenshotPurgeAnswer,
  VersionAnswer,
} from './index';

const NAMES = [
  'AdminSite',
  'AdminSiteList',
  'AdminMarkList',
  'ScreenshotPurgeAnswer',
  'HealthAnswer',
  'ReadinessReport',
  'VersionAnswer',
  'MetricsOutput',
  'LabVerdictRequest',
  'LabVerdictAnswer',
];

const SITE = {
  siteId: 's_1',
  origins: ['https://a.example.com'],
  tracker: 'github',
  project: 'o/r',
};
const MARK = {
  at: '2026-01-01T00:00:00.000Z',
  siteId: 's_1',
  tracker: 'github',
  batchId: 'b1',
  ref: 'o/r#1',
  refs: ['o/r#1'],
  filed: 1,
  total: 1,
};
const BUILD = `lab@${'a'.repeat(40)}`;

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

describe('operations answers', () => {
  it('accepts the admin, health, version, metrics and lab verdict answers', () => {
    expect(
      AdminSiteList.safeParse({
        sites: [
          SITE,
          { ...SITE, tracker: 'linear', project: 'team', projectId: 'p' },
          { ...SITE, tracker: 'factory-tracker', project: 'lab', workspace: 'w' },
        ],
      }).success,
    ).toBe(true);
    expect(
      AdminMarkList.safeParse({
        siteId: 's_1',
        marks: [MARK, { ...MARK, screenshot: 'linked', failure: 'x' }],
      }).success,
    ).toBe(true);
    expect(ScreenshotPurgeAnswer.safeParse({ siteId: 's_1', deleted: 0 }).success).toBe(true);
    expect(HealthAnswer.safeParse({ ok: true }).success).toBe(true);
    expect(
      ReadinessReport.safeParse({ ready: false, checks: [{ name: 'db', ok: false }] }).success,
    ).toBe(true);
    expect(VersionAnswer.safeParse({ sha: 'unknown' }).success).toBe(true);
    expect(MetricsOutput.safeParse('# HELP x y\nx 1\n').success).toBe(true);
    expect(LabVerdictRequest.safeParse({ v: 1, build: BUILD, verdict: 'pass' }).success).toBe(true);
    expect(
      LabVerdictRequest.safeParse({ v: 1, build: '1.2.3-rc.1', verdict: 'fail' }).success,
    ).toBe(true);
    expect(
      LabVerdictAnswer.safeParse({ v: 1, ok: true, build: BUILD, verdict: 'pass', at: MARK.at })
        .success,
    ).toBe(true);
  });

  it('states the tracker limits of projectId and workspace and the meaning of an empty ref', () => {
    const site = jsonSchemaOf('AdminSite', 'output') as {
      properties: Record<string, { description: string }>;
    };
    expect(site.properties.projectId?.description).toMatch(/only a linear site/);
    expect(site.properties.workspace?.description).toMatch(/plane or factory-tracker/);
    expect(site.properties.workspace?.description).toMatch(/factory-tracker site requires it/);
    const marks = jsonSchemaOf('AdminMarkList', 'output') as {
      properties: { marks: { items: { properties: { ref: { description: string } } } } };
    };
    expect(marks.properties.marks.items.properties.ref.description).toMatch(
      /empty when filing failed before an issue was created/,
    );
  });

  it('keeps every generated admin site valid against its schema', () => {
    const text = fc.string({ minLength: 1, maxLength: 12 });
    const site = fc.oneof(
      fc.record({ tracker: fc.constantFrom('github', 'asana', 'webhook') }),
      fc.record({ tracker: fc.constant('linear'), projectId: text }),
      fc.record({ tracker: fc.constant('plane'), workspace: text }),
      fc.record({ tracker: fc.constant('factory-tracker'), workspace: text }),
    );
    fc.assert(
      fc.property(site, text, (extra, project) => {
        expect(AdminSiteList.safeParse({ sites: [{ ...SITE, project, ...extra }] }).success).toBe(
          true,
        );
      }),
    );
  });

  it('describes every schema and property of the operations answers', () => {
    const gaps: string[] = [];
    for (const name of NAMES) {
      for (const direction of ['input', 'output'] as const) {
        const json = jsonSchemaOf(name, direction);
        if (!described(json)) gaps.push(`${name} (${direction}) root`);
        missing(json, `${name} (${direction})`, gaps);
      }
    }
    expect(gaps).toEqual([]);
    expect(jsonSchemaOf('MetricsOutput', 'output').type).toBe('string');
  });

  it('refuses an operations answer with a missing or mistyped member', () => {
    expect(AdminSiteList.safeParse({ sites: [{ ...SITE, origins: 'x' }] }).success).toBe(false);
    expect(AdminSiteList.safeParse({}).success).toBe(false);
    expect(
      AdminMarkList.safeParse({ siteId: 's_1', marks: [{ ...MARK, filed: '1' }] }).success,
    ).toBe(false);
    expect(AdminMarkList.safeParse({ marks: [] }).success).toBe(false);
    expect(ScreenshotPurgeAnswer.safeParse({ siteId: 's_1' }).success).toBe(false);
    expect(HealthAnswer.safeParse({ ok: 'yes' }).success).toBe(false);
    expect(ReadinessReport.safeParse({ ready: true, checks: [{ name: 'db' }] }).success).toBe(
      false,
    );
    expect(VersionAnswer.safeParse({}).success).toBe(false);
    expect(MetricsOutput.safeParse(1).success).toBe(false);
    expect(LabVerdictRequest.safeParse({ v: 1, build: 'nope', verdict: 'pass' }).success).toBe(
      false,
    );
    expect(LabVerdictRequest.safeParse({ v: 1, build: BUILD, verdict: 'maybe' }).success).toBe(
      false,
    );
    expect(LabVerdictRequest.safeParse({ build: BUILD, verdict: 'pass' }).success).toBe(false);
    expect(
      LabVerdictAnswer.safeParse({ v: 1, ok: false, build: BUILD, verdict: 'pass', at: 'x' })
        .success,
    ).toBe(false);
  });

  it('keeps every generated readiness report valid against its schema', () => {
    fc.assert(
      fc.property(fc.array(fc.record({ name: fc.string(), ok: fc.boolean() })), (checks) => {
        const report = { ready: checks.every((c) => c.ok), checks };
        expect(ReadinessReport.safeParse(JSON.parse(JSON.stringify(report))).success).toBe(true);
      }),
      { seed: 6183 },
    );
  });
});
