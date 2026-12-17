// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { openInboxPanel } from './inbox-panel';

// the menu and minimise buttons of the Inbox panel head have the layout of docs/design/inbox-panel.html.
let stops: Array<() => void> = [];
afterEach(() => {
  stops.forEach((stop) => stop());
  stops = [];
  document.body.innerHTML = '';
  document.head.innerHTML = '';
});

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('inbox head buttons parity', () => {
  it('B1 the menu and minimise buttons of the panel head are grids with their content centred', async () => {
    const host = document.body.appendChild(document.createElement('div'));
    const root = host.attachShadow({ mode: 'open' });
    const anchor = root.appendChild(document.createElement('div'));
    const session = openInboxPanel({ root, win: window, anchor });
    expect(session).toBeDefined();
    stops.push(() => session?.close());
    await flush();
    for (const name of ['Inbox menu', 'Minimise Inbox']) {
      const button = root.querySelector<HTMLElement>(
        `.pb-inbox-head button[aria-label="${name}"]`,
      )!;
      const computed = window.getComputedStyle(button);
      expect([name, computed.display, computed.alignItems]).toEqual([name, 'grid', 'center']);
    }
  });
});
