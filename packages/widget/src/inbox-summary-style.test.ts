// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { openInboxPanel } from './inbox-panel';

// the minimised summary follows docs/design/inbox-panel.html (a flex row of block items).
let stops: Array<() => void> = [];
afterEach(() => {
  stops.forEach((stop) => stop());
  stops = [];
  document.body.innerHTML = '';
  document.head.innerHTML = '';
  window.sessionStorage.clear();
});

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('inbox summary styles', () => {
  it('B1 the minimised summary is a flex row of block items with the needs count in the warning colour', async () => {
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
    const items = [...sum.children] as HTMLElement[];
    expect(items).toHaveLength(3);
    expect(window.getComputedStyle(sum).display).toBe('flex');
    expect(items.map((el) => window.getComputedStyle(el).display)).toEqual([
      'block',
      'block',
      'block',
    ]);
    const css = [...root.querySelectorAll('style')].map((el) => el.textContent).join('\n');
    expect(css).toContain(
      '.pb-inbox-min .pb-inbox-sum > span:first-child { color: var(--pb-color-ask); }',
    );
  });
});
