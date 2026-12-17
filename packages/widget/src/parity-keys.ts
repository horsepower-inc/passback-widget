import { SCHEME_ATTRIBUTE } from './styles';

// the reference keys of docs/design/inbox-panel.html. Only the local core starts this module
// (index.ts, behind __PB_LOCAL__), so the hosted bundles and the chunks they load carry neither the
// table nor the code that writes it. The keys are written from the classes, roles and labels the widget
// already gives its elements, in the palette, the comment box and the Inbox panel alike, whichever chunk
// built them; an observer keeps them current as the widget redraws.

type Key = string | ((el: HTMLElement) => string | undefined);
type State = (el: HTMLElement) => string | undefined;
type Rule = [selector: string, key: Key, state?: State];

const on = (el: Element, name: string): boolean => el.getAttribute(name) === 'true';
const pressed: State = (el) => (on(el, 'aria-pressed') ? 'pressed' : undefined);
const selected: State = (el) => (on(el, 'aria-selected') ? 'selected' : undefined);
const slug = (text: string | null): string =>
  (text ?? '').trim().toLowerCase().replace(/\s+/g, '-');
const label = (name: string): string => `.pb-inbox button[aria-label="${name}"]`;
const SUMMARY = ['#needs', '#send', '#working'];
const launcherOpen = (el: HTMLElement): boolean =>
  el.parentElement?.hasAttribute('data-open') === true;

// First match wins. The t-palette drawing tools are a reference flaw (dark on dark) and stay unkeyed.
// Built on first use, not at load: nothing in this module runs unless the local core calls watchKeys.
const palette = (): Rule[] => [
  // the launcher ball and its open look (the cross), with the count badge.
  ['.pb-launcher', (el) => (el.hasAttribute('data-open') ? 'pb-launcher/open' : 'pb-launcher')],
  // Both icons stay mounted (one hidden by opacity); the reference keys only the one drawn in each state.
  ['.pb-launcher > .pb-ball', (el) => (launcherOpen(el) ? undefined : '#ball')],
  ['.pb-launcher > .pb-cross', (el) => (launcherOpen(el) ? '#cross' : undefined)],
  ['.pb-launcher > .pb-count', '#count'],
  ['.pb-palette', 'pb-palette'],
  ['button[data-tool="point"]', 'pb-tool/point', pressed],
  ['button[data-act="inbox"]', 'pb-tool/inbox', pressed],
  ['button[data-act="help"]', 'pb-tool/help'],
  ['.pb-palette-divider', 'pb-palette-divider'],
  // the reference names the count on the Inbox button #count; a badge with nothing to count is hidden and unkeyed.
  ['.pb-inbox-badge', (el) => (el.hidden ? undefined : '#count')],
  ['.pb-help', 'pb-help'],
  ['.pb-help > p', (el) => (el.querySelector('a') ? '#credit' : '#line')],
];

const commentBox = (): Rule[] => [
  ['.pb-bubble', 'pb-bubble'],
  ['.pb-input', 'pb-input'],
  ['.pb-bar', 'pb-bar'],
  ['.pb-actions', 'pb-actions'],
  ['.pb-send', 'pb-send'],
  ['.pb-note', 'pb-note'],
  // the question on its mark (t-question) is the answer box in the bubble: the ask line, then the question.
  ['.pb-bubble > p[data-tone="ask"]', 'pb-reply-ask'],
  ['.pb-bubble > p[data-tone="ask"] ~ p:not([class])', 'pb-reply-line'],
  ['[data-role="discard"]', 'pb-ico/discard'],
  ['[data-role="draw"]', 'pb-ico/draw', pressed],
  ['[data-role="add-more"]', 'pb-ico/add-more'],
  ['[data-role="voice"]', 'pb-ico/voice'],
  ['[data-role="voice-stop"]', 'pb-voice-btn/stop'],
  ['[data-role="voice-cancel"]', 'pb-voice-btn/cancel'],
  ['[data-role="voice-frame"]', 'pb-voice-frame'],
  ['[data-role="voice-chip"]', 'pb-voice-chip'],
  ['[data-role="voice-dot"]', '#dot'],
  ['[data-role="voice-clock"]', '#clock'],
  ['[data-role="voice-bars"]', '#bars'],
];

// The Inbox panel shell, its menu and the clear bar.
// a minimised panel draws its bar where the reference draws the head, so the bar takes the head's key.
// Whichever of the head and the bar the panel hides, it and what it holds stay unkeyed.
const hiddenBar = (el: HTMLElement): boolean =>
  el.closest('.pb-inbox[data-min] > .pb-inbox-head, .pb-inbox:not([data-min]) > .pb-inbox-min') !==
  null;
const live =
  (key: Key): Key =>
  (el) =>
    hiddenBar(el) ? undefined : typeof key === 'string' ? key : key(el);
const shell = (): Rule[] => [
  ['.pb-inbox', (el) => (el.hasAttribute('data-min') ? 'pb-inbox/min' : 'pb-inbox')],
  ['.pb-inbox-head', live('#head')],
  ['.pb-inbox-min', live('#head')],
  ['.pb-inbox-title', live('#title')],
  [label('Inbox menu'), live('#menu')],
  [label('Minimise Inbox'), live('#minimise')],
  [label('Expand Inbox'), live('#expand')],
  [label('Close Inbox'), live('#close')],
  ['.pb-inbox-sum', live('#summary')],
  [
    '.pb-inbox-sum > span',
    live((el) => SUMMARY[[...el.parentElement!.children].indexOf(el)] ?? ''),
  ],
  ['.pb-inbox-content', '#content'],
  ['.pb-inbox-agent', (el) => `pb-inbox-agent/${el.dataset.state ?? ''}`],
  ['.pb-cm', 'pb-cm'],
  ['.pb-cm-item', (el) => (el.hasAttribute('data-danger') ? 'pb-cm-item/danger' : 'pb-cm-item')],
  ['.pb-cm-count', '#count'],
  ['.pb-cm-note', 'pb-cm-note'],
  ['.pb-cb', 'pb-cb'],
  ['.pb-cb > span', '#text'],
  ['.pb-cb > button', '#undo'],
  // the clear workspace confirmation dialog.
  ['.pb-cd', 'pb-cd'],
  ['.pb-cd-box', 'pb-cd-box'],
  // the explanatory lines (the working note first) and the check label of the dialog.
  ['.pb-cd-note', 'pb-cd-line/note'],
  ['.pb-cd-line', 'pb-cd-line'],
  ['.pb-cd-check', 'pb-cd-check'],
  ['.pb-cd-actions', 'pb-cd-actions'],
  ['.pb-cd-cancel', 'pb-cd-cancel'],
  ['.pb-cd-confirm', 'pb-cd-confirm'],
];

// The view: sections, rows and footer.
const view = (): Rule[] => [
  ['.pb-iv', 'pb-iv'],
  ['.pb-iv-menu', 'pb-iv-menu'],
  ['.pb-iv-tab', 'pb-iv-tab', selected],
  ['.pb-iv-count', (el) => (el.hasAttribute('data-needs') ? 'pb-iv-count/needs' : 'pb-iv-count')],
  ['.pb-iv-list', 'pb-iv-list'],
  ['.pb-iv-note', 'pb-iv-note'],
  ['.pb-iv-empty', 'pb-iv-empty'],
  ['.pb-iv-group', 'pb-iv-group'],
  ['.pb-iv-row[data-muted]', 'pb-iv-row/muted'],
  ['.pb-iv-row', 'pb-iv-row', selected],
  ['.pb-iv-n', '#n'],
  ['.pb-iv-comment', '#comment'],
  ['.pb-iv-line', '#line'],
  ['.pb-iv-dest', 'pb-iv-dest'],
  ['.pb-iv-dest-btn', (el) => `pb-iv-dest-btn/${el.dataset.dest ?? ''}`, pressed],
  ['.pb-iv-acts', 'pb-iv-acts'],
  // Delete, Open, Park, Accept, Still wrong, Withdraw: the reference names an action by its label.
  ['.pb-iv-act', (el) => `pb-iv-act/${slug(el.textContent)}`],
  ['.pb-iv-foot', 'pb-iv-foot'],
  ['.pb-iv-total', '#total'],
  ['.pb-iv-file', 'pb-iv-file'],
  ['.pb-iv-send', 'pb-iv-send'],
];

// the open task of t-question, the whole conversation and its answer box. The line's key follows
// its kind (comment, status, agent, verdict, question).
const task = (): Rule[] => [
  ['.pb-it', 'pb-it'],
  ['.pb-it-head', 'pb-it-head'],
  ['.pb-it-back', '#back'],
  ['.pb-it-title', '#title'],
  ['.pb-it-n', '#n'],
  ['.pb-it-name', '#name'],
  ['.pb-it-facts', '#facts'],
  ['.pb-it-lines', 'pb-it-lines'],
  ['.pb-it-line', (el) => `pb-it-line/${el.dataset.kind ?? ''}`],
  ['.pb-it-meta', '#meta'],
  ['.pb-it-who', '#who'],
  ['.pb-it-at', '#at'],
  ['.pb-it-text', '#text'],
  ['.pb-it-answer', 'pb-it-answer'],
  ['.pb-it-box', 'pb-it-box'],
  ['.pb-it-actions', 'pb-it-actions'],
  ['.pb-it-note', 'pb-it-note'],
  ['.pb-it-withdraw', 'pb-it-withdraw'],
  ['.pb-it-send', 'pb-it-send'],
];

// The attributes a key or a drawn state is read from; data-pk itself is not one, so writing never loops.
const WATCHED = [
  'class',
  'aria-pressed',
  'aria-selected',
  'aria-label',
  'data-min',
  'data-open',
  'hidden',
  'data-muted',
  'data-state',
  'data-danger',
  'data-needs',
  'data-dest',
  'data-role',
  'data-kind',
];

type Table = { rules: Rule[]; any: string };
let table: Table | undefined;
function tableOf(): Table {
  if (table) return table;
  const list = [...palette(), ...commentBox(), ...shell(), ...view(), ...task()];
  return (table = { rules: list, any: list.map(([selector]) => selector).join() });
}

function keyOne(el: HTMLElement, root: ShadowRoot): void {
  const rule = tableOf().rules.find(([selector]) => el.matches(selector));
  if (!rule) return;
  const [, key, state] = rule;
  const value = typeof key === 'string' ? key : key(el);
  // A rule may leave an element unkeyed in one state: a key from the other state is dropped.
  if (value === undefined) {
    el.removeAttribute('data-pk');
    el.removeAttribute('data-pk-state');
    return;
  }
  el.setAttribute('data-pk', value);
  // A focused element without a drawn pressed or selected state is drawn as focus.
  const drawn = state?.(el) ?? (root.activeElement === el ? 'focus' : undefined);
  if (drawn === undefined) el.removeAttribute('data-pk-state');
  else el.setAttribute('data-pk-state', drawn);
}

function keyTree(node: Node, root: ShadowRoot): void {
  if (!(node instanceof HTMLElement)) return;
  keyOne(node, root);
  node.querySelectorAll<HTMLElement>(tableOf().any).forEach((el) => keyOne(el, root));
}

function keyHost(host: Element): void {
  const scheme = host.getAttribute(SCHEME_ATTRIBUTE);
  if (scheme) host.setAttribute('data-pk', `pb-host/${scheme}`);
}

type Guard = <A extends unknown[], R>(fn: (...args: A) => R) => (...args: A) => R | undefined;

/** Keys the widget host and everything in its shadow root, and keeps the keys current. Returns the disposer. */
export function watchKeys(root: ShadowRoot, win: Window, guard: Guard): () => void {
  const sync = guard((records: MutationRecord[]): void => {
    for (const record of records) {
      if (record.target === root.host) keyHost(root.host);
      else if (record.type === 'attributes') keyTree(record.target, root);
      else {
        // A label set by textContent replaces the children: the action key follows the new label.
        if (record.target instanceof HTMLElement) keyOne(record.target, root);
        record.addedNodes.forEach((node) => keyTree(node, root));
      }
    }
  });
  const focus = guard((event: Event): void => {
    if (event.target instanceof HTMLElement) keyOne(event.target, root);
  });
  const blur = guard((event: Event): void => {
    const el = event.target;
    if (el instanceof HTMLElement && el.getAttribute('data-pk-state') === 'focus')
      el.removeAttribute('data-pk-state');
  });
  const Observer = (win as Window & typeof globalThis).MutationObserver;
  const observer = new Observer((records) => sync(records));
  const watch = { subtree: true, childList: true, attributes: true, attributeFilter: WATCHED };
  observer.observe(root, watch);
  observer.observe(root.host, { attributes: true, attributeFilter: [SCHEME_ATTRIBUTE] });
  root.addEventListener('focusin', focus);
  root.addEventListener('focusout', blur);
  keyHost(root.host);
  root.childNodes.forEach((node) => keyTree(node, root));
  return () => {
    observer.disconnect();
    root.removeEventListener('focusin', focus);
    root.removeEventListener('focusout', blur);
  };
}
