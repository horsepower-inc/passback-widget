// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBoundary } from './boundary';
import { inboxTool } from './inbox-tool';
import { createOverlay, type Overlay } from './overlay';
import { palette } from './palette';
import { watchKeys } from './parity-keys';
import { CLASS } from './styles';
import { applyTheme } from './theme';

// the launcher key and the palette DOM order of docs/design/inbox-panel.html (t-palette).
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

async function widget(scheme?: string) {
  scope.__passback = { fx: { addons: [palette, inboxTool] }, caps: ['list'] };
  const script = document.head.appendChild(document.createElement('script'));
  script.setAttribute('data-passback-panel', '/@passback/panel.js');
  const host = document.body.appendChild(document.createElement('div'));
  const root = host.attachShadow({ mode: 'open' });
  applyTheme(host, document, window);
  if (scheme) host.setAttribute('data-pb-scheme', scheme);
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

describe('palette parity', () => {
  it('B1 the launcher carries the reference key of its role', async () => {
    const root = await widget();
    const launcher = root.querySelector<HTMLElement>(`.${CLASS.launcher}`)!;
    expect(launcher.getAttribute('data-pk')).toBe('pb-launcher');
    expect(launcher.querySelector('.pb-ball')?.getAttribute('data-pk')).toBe('#ball');
    expect(launcher.querySelector('.pb-cross')?.hasAttribute('data-pk')).toBe(false);
    launcher.setAttribute('data-open', '');
    await tick();
    // The reference keys only the drawn icon: the cross under the open launcher, never the hidden ball.
    expect(launcher.getAttribute('data-pk')).toBe('pb-launcher/open');
    expect(launcher.querySelector('.pb-cross')?.getAttribute('data-pk')).toBe('#cross');
    expect(launcher.querySelector('.pb-ball')?.hasAttribute('data-pk')).toBe(false);
    launcher.removeAttribute('data-open');
    await tick();
    expect(launcher.querySelector('.pb-ball')?.getAttribute('data-pk')).toBe('#ball');
    expect(launcher.querySelector('.pb-cross')?.hasAttribute('data-pk')).toBe(false);
  });

  it('B2 the palette buttons follow the reference order', async () => {
    for (const scheme of ['light', 'dark']) {
      const root = await widget(scheme);
      const bar = root.querySelector<HTMLElement>('.pb-palette')!;
      await tick();
      const keys = [...bar.children]
        .map((el) => el.getAttribute('data-pk'))
        .filter((key): key is string => key !== null);
      expect(keys, scheme).toEqual([
        'pb-tool/point',
        'pb-palette-divider',
        'pb-tool/inbox',
        'pb-tool/help',
        'pb-help',
      ]);
      stop?.();
      overlay?.destroy();
      document.head.innerHTML = '';
      document.body.innerHTML = '';
      delete scope.__passback;
    }
  });
});
