import { describe, expect, it } from 'vitest';
import { inboxViewRules } from './inbox-view-styles';

const rule = (css: string, selector: string): string =>
  css.match(new RegExp(`\\n${selector.replace(/[.[\]"=]/g, '\\$&')} \\{([^}]*)\\}`))?.[1] ?? '';

describe('inbox menu tabs', () => {
  it('B1 the menu tabs draw at the reference height', () => {
    const css = inboxViewRules();
    const menu = rule(css, '.pb-iv-menu');
    // The bar keeps its 34px (plus the 1px rule) and never shrinks in the column.
    expect(menu).toMatch(/height:\s*34px\s*;/);
    expect(menu).toMatch(/flex:\s*none\s*;/);
    expect(menu).not.toMatch(/box-sizing/);
    // Each tab fills the bar and does not shrink.
    const tab = rule(css, '.pb-iv-tab');
    expect(tab).toMatch(/height:\s*100%\s*;/);
    expect(tab).toMatch(/flex:\s*none\s*;/);
  });
});
