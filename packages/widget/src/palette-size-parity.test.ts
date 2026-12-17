// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBoundary } from './boundary';
import { inboxTool } from './inbox-tool';
import { createOverlay, type Overlay } from './overlay';
import { palette } from './palette';
import { watchKeys } from './parity-keys';
import { applyTheme } from './theme';

// the palette of docs/design/inbox-panel.html (t-palette) takes the reference text colour and font from
// its host, and the Inbox button counts with the reference key only when there is something to count.
const scope = globalThis as { __passback?: unknown };
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
let overlay: Overlay | undefined;
let stop: (() => void) | undefined;

afterEach(() => {
  stop?.();
  overlay?.destroy();
  overlay = stop = undefined;
  delete scope.__passback;
  document.head.innerHTML = '';
  document.body.innerHTML = '';
});

async function widget(needs: number) {
  const inbox = { needs: () => needs, subscribe: () => () => undefined };
  scope.__passback = { fx: { addons: [palette, inboxTool] }, caps: ['list'], inbox };
  const script = document.head.appendChild(document.createElement('script'));
  script.setAttribute('data-passback-panel', '/@passback/panel.js');
  const host = document.body.appendChild(document.createElement('div'));
  const root = host.attachShadow({ mode: 'open' });
  applyTheme(host, document, window);
  stop = watchKeys(root, window, createBoundary(() => undefined).guard);
  overlay = createOverlay({
    doc: document,
    root,
    host,
    selectorOf: (el) => el.tagName.toLowerCase(),
    onSubmit: vi.fn(),
    drawing: { toggle: vi.fn(), cancel: vi.fn() },
  });
  await tick();
  return root;
}

describe('palette size parity', () => {
  it('B1 the palette box and its count badge have the sizes of the reference', async () => {
    const counted = await widget(3);
    const badge = counted.querySelector<HTMLElement>('.pb-inbox-badge')!;
    expect(badge.hidden).toBe(false);
    expect(badge.getAttribute('data-pk')).toBe('#count');
    const css = counted.querySelector('style[data-pb-palette-styles]')!.textContent!;
    // The host sets no width of its own; it takes the reference colour and font, as the reference host does.
    expect(css).toMatch(/:host \{ color: var\(--pb-color-text\); font: var\(--pb-font-body\); \}/);
    expect(css).not.toMatch(/:host[^{]*\{[^}]*width/);
    expect(css).toMatch(/button\[data-tool\], button\[data-act\]\) \{ width: 32px; height: 32px;/);
    stop?.();
    overlay?.destroy();
    document.body.innerHTML = '';
    const empty = await widget(0);
    const none = empty.querySelector<HTMLElement>('.pb-inbox-badge')!;
    expect(none.hidden).toBe(true);
    expect(none.hasAttribute('data-pk')).toBe(false);
  });
});
