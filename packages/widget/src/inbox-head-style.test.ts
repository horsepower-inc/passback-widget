// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { openInboxPanel } from './inbox-panel';

// the header of the Inbox panel, its close button and the Expand button follow docs/design/inbox-panel.html.
let stops: Array<() => void> = [];
afterEach(() => {
  stops.forEach((stop) => stop());
  stops = [];
  document.body.innerHTML = '';
  document.head.innerHTML = '';
  window.sessionStorage.clear();
});

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

async function minimised(): Promise<ShadowRoot> {
  const host = document.body.appendChild(document.createElement('div'));
  const root = host.attachShadow({ mode: 'open' });
  const anchor = root.appendChild(document.createElement('div'));
  const session = openInboxPanel({ root, win: window, anchor });
  expect(session).toBeDefined();
  stops.push(() => session?.close());
  await flush();
  root.querySelector<HTMLButtonElement>('button[aria-label="Minimise Inbox"]')!.click();
  await flush();
  expect(root.querySelector('.pb-inbox')!.hasAttribute('data-min')).toBe(true);
  return root;
}

describe('inbox panel header styles', () => {
  it('B1 the panel header and its close button use the sheet text size', async () => {
    const root = await minimised();
    const sizes = [
      '.pb-inbox-head',
      '.pb-inbox-head .pb-inbox-close',
      '.pb-inbox-min',
      '.pb-inbox-min .pb-inbox-title',
      '.pb-inbox-min .pb-inbox-close',
    ].map((selector) => [
      selector,
      window.getComputedStyle(root.querySelector<HTMLElement>(selector)!).fontSize,
    ]);
    expect(sizes).toEqual([
      ['.pb-inbox-head', '13px'],
      ['.pb-inbox-head .pb-inbox-close', '13px'],
      ['.pb-inbox-min', '13px'],
      ['.pb-inbox-min .pb-inbox-title', '13px'],
      ['.pb-inbox-min .pb-inbox-close', '13px'],
    ]);
  });

  it('B1 the Expand button of the minimised panel is a centred grid', async () => {
    const root = await minimised();
    const expand = root.querySelector<HTMLElement>(
      '.pb-inbox-min button[aria-label="Expand Inbox"]',
    )!;
    const computed = window.getComputedStyle(expand);
    expect([computed.display, computed.alignItems]).toEqual(['grid', 'center']);
  });
});
