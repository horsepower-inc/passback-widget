// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { footerNode } from './inbox-send';
import { inboxViewRules } from './inbox-view-styles';

function declarations(selector: string): string[] {
  const css = inboxViewRules();
  const out: string[] = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = (m[1] ?? '').split(',').map((s) => s.trim());
    if (selectors.includes(selector)) out.push(...(m[2] ?? '').split(';').map((d) => d.trim()));
  }
  return out;
}

describe('Inbox footer and tab layout', () => {
  it('B1 the footer total takes the free space and Send has no left margin', () => {
    expect(declarations('.pb-iv-total')).toContain('margin-right: auto');
    expect(declarations('.pb-iv-send')).toContain('margin-left: 0');
    expect(declarations('.pb-iv-send')).not.toContain('margin-left: auto');
  });

  it('B1 the Send button has the width and height of the sheet rule', () => {
    const send = declarations('.pb-iv-send');
    expect(send).toContain('padding: 0 10px');
    expect(send).toContain('height: 28px');
    expect(send).not.toContain('width: 100%');
    // The sheet's label ends in the two glyphs ⌘↵; the chord keeps their room on every platform, so Send is as wide
    // off a Mac (⌃↵) as the sheet's button and never sizes to a longer `Ctrl+Enter`.
    expect(declarations('.pb-iv-chord')).toEqual(
      expect.arrayContaining(['display: inline-block', 'min-width: 1.84em']),
    );
    const host = document.createElement('div');
    const counts = { agent: 0, tracker: 0 };
    for (const [mac, chord, keys] of [
      [false, '⌃↵', 'Control+Enter'],
      [true, '⌘↵', 'Meta+Enter'],
    ] as const) {
      const go = footerNode(document, mac, host, {
        shown: 0,
        counts,
        site: false,
        offer: undefined,
      }).querySelector('.pb-iv-send');
      expect(go?.textContent).toBe(`Send 0 to agent ${chord}`);
      expect(go?.querySelector('.pb-iv-chord')?.textContent).toBe(chord);
      expect(go?.getAttribute('aria-keyshortcuts')).toBe(keys);
    }
  });

  it('B1 a tab is as high as the tab bar', () => {
    const tab = declarations('.pb-iv-tab');
    expect(tab).toContain('height: 100%');
    expect(tab).not.toContain('height: 28px');
  });
});
