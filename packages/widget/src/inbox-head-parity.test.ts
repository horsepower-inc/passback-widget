// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { openInboxPanel } from './inbox-panel';
import { inboxViewRules } from './inbox-view-styles';

// the Inbox filter menu and the panel close button have the layout of docs/design/inbox-panel.html.
let stops: Array<() => void> = [];
afterEach(() => {
  stops.forEach((stop) => stop());
  stops = [];
  document.body.innerHTML = '';
  document.head.innerHTML = '';
});

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('inbox head parity', () => {
  it('B1 the filter menu aligns its items as the reference does', () => {
    const doc = document;
    const style = doc.head.appendChild(doc.createElement('style'));
    style.textContent = inboxViewRules();
    const menu = doc.body.appendChild(doc.createElement('div'));
    menu.className = 'pb-iv-menu';
    const computed = window.getComputedStyle(menu);
    expect(computed.display).toBe('flex');
    expect(computed.alignItems).toBe('normal');
  });

  it('B2 the close button of the panel head is a grid with its content centred', async () => {
    const host = document.body.appendChild(document.createElement('div'));
    const root = host.attachShadow({ mode: 'open' });
    const anchor = root.appendChild(document.createElement('div'));
    const session = openInboxPanel({ root, win: window, anchor });
    expect(session).toBeDefined();
    stops.push(() => session?.close());
    await flush();
    const shut = root.querySelector<HTMLElement>(
      '.pb-inbox-head button[aria-label="Close Inbox"]',
    )!;
    const computed = window.getComputedStyle(shut);
    expect(computed.display).toBe('grid');
    expect(computed.alignItems).toBe('center');
  });
});
