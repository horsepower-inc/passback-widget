import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inboxViewRules } from './inbox-view-styles';

describe('inbox view styles', () => {
  it('row actions sit in the last column and no stylesheet uses the small size as a font shorthand', () => {
    const css = inboxViewRules();
    const rule = (re: RegExp) => css.match(re)?.[1] ?? '';
    expect(rule(/\.pb-iv-acts \{([^}]*)\}/)).toMatch(/grid-column:\s*3\s*;/);
    // A lone Delete or Open button is a direct grid child of the row.
    expect(rule(/\.pb-iv-act,\n\.pb-iv-all \{([^}]*)\}/)).toMatch(/grid-column:\s*3\s*;/);
    // The task's Withdraw button shares pb-iv-act but must stay shown outside a row.
    expect(rule(/\.pb-it-withdraw-btn \{([^}]*)\}/)).toMatch(/display:\s*block/);
    const dir = new URL('.', import.meta.url);
    const files = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.includes('.test.'));
    const bad = files.filter((f) =>
      /font:\s*var\(--pb-font-small\)/.test(readFileSync(new URL(f, dir), 'utf8')),
    );
    expect(bad).toEqual([]);
  });
});
