import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { execFileSync } = vi.hoisted(() => ({ execFileSync: vi.fn() }));

vi.mock('node:child_process', () => ({ execFileSync }));

import { commitBuildId, writeManifestOnClose } from './manifest';

const VARIABLES = [
  'GITHUB_SHA',
  'VERCEL_GIT_COMMIT_SHA',
  'CF_PAGES_COMMIT_SHA',
  'CI_COMMIT_SHA',
  'COMMIT_REF',
  'RENDER_GIT_COMMIT',
];
const FULL = '0123456789abcdef0123456789abcdef01234567';

describe('build id from the environment', () => {
  let root: string;

  beforeEach(() => {
    execFileSync.mockReset();
    for (const name of VARIABLES) vi.stubEnv(name, '');
    root = mkdtempSync(join(tmpdir(), 'pb-build-id-'));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  });

  it('the build id falls back to the CI commit variable when git gives none', () => {
    execFileSync.mockImplementation(() => {
      throw new Error('fatal: not a git repository');
    });
    expect(commitBuildId(root)).toBeUndefined();
    vi.stubEnv('RENDER_GIT_COMMIT', 'fedcba9876543210');
    expect(commitBuildId(root)).toBe('fedcba9');
    vi.stubEnv('GITHUB_SHA', FULL);
    expect(commitBuildId(root)).toBe('0123456');

    const sourceIds = new Map([['h1', 'src/a.tsx:1:1']]);
    writeManifestOnClose({ root, command: 'build', sourceIds }, undefined, () => {});
    const manifest = JSON.parse(readFileSync(join(root, '.passback', 'manifest.json'), 'utf8'));
    expect(Object.keys(manifest)).toEqual(['0123456']);
  });

  it('an explicit build id wins over git and the CI variables', () => {
    execFileSync.mockReturnValue(Buffer.from('abc1234\n'));
    vi.stubEnv('GITHUB_SHA', FULL);
    const sourceIds = new Map([['h1', 'src/a.tsx:1:1']]);
    writeManifestOnClose({ root, command: 'build', sourceIds }, 'release-7', () => {});
    const manifest = JSON.parse(readFileSync(join(root, '.passback', 'manifest.json'), 'utf8'));
    expect(Object.keys(manifest)).toEqual(['release-7']);
  });

  it('git wins over the CI variables', () => {
    execFileSync.mockReturnValue(Buffer.from('abc1234\n'));
    vi.stubEnv('GITHUB_SHA', FULL);
    expect(commitBuildId(root)).toBe('abc1234');
  });
});
