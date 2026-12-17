import { loadPanelOpen, type InboxPanelSession } from './panel-loader';
import { announcePopup, joinPopupGroup } from './popup-group';
import type { MarkRow } from './tray-view';

export type InboxToolCtx = {
  root: ShadowRoot;
  host: HTMLElement;
  rows: { rows(): readonly MarkRow[] };
};

type Store = { needs(): number; subscribe(cb: () => void): () => void };
type Scope = { __passback?: Record<string, unknown> };

const NS = 'http://www.w3.org/2000/svg';
const LIST_PATH = 'M6 4h7.5M6 8h7.5M6 12h7.5M2.5 4h.01M2.5 8h.01M2.5 12h.01';
const RULES = `
.pb-palette-divider { order: 89; width: 1px; height: 20px; background: var(--pb-color-border); }
.pb-palette button[data-act='inbox'] { order: 90; position: relative; }
.pb-inbox-badge { position: absolute; top: -4px; right: -4px; min-width: 16px; padding: 0 4px; background: var(--pb-color-bad); color: var(--pb-color-on-status); }
`;

/** The panel chunk URL a local widget script names; empty on a hosted page. */
function panelSource(doc: Document): string {
  const script = doc.querySelector('script[data-passback-panel]');
  return script?.getAttribute('data-passback-panel')?.trim() ?? '';
}

function inboxButton(doc: Document): HTMLButtonElement {
  const button = doc.createElement('button');
  button.type = 'button';
  button.title = 'Inbox';
  button.setAttribute('aria-label', 'Inbox');
  button.setAttribute('aria-pressed', 'false');
  button.dataset.act = 'inbox';
  button.style.setProperty('--pb-i', '4');
  const svg = doc.createElementNS(NS, 'svg');
  const attrs = { viewBox: '0 0 16 16', width: '16', height: '16', 'aria-hidden': 'true' };
  Object.entries(attrs).forEach(([name, value]) => svg.setAttribute(name, value));
  const path = doc.createElementNS(NS, 'path');
  path.setAttribute('d', LIST_PATH);
  svg.append(path);
  button.append(svg);
  return button;
}

/** The Needs you count on the Inbox button; it counts only the comments that need the developer. */
function mountBadge(button: HTMLElement, win: Window): { dispose(): void } {
  const badge = button.ownerDocument.createElement('span');
  badge.className = 'pb-inbox-badge';
  badge.hidden = true;
  button.append(badge);
  // The window inbox store (the restore publishes it) is the only source; without it the badge stays hidden.
  const store = (win as unknown as { __passback?: { inbox?: Store } }).__passback?.inbox;
  const recount = (): void => {
    const n = store?.needs() ?? 0;
    badge.textContent = n > 0 ? String(n) : '';
    badge.hidden = n === 0;
  };
  const off = store?.subscribe(recount);
  recount();
  return { dispose: () => off?.() };
}

// The panel keeps its state in session storage; a reload in the same tab brings it back.
function wasOpen(win: Window): boolean {
  try {
    return /^(open|min)$/.test(win.sessionStorage.getItem('pb-inbox-panel') ?? '');
  } catch {
    return false;
  }
}

/** Collector-chunk add-on: on a local page, an Inbox tool next to ? that shows and hides the panel chunk. */
export function inboxTool(ctx: InboxToolCtx): void {
  const { root, host } = ctx;
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  const src = panelSource(doc);
  const bar = root.querySelector<HTMLElement>('.pb-palette');
  if (!src || !win || !bar) return;
  const style = doc.createElement('style');
  style.setAttribute('data-pb-inbox-tool-styles', '');
  style.textContent = RULES;
  const divider = doc.createElement('span');
  divider.className = 'pb-palette-divider';
  divider.setAttribute('aria-hidden', 'true');
  const button = inboxButton(doc);
  const badge = mountBadge(button, win);
  let session: InboxPanelSession | undefined;
  let loading = false;
  let ticket = 0;
  const press = (on: boolean): void => button.setAttribute('aria-pressed', String(on));
  const hide = (): void => {
    ticket += 1;
    loading = false;
    const open = session;
    session = undefined;
    open?.close();
    press(false);
  };
  const show = (): void => {
    announcePopup(bar, 'inbox');
    const mine = ++ticket;
    loading = true;
    press(true);
    const fail = (): void => {
      if (mine !== ticket) return;
      loading = false;
      press(false);
    };
    loadPanelOpen(doc, win, src)
      .then((open) => {
        if (mine !== ticket) return;
        loading = false;
        session = open({
          root,
          win,
          anchor: button,
          onClose: () => {
            session = undefined;
            press(false);
          },
          onMenu: () => undefined,
        });
        if (!session) press(false);
      })
      .catch(fail);
  };
  const click = (): void => {
    if (loading) return;
    if (session) hide();
    else show();
  };
  // The palette starts closed after a reload: opening it brings back a panel the tab left open or minimised.
  const sync = (): void => {
    if (session || loading) {
      if (!bar.hasAttribute('data-open')) hide();
    } else if (bar.hasAttribute('data-open') && wasOpen(win)) show();
  };
  const watch = new MutationObserver(sync);
  const scope = win as unknown as Scope;
  const kept = (): readonly MarkRow[] => ctx.rows.rows();
  const dispose = (): void => {
    hide();
    watch.disconnect();
    badge.dispose();
    leave();
    button.removeEventListener('click', click);
    host.removeEventListener('passback:dispose', dispose);
    if (scope.__passback?.kept === kept) delete scope.__passback.kept;
    button.remove();
    divider.remove();
    style.remove();
  };
  scope.__passback = Object.assign(scope.__passback ?? {}, { kept });
  const leave = joinPopupGroup(bar, 'inbox', () => {
    if (session || loading) hide();
  });
  watch.observe(bar, { attributes: true, attributeFilter: ['data-open'] });
  button.addEventListener('click', click);
  host.addEventListener('passback:dispose', dispose);
  root.append(style);
  bar.append(divider, button);
  // A reload in the same tab brings the panel back as it was (the panel keeps its state in session storage).
  sync();
}
