import { agentLine } from './agent-line';
import { createBoundary } from './boundary';
import { createInboxFeed, type InboxFeed } from './inbox-feed';
import { countsOf } from './inbox-sections';
import { mountInboxMenu, type InboxMenuMount } from './inbox-menu';
import { mountInboxView, type InboxViewMount } from './inbox-view';

// The local Inbox panel shell, built as its own chunk (dist/passback-panel.js) and opened on demand.
export type InboxPanelOptions = {
  root: ShadowRoot;
  win: Window;
  anchor: Element;
  onClose?: () => void;
  onMenu?: () => void;
  onOpen?: (id: string) => void;
};
export type InboxPanelSession = {
  element: HTMLElement;
  content: HTMLElement;
  close(): void;
  setAgent(raw: unknown): void;
};
export type InboxPanelOpen = (opts: InboxPanelOptions) => InboxPanelSession | undefined;

// The panel width is a constant of this chunk, not a shared token.
const PANEL_WIDTH = '380px';
const GAP = '8px';
const STATE_KEY = 'pb-inbox-panel';
const STYLE = 'data-pb-inbox-style';

function rules(): string {
  return `.pb-inbox {
  position: fixed;
  z-index: var(--pb-z);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  width: min(${PANEL_WIDTH}, calc(100vw - 2 * var(--pb-space-gap)));
  background: var(--pb-color-surface);
  color: var(--pb-color-text);
  border: thin solid var(--pb-color-border);
  border-radius: var(--pb-radius-box);
  box-shadow: var(--pb-shadow-box);
  font: var(--pb-font-body);
  pointer-events: auto;
  max-height: calc(100vh - 68px);
}

.pb-inbox-head {
  display: flex;
  flex: none;
  align-items: center;
  gap: 4px;
  height: 44px;
  box-sizing: border-box;
  padding: 8px 8px 8px 10px;
  border-bottom: thin solid var(--pb-color-border);
}

.pb-inbox-title {
  flex: 1;
  margin: 0;
  font: inherit;
  font-weight: 600;
}

.pb-inbox-close,
.pb-inbox-expand,
.pb-inbox-head-menu,
.pb-inbox-head-shrink {
  display: grid;
  align-items: center;
  justify-items: center;
}

.pb-inbox-head,
.pb-inbox-min .pb-inbox-title,
.pb-inbox-head .pb-inbox-close,
.pb-inbox-min .pb-inbox-close {
  font-size: 13px;
}

.pb-inbox-head button,
.pb-inbox-min button {
  border: thin solid var(--pb-color-border);
  border-radius: var(--pb-radius-control);
  background: transparent;
  color: var(--pb-color-text);
  font: inherit;
  cursor: pointer;
  width: 28px;
  height: 28px;
  padding: 0;
}

.pb-inbox button:focus-visible,
.pb-inbox input:focus-visible,
.pb-inbox textarea:focus-visible,
.pb-inbox [tabindex]:focus-visible {
  outline: 2px solid var(--pb-color-work);
  outline-offset: 0;
}

${scrollRules()}

${barRules()}`;
}

function scrollRules(): string {
  return `.pb-inbox-content {
  display: flex;
  flex-direction: column;
  padding: var(--pb-space-pad);
  overflow-y: auto;
  min-height: 0;
}

/* The card grows to its max-height; past it the list and the task's lines scroll, not the 50vh/40vh caps. */
.pb-inbox .pb-iv,
.pb-inbox .pb-it {
  display: flex;
  flex-direction: column;
  flex: 0 1 auto;
  min-height: 0;
}

.pb-inbox .pb-iv-list,
.pb-inbox .pb-it-lines {
  flex: 0 1 auto;
  min-height: 0;
  max-height: none;
  overflow-y: auto;
}

/* the open task fills the card's content and its lines take the free height, as the reference's do. */
.pb-inbox .pb-iv:has(> .pb-it),
.pb-inbox .pb-it,
.pb-inbox .pb-it-lines { flex: 1 1 auto; }`;
}

function barRules(): string {
  return `.pb-inbox-min {
  display: none;
  align-items: center;
  gap: 4px;
  padding: 8px 8px 8px 10px;
  height: 44px;
  box-sizing: border-box;
  font-size: 13px;
}

.pb-inbox[data-min] .pb-inbox-min { display: flex; }
.pb-inbox[data-min] .pb-inbox-content,
.pb-inbox[data-min] .pb-inbox-agent,
.pb-inbox[data-min] > .pb-inbox-head { display: none; }

.pb-inbox-min .pb-inbox-title { flex: none; }
.pb-inbox-min .pb-inbox-sum { flex: none; display: flex; gap: var(--pb-space-gap); font-size: var(--pb-font-small); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--pb-color-text-muted); }
.pb-inbox-min .pb-inbox-sum > span { display: block; }
.pb-inbox-min .pb-inbox-sum > span:first-child { color: var(--pb-color-ask); }

.pb-inbox-agent {
  flex: none;
  padding: 8px 10px;
  color: var(--pb-color-text-muted);
  font-size: var(--pb-font-small);
}

.pb-inbox-agent::before {
  content: '●';
  margin-right: var(--pb-space-gap);
  color: var(--pb-color-text-muted);
}

.pb-inbox-agent[data-state='waiting']::before {
  color: var(--pb-color-ok);
}

.pb-inbox-agent[data-state='working']::before {
  color: var(--pb-color-accent);
}`;
}

function headerButton(doc: Document, label: string, name: string): HTMLButtonElement {
  const button = doc.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.setAttribute('aria-label', name);
  return button;
}

type Parts = {
  style: HTMLStyleElement;
  card: HTMLElement;
  menu: HTMLButtonElement;
  shrink: HTMLButtonElement;
  shut: HTMLButtonElement;
  grow: HTMLButtonElement;
  shut2: HTMLButtonElement;
  sum: HTMLElement;
  content: HTMLElement;
};

function build(doc: Document): Parts {
  const style = doc.createElement('style');
  style.setAttribute(STYLE, '');
  style.textContent = rules();
  const card = doc.createElement('section');
  card.className = 'pb-inbox';
  card.setAttribute('role', 'region');
  card.setAttribute('aria-label', 'Inbox');
  card.style.pointerEvents = 'auto';
  const head = doc.createElement('header');
  head.className = 'pb-inbox-head';
  const title = doc.createElement('h2');
  title.className = 'pb-inbox-title';
  title.textContent = 'Inbox';
  const menu = headerButton(doc, '⋯', 'Inbox menu');
  const shrink = headerButton(doc, '–', 'Minimise Inbox');
  menu.classList.add('pb-inbox-head-menu');
  shrink.classList.add('pb-inbox-head-shrink');
  const shut = headerButton(doc, '✕', 'Close Inbox');
  shut.className = 'pb-inbox-close';
  head.append(title, menu, shrink, shut);
  const bar = doc.createElement('header');
  bar.className = 'pb-inbox-min';
  const barTitle = doc.createElement('h2');
  barTitle.className = 'pb-inbox-title';
  barTitle.textContent = 'Inbox';
  const sum = doc.createElement('span');
  sum.className = 'pb-inbox-sum';
  const grow = headerButton(doc, '+', 'Expand Inbox');
  grow.classList.add('pb-inbox-expand');
  const shut2 = headerButton(doc, '✕', 'Close Inbox');
  shut2.className = 'pb-inbox-close';
  bar.append(barTitle, sum, grow, shut2);
  const content = doc.createElement('div');
  content.className = 'pb-inbox-content';
  card.append(head, bar, content);
  return { style, card, menu, shrink, shut, grow, shut2, sum, content };
}

// Measured once on open: 8px above the palette, right edge aligned with the ball's.
function place(card: HTMLElement, win: Window, root: ShadowRoot, anchor: Element): void {
  const bar = anchor.closest?.('.pb-palette') ?? anchor;
  const ball = root.querySelector('.pb-launcher') ?? anchor;
  card.style.position = 'fixed';
  card.style.bottom = `calc(${win.innerHeight - bar.getBoundingClientRect().top}px + ${GAP})`;
  card.style.right = `${win.innerWidth - ball.getBoundingClientRect().right}px`;
}

type Saved = 'open' | 'min' | 'closed';
function save(win: Window, state: Saved): void {
  try {
    win.sessionStorage.setItem(STATE_KEY, state);
  } catch {
    // Storage may be blocked; the panel works without it.
  }
}
function saved(win: Window): Saved {
  try {
    const value = win.sessionStorage.getItem(STATE_KEY);
    return value === 'min' || value === 'open' ? value : 'closed';
  } catch {
    return 'closed';
  }
}

// One span per count: the reference's #needs, #send and #working parts each have an element.
function paintSummary(sum: HTMLElement, rows: Parameters<typeof countsOf>[0], kept: number): void {
  const c = countsOf(rows, kept, false);
  const doc = sum.ownerDocument;
  const part = (text: string): HTMLElement => {
    const span = doc.createElement('span');
    span.textContent = text;
    return span;
  };
  const parts = [`${c.needs} needs you`, `${c.send} to send`, `${c.working} working`].map(part);
  sum.replaceChildren(...parts);
}

type Keep = { comment: string }[];
function keptCount(win: Window): number {
  try {
    const kept = (win as unknown as { __passback?: { kept?: unknown } }).__passback?.kept;
    const rows = typeof kept === 'function' ? (kept as () => unknown)() : kept;
    return Array.isArray(rows) ? (rows as Keep).length : 0;
  } catch {
    return 0;
  }
}

type EscapeCtx = { card: HTMLElement; anchor: Element; inner(): boolean; shut(): void };
// Window capture runs before the widget's document listener that dismisses the palette:
// Esc from the panel or its Inbox button closes a dialog, menu, reopen box or task first, then the panel.
function escapeFrom(event: KeyboardEvent, { card, anchor, inner, shut }: EscapeCtx): void {
  if (event.key !== 'Escape' || event.isComposing || event.keyCode === 229) return;
  const path = event.composedPath();
  const inside = path.includes(card);
  if (!inside && !path.includes(anchor)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (inner()) return;
  shut();
  if (inside) (anchor as HTMLElement).focus?.();
}

export const openInboxPanel: InboxPanelOpen = (opts) => {
  const { root, win, anchor, onClose, onMenu, onOpen } = opts;
  let parts: Parts | undefined;
  let closed = false;
  let view: InboxViewMount | undefined;
  let menu: InboxMenuMount | undefined;
  let feed: InboxFeed | undefined;
  const listeners: [HTMLButtonElement, () => void][] = [];
  const teardown = (): void => {
    closed = true;
    menu?.();
    view?.();
    feed?.dispose();
    for (const [button, listener] of listeners) button.removeEventListener('click', listener);
    listeners.length = 0;
    win.removeEventListener('keydown', escapeKey, true);
    parts?.card.remove();
    parts?.style.remove();
    save(win, 'closed');
  };
  let card: HTMLElement | undefined;
  const inner = (): boolean => !!(menu?.escape() || view?.escape());
  const onEscape = (event: KeyboardEvent): void => {
    if (!closed && card) escapeFrom(event, { card, anchor, inner, shut: shutPanel });
  };
  const shutPanel = (): void => {
    if (closed) return;
    teardown();
    onClose?.();
  };
  const boundary = createBoundary(teardown);
  const escapeKey = boundary.guard(onEscape);
  const listen = (button: HTMLButtonElement, fn: () => void): void => {
    const listener = boundary.guard(fn) as () => void;
    listeners.push([button, listener]);
    button.addEventListener('click', listener);
  };
  let agent: HTMLElement | undefined;
  const setAgent = boundary.guard((raw: unknown): void => {
    if (closed || !parts) return;
    const next = agentLine(raw);
    if (!next) {
      agent?.remove();
      agent = undefined;
      return;
    }
    if (!agent) {
      agent = parts.card.ownerDocument.createElement('div');
      agent.className = 'pb-inbox-agent';
      agent.setAttribute('role', 'status');
      agent.setAttribute('aria-live', 'polite');
      parts.card.firstElementChild?.after(agent);
    }
    agent.setAttribute('data-state', next.state);
    agent.textContent = next.text;
  });
  const session = boundary.guard((): InboxPanelSession => {
    parts = build(root.ownerDocument);
    root.append(parts.style, parts.card);
    listen(parts.menu, () => onMenu?.());
    const { content } = parts;
    card = parts.card;
    const summary = (): void => {
      if (parts) paintSummary(parts.sum, feed?.rows() ?? [], keptCount(win));
    };
    const minimise = (on: boolean): void => {
      if (closed || !parts) return;
      parts.card.toggleAttribute('data-min', on);
      if (on) summary();
      save(win, on ? 'min' : 'open');
      (on ? parts.grow : parts.shrink).focus();
    };
    listen(parts.shrink, () => minimise(true));
    listen(parts.grow, () => minimise(false));
    listen(parts.shut, shutPanel);
    listen(parts.shut2, shutPanel);
    place(card, win, root, anchor);
    view = mountInboxView({ content, host: root.host, win, onOpen });
    menu = mountInboxMenu({ card, button: parts.menu, win });
    win.addEventListener('keydown', escapeKey, true);
    const shown = (): void => {
      void setAgent(feed?.agent());
      if (card?.hasAttribute('data-min')) summary();
    };
    feed = createInboxFeed(win, shown);
    shown();
    card.toggleAttribute('data-min', saved(win) === 'min');
    summary();
    save(win, saved(win) === 'min' ? 'min' : 'open');
    return {
      element: card,
      content,
      setAgent: (raw) => void setAgent(raw),
      close: () => {
        if (!closed) teardown();
      },
    };
  })();
  return boundary.tripped() ? undefined : session;
};

// Evaluating the chunk registers the opener without mounting anything.
const scope = globalThis as { __passback?: Record<string, unknown> };
scope.__passback = Object.assign(scope.__passback ?? {}, { panel: openInboxPanel });
