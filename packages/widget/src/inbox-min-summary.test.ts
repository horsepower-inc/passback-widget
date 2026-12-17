// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { openInboxPanel } from './inbox-panel';

// the minimised bar reads and lays out its summary as docs/design/inbox-panel.html does.
const scope = window as unknown as { __passback?: unknown };
let stops: Array<() => void> = [];
afterEach(() => {
  stops.forEach((stop) => stop());
  stops = [];
  delete scope.__passback;
  document.body.innerHTML = '';
  document.head.innerHTML = '';
  window.sessionStorage.clear();
});

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

// The reference's minimised screen: one comment needs you, two wait to be sent, one is being worked on.
function seed(): void {
  const rows = [
    { id: 'a', status: 'declined', comment: 'Make it bold', iterations: [] },
    { id: 'b', status: 'ack', comment: 'Fix the gap', iterations: [] },
  ];
  const inbox = {
    rows: () => rows,
    truncated: () => false,
    loaded: () => true,
    subscribe: () => () => undefined,
  };
  scope.__passback = { inbox, kept: [{ comment: 'One' }, { comment: 'Two' }] };
}

describe('inbox minimised summary', () => {
  it('B1 the minimised summary reads 1 needs you with the reference gap', async () => {
    seed();
    const host = document.body.appendChild(document.createElement('div'));
    const root = host.attachShadow({ mode: 'open' });
    const anchor = root.appendChild(document.createElement('div'));
    const session = openInboxPanel({ root, win: window, anchor });
    expect(session).toBeDefined();
    stops.push(() => session?.close());
    await flush();
    root.querySelector<HTMLButtonElement>('button[aria-label="Minimise Inbox"]')!.click();
    await flush();
    const sum = root.querySelector<HTMLElement>('.pb-inbox-min .pb-inbox-sum')!;
    expect([...sum.children].map((s) => s.textContent)).toEqual([
      '1 needs you',
      '2 to send',
      '1 working',
    ]);
    const css = [...root.querySelectorAll('style')].map((el) => el.textContent).join('\n');
    expect(css).toMatch(/\.pb-inbox-min \{[^}]*gap: 4px;/);
    // The summary sizes to its parts (the reference's inline-flex span), not to the bar's free space.
    expect(css).toMatch(/\.pb-inbox-min \.pb-inbox-sum \{[^}]*flex: none;/);
  });
});
