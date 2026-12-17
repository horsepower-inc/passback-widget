import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { menuRules } from './inbox-menu-styles';

// the minimised summary and the clear workspace dialog buttons follow docs/design/inbox-panel.html.
describe('inbox minimised summary and dialog buttons', () => {
  it('B1 the summary margin and the dialog button padding follow the reference', () => {
    const panel = readFileSync(new URL('./inbox-panel.ts', import.meta.url), 'utf8');
    const sum = /\.pb-inbox-min \.pb-inbox-sum \{[^}]*\}/.exec(panel)?.[0] ?? '';
    expect(sum).not.toBe('');
    expect(sum).not.toMatch(/margin/);
    expect(panel).not.toMatch(/\.pb-inbox-sum \+ button/);
    const css = menuRules();
    expect(css).toMatch(/\.pb-cd-actions button \{[^}]*padding: 0 var\(--pb-space-pad\);/);
  });
});
