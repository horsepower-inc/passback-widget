// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { footerNode } from './inbox-send';
import { inboxViewRules } from './inbox-view-styles';

// the all screen's footer and destination buttons follow docs/design/inbox-panel.html.
function declarations(selector: string): string[] {
  const out: string[] = [];
  for (const m of inboxViewRules().matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = (m[1] ?? '').split(',').map((s) => s.trim());
    if (selectors.includes(selector)) out.push(...(m[2] ?? '').split(';').map((d) => d.trim()));
  }
  return out;
}

describe('Inbox all screen styles', () => {
  it('B1 a destination button has the horizontal padding of the sheet', () => {
    const dest = declarations('.pb-iv-dest-btn');
    expect(dest).toContain('padding: 0 var(--pb-space-gap)');
    expect(dest).not.toContain('padding: 0 10px');
  });

  it('B1 the footer total leaves the space of the sheet before Send', () => {
    expect(declarations('.pb-iv-total')).toContain('margin-right: auto');
    expect(declarations('.pb-iv-send')).toContain('padding: 0 10px');
    // The sheet's File label ends in the three glyphs ⌘⇧↵ (2.68em in the panel font); off a Mac the chord is ⌃⇧↵ in
    // a box as wide, so File never grows to a `Ctrl+Shift+Enter` that eats the space after the total.
    expect(declarations('.pb-iv-file .pb-iv-chord')).toContain('min-width: 2.68em');
    const host = document.createElement('div');
    for (const [mac, chord, keys] of [
      [false, '⌃⇧↵', 'Control+Shift+Enter'],
      [true, '⌘⇧↵', 'Meta+Shift+Enter'],
    ] as const) {
      const file = footerNode(document, mac, host, {
        shown: 7,
        counts: { agent: 1, tracker: 1 },
        site: true,
        offer: 'Linear',
      }).querySelector('.pb-iv-file');
      expect(file?.textContent).toBe(`File 1 in Linear ${chord}`);
      expect(file?.querySelector('.pb-iv-chord')?.textContent).toBe(chord);
      expect(file?.getAttribute('aria-keyshortcuts')).toBe(keys);
    }
  });
});
