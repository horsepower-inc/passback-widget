import { describe, expect, it } from 'vitest';
import { menuRules } from './inbox-menu-styles';

const rule = (css: string, re: RegExp): string => css.match(re)?.[1] ?? '';

describe('inbox context menu styles', () => {
  it('B1 a context menu item has the main text colour and the danger item the danger colour', () => {
    const css = menuRules();
    expect(rule(css, /\n\.pb-cm-item \{([^}]*)\}/)).toMatch(/color:\s*var\(--pb-color-text\)\s*;/);
    expect(rule(css, /\.pb-cm-item\[data-danger\]:not\(:disabled\) \{([^}]*)\}/)).toMatch(
      /color:\s*var\(--pb-color-bad\)\s*;/,
    );
    // The sheet draws a disabled item (Clear sent to tracker) in the muted colour, not faded.
    const disabled = rule(css, /\n\.pb-cm-item:disabled \{([^}]*)\}/);
    expect(disabled).toMatch(/color:\s*var\(--pb-color-text-muted\)\s*;/);
    expect(disabled).not.toMatch(/opacity:/);
  });

  it('B1 the undo button of the confirmation bar has no vertical padding', () => {
    const css = menuRules();
    expect(rule(css, /\n\.pb-cb button \{([^}]*)\}/)).toMatch(
      /padding:\s*0 var\(--pb-space-pad\)\s*;/,
    );
  });
});
