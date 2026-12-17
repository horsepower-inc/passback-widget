import { describe, expect, it } from 'vitest';
import { inboxViewRules } from './inbox-view-styles';

describe('inbox row action buttons', () => {
  it('B1 a row action button keeps its space and hides with visibility until the row is hovered, focused or selected', () => {
    const css = inboxViewRules();
    const rule = (re: RegExp) => css.match(re)?.[1] ?? '';
    const base = rule(/\n\.pb-iv-act \{([^}]*)\}/);
    expect(base).toMatch(/display:\s*block\s*;/);
    expect(base).toMatch(/visibility:\s*hidden\s*;/);
    expect(base).not.toMatch(/display:\s*none/);
    const shown = rule(
      /\.pb-iv-row:hover \.pb-iv-act,\n\.pb-iv-row:focus-within \.pb-iv-act,\n\.pb-iv-row\[aria-selected="true"\] \.pb-iv-act \{([^}]*)\}/,
    );
    expect(shown).toMatch(/visibility:\s*visible\s*;/);
    expect(shown).not.toMatch(/display/);
    // The footer's Accept all button shares the base rule and is never hidden by it.
    expect(rule(/\.pb-iv-act,\n\.pb-iv-all \{([^}]*)\}/)).not.toMatch(/visibility/);
    expect(rule(/\n\n\.pb-iv-all \{([^}]*)\}/)).toMatch(/display:\s*block/);
    expect(css).not.toMatch(/\.pb-iv-all[^{]*\{[^}]*visibility:\s*hidden/);
    // The task's Withdraw button shares the class and stays visible outside a row.
    expect(rule(/\.pb-it-withdraw-btn \{([^}]*)\}/)).toMatch(/visibility:\s*visible/);
  });
});
