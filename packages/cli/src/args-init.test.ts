import { describe, expect, it } from 'vitest';
import { parseArgs } from './args';

describe('parseArgs init --apply', () => {
  it('parses "init --apply"', () => {
    expect(parseArgs(['init', '--apply'])).toEqual({ cmd: 'init', apply: true });
  });

  it('init accepts --api and keeps it', () => {
    expect(parseArgs(['init', '--site', 'pb_abc', '--api', 'https://r.example.test'])).toEqual({
      cmd: 'init',
      site: true,
      siteKey: 'pb_abc',
      api: 'https://r.example.test',
    });
    expect(parseArgs(['init', '--api'])).toEqual({ cmd: 'usage', error: '--api' });
  });

  it('returns usage for "dev --apply"', () => {
    expect(parseArgs(['dev', '--apply'])).toEqual({ cmd: 'usage', error: 'dev --apply' });
  });
});
