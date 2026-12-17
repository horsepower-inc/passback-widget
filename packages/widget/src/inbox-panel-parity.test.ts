// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { createBoundary } from './boundary';
import { openInboxPanel } from './inbox-panel';
import { watchKeys } from './parity-keys';

// the minimised Inbox panel draws its bar where docs/design/inbox-panel.html draws the head.
let stops: Array<() => void> = [];
afterEach(() => {
  stops.forEach((stop) => stop());
  stops = [];
  document.body.innerHTML = '';
});

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('inbox panel parity', () => {
  it('B1 the minimised Inbox panel shows its keyed bar', async () => {
    const host = document.body.appendChild(document.createElement('div'));
    const root = host.attachShadow({ mode: 'open' });
    const anchor = root.appendChild(document.createElement('div'));
    stops.push(watchKeys(root, window, createBoundary(() => undefined).guard));
    const session = openInboxPanel({ root, win: window, anchor });
    expect(session).toBeDefined();
    stops.push(() => session?.close());
    await flush();
    const card = root.querySelector<HTMLElement>('.pb-inbox')!;
    const keys = (selector: string) =>
      [...root.querySelectorAll(selector)].map((el) => el.getAttribute('data-pk'));
    const bar = root.querySelector<HTMLElement>('.pb-inbox-min')!;
    const drawn = (el: Element) => window.getComputedStyle(el).display !== 'none';
    const all = () =>
      [...root.querySelectorAll('[data-pk]')].map((el) => el.getAttribute('data-pk'));
    expect(card.getAttribute('data-pk')).toBe('pb-inbox');
    expect(keys('.pb-inbox-head')).toEqual(['#head']);
    // Expanded, the hidden bar and what it holds carry no key: one #head, one #title, one #close.
    expect(drawn(bar)).toBe(false);
    expect(all().filter((key) => key === '#head')).toEqual(['#head']);
    expect(all().filter((key) => key === '#title')).toEqual(['#title']);
    expect(all().filter((key) => key === '#close')).toEqual(['#close']);
    expect(all()).not.toContain('#expand');
    expect(all()).not.toContain('#summary');

    root.querySelector<HTMLButtonElement>('button[aria-label="Minimise Inbox"]')!.click();
    await flush();
    expect(card.getAttribute('data-pk')).toBe('pb-inbox/min');
    // The bar is drawn and is a <header> with an <h2> title, as the reference draws the minimised head.
    expect(drawn(bar)).toBe(true);
    expect(drawn(root.querySelector('.pb-inbox-head')!)).toBe(false);
    expect(bar.tagName).toBe('HEADER');
    expect(bar.querySelector('.pb-inbox-title')!.tagName).toBe('H2');
    expect(keys('.pb-inbox-min')).toEqual(['#head']);
    expect(all().filter((key) => key === '#head')).toEqual(['#head']);
    expect(keys('.pb-inbox-min .pb-inbox-title')).toEqual(['#title']);
    expect(keys('.pb-inbox-min .pb-inbox-sum')).toEqual(['#summary']);
    expect(keys('.pb-inbox-min button[aria-label="Expand Inbox"]')).toEqual(['#expand']);
    expect(keys('.pb-inbox-min button[aria-label="Close Inbox"]')).toEqual(['#close']);
    // The hidden head and what it holds carry no key, so each key is on one drawn element.
    expect(keys('.pb-inbox-head, .pb-inbox-head *')).toEqual(
      [...root.querySelectorAll('.pb-inbox-head, .pb-inbox-head *')].map(() => null),
    );

    root.querySelector<HTMLButtonElement>('button[aria-label="Expand Inbox"]')!.click();
    await flush();
    expect(keys('.pb-inbox-head')).toEqual(['#head']);
    expect(drawn(bar)).toBe(false);
    expect(keys('.pb-inbox-min, .pb-inbox-min *').every((key) => key === null)).toBe(true);
  });
});
