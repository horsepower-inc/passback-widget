// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBoundary } from './boundary';
import { createBubble } from './bubble-view';
import { inboxTool } from './inbox-tool';
import { openInboxPanel } from './inbox-panel';
import { createOverlay, type Overlay } from './overlay';
import { palette } from './palette';
import { watchKeys } from './parity-keys';
import { CLASS, SCHEME_ATTRIBUTE } from './styles';
import { applyTheme } from './theme';

// The keys of docs/design/inbox-panel.html, written on the real palette, comment box and Inbox panel.
const scope = globalThis as { __passback?: unknown };
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
let overlay: Overlay | undefined;
let stop: (() => void) | undefined;

beforeEach(() => {
  // The panel chunk is opened in place below, never fetched.
  vi.spyOn(document.head, 'appendChild').mockImplementation(<T extends Node>(node: T): T => {
    if (node instanceof HTMLScriptElement && node.src) return node;
    return Node.prototype.appendChild.call(document.head, node) as T;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  stop?.();
  overlay?.destroy();
  overlay = stop = undefined;
  delete scope.__passback;
  document.head.innerHTML = '';
  document.body.innerHTML = '';
});

function widget() {
  const kept = [{ n: 1, comment: 'Make it bold', locked: false, act: () => undefined }];
  scope.__passback = { fx: { addons: [palette, inboxTool] }, caps: ['list'] };
  // The local build names the panel chunk; the Inbox button mounts only then.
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
  // The overlay publishes its own kept store; the panel reads this one comment instead.
  Object.assign(scope.__passback as object, { kept });
  root.querySelector<HTMLButtonElement>(`.${CLASS.launcher}`)!.click();
  return { host, root };
}

const keyed = (root: ParentNode, key: string) => root.querySelector(`[data-pk="${key}"]`);

function expectPalette(root: ShadowRoot): void {
  expect(keyed(root, 'pb-palette')?.getAttribute('role')).toBe('toolbar');
  const point = keyed(root, 'pb-tool/point');
  expect(point?.getAttribute('data-pk-state')).toBe('pressed');
  expect(keyed(root, 'pb-tool/inbox')?.getAttribute('aria-label')).toBe('Inbox');
  expect(keyed(root, 'pb-tool/help')?.textContent).toBe('?');
  expect(keyed(root, 'pb-palette-divider')).not.toBeNull();
  // a badge with nothing to count is hidden and unkeyed.
  expect(root.querySelector('.pb-inbox-badge')?.hasAttribute('data-pk')).toBe(false);
  expect(keyed(root, 'pb-help')?.getAttribute('role')).toBe('dialog');
}

function expectBubble(root: ShadowRoot): void {
  const box = keyed(root, 'pb-bubble')!;
  expect(box.className).toBe(CLASS.bubble);
  expect(keyed(box, 'pb-input')?.tagName).toBe('TEXTAREA');
  for (const key of ['pb-bar', 'pb-actions', 'pb-send', 'pb-ico/discard', 'pb-ico/add-more'])
    expect(keyed(box, key), key).not.toBeNull();
  const draw = keyed(box, 'pb-ico/draw') as HTMLButtonElement;
  expect(draw.getAttribute('aria-label')).toBe('Draw on the page');
}

function expectPanel(root: ShadowRoot, content: HTMLElement): void {
  expect(keyed(root, 'pb-inbox')?.getAttribute('role')).toBe('region');
  expect(keyed(root, '#head')?.tagName).toBe('HEADER');
  expect(keyed(root, '#menu')?.getAttribute('aria-label')).toBe('Inbox menu');
  expect(keyed(root, '#minimise')?.getAttribute('aria-label')).toBe('Minimise Inbox');
  expect(keyed(root, '#close')?.getAttribute('aria-label')).toBe('Close Inbox');
  expect(keyed(root, '#content')).toBe(content);
  expect(keyed(root, 'pb-iv')?.parentElement).toBe(content);
}

function expectList(root: ShadowRoot): void {
  expect(keyed(root, 'pb-iv-menu')?.getAttribute('role')).toBe('tablist');
  expect(keyed(root, 'pb-iv-tab')?.getAttribute('data-pk-state')).toBe('selected');
  expect(keyed(root, 'pb-iv-list')?.getAttribute('role')).toBe('listbox');
  expect(keyed(root, 'pb-iv-group')?.textContent).toBe('To send 1');
  const row = keyed(root, 'pb-iv-row')!;
  expect(row.getAttribute('data-pk-state')).toBe('selected');
  expect(keyed(row, '#n')?.textContent).toBe('1');
  expect(keyed(row, '#comment')?.textContent).toBe('Make it bold');
  expect(keyed(row, '#line')).not.toBeNull();
  expect(keyed(row, 'pb-iv-act/delete')?.textContent).toBe('Delete');
  expect(keyed(root, '#total')?.textContent).toBe('1 comment');
  expect(keyed(root, 'pb-iv-send')?.textContent).toContain('Send 1 to agent');
  expect(keyed(root, 'pb-iv-foot')).not.toBeNull();
}

async function expectMinimised(root: ShadowRoot): Promise<void> {
  keyed(root, '#minimise')!.dispatchEvent(new MouseEvent('click'));
  await tick();
  expect(keyed(root, 'pb-inbox/min')).not.toBeNull();
  expect(keyed(root, 'pb-inbox')).toBeNull();
  const summary = keyed(root, '#summary')!;
  expect(keyed(summary, '#needs')?.textContent).toBe('0 needs you');
  expect(keyed(summary, '#send')?.textContent).toBe('1 to send');
  expect(keyed(summary, '#working')?.textContent).toBe('0 working');
  const expand = keyed(root, '#expand')!;
  expect(expand.getAttribute('aria-label')).toBe('Expand Inbox');
  expect(expand.getAttribute('data-pk-state')).toBe('focus');
}

describe('parity keys', () => {
  it('B1 every reference key exists on the widget element it names', async () => {
    const { host, root } = widget();
    const scheme = host.getAttribute(SCHEME_ATTRIBUTE);
    const [onSend, onCancel, onKeep, onDiscard, onDraw] = [
      vi.fn(),
      vi.fn(),
      vi.fn(),
      vi.fn(),
      vi.fn(),
    ];
    createBubble(root, { anchor: { x: 10, y: 10 }, onSend, onCancel, onKeep, onDiscard, onDraw });
    const anchor = root.querySelector("button[data-act='inbox']")!;
    const session = openInboxPanel({ root, win: window, anchor })!;
    await tick();
    expect(host.getAttribute('data-pk')).toBe(`pb-host/${scheme}`);
    expectPalette(root);
    expectBubble(root);
    expectPanel(root, session.content);
    expectList(root);
    await expectMinimised(root);
    session.setAgent({ state: 'absent' });
    await tick();
    expect(keyed(root, 'pb-inbox-agent/absent')?.getAttribute('role')).toBe('status');
    session.close();
  });

  it('B1 the keys follow the theme and the drawn states as they change', async () => {
    const { host, root } = widget();
    await tick();
    host.setAttribute(SCHEME_ATTRIBUTE, 'light');
    await tick();
    expect(host.getAttribute('data-pk')).toBe('pb-host/light');
    host.setAttribute(SCHEME_ATTRIBUTE, 'dark');
    await tick();
    expect(host.getAttribute('data-pk')).toBe('pb-host/dark');
    const point = keyed(root, 'pb-tool/point')!;
    point.setAttribute('aria-pressed', 'false');
    await tick();
    expect(point.hasAttribute('data-pk-state')).toBe(false);
  });
});
