import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { menuRules } from './inbox-menu-styles';

// the minimised bar expand button and the clear workspace dialog buttons follow docs/design/inbox-panel.html.
describe('inbox minimised bar and dialog button sizes', () => {
  it('B1 the expand margin and the dialog button height follow the reference', () => {
    const panel = readFileSync(new URL('./inbox-panel.ts', import.meta.url), 'utf8');
    expect(panel).not.toMatch(/\.pb-inbox-min[^{]*button[^{]*\{[^}]*margin/);
    const css = menuRules();
    expect(css).toMatch(/\.pb-cd-actions button \{\s*box-sizing: border-box;\s*height: 28px;/);
  });
});
