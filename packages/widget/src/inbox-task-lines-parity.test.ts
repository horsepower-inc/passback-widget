// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { createBoundary } from './boundary';
import { openInboxPanel } from './inbox-panel';
import type { InboxRowView } from './inbox-sections';
import { taskNode, type TaskContext } from './inbox-task';
import { inboxViewRules } from './inbox-view-styles';
import { watchKeys } from './parity-keys';

// the task screen's lines (t-question of docs/design/inbox-panel.html). The reference's time column is its
// inline stamp, 14:02, 33 px wide; the widget's column is the same inline stamp, so a line of today draws the clock
// alone at that width and a line of another day keeps its whole date on one line. The reference's task fills the
// panel's content and its line list takes the free height (flex: 1 1 auto), so the open task grows the same way.
let stops: Array<() => void> = [];
afterEach(() => {
  stops.forEach((stop) => stop());
  stops = [];
  document.body.innerHTML = '';
  document.head.innerHTML = '';
});

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const NOW = new Date(2026, 10, 30, 15, 0);
const local = (day: number, hours: number, minutes: number): string =>
  new Date(2026, 10, day, hours, minutes).toISOString();

const row: InboxRowView = {
  id: 'n',
  status: 'ack',
  iteration: 1,
  comment: 'Total row should be bold and separated from the items.',
  createdAt: local(30, 14, 2),
  route: '/cart',
  iterations: [{ n: 1, statuses: [{ state: 'working', at: local(29, 14, 3) }] }],
};

const ctx: TaskContext = {
  port: undefined,
  mac: true,
  state: { draft: '', failed: false },
  now: NOW,
  close: () => undefined,
};

describe('inbox task lines parity', () => {
  it('B1 the task lines draw the time column at the reference width', async () => {
    const style = document.head.appendChild(document.createElement('style'));
    style.textContent = inboxViewRules();
    const view = taskNode(document, row, undefined, ctx);
    document.body.append(view);
    const stamps = [...view.querySelectorAll<HTMLElement>('.pb-it-lines .pb-it-at')];
    // Today's line draws the reference's clock; the other day's keeps its whole date.
    expect(stamps.map((s) => s.textContent)).toEqual(['2026-11-29 14:03', '14:02']);
    for (const stamp of stamps) {
      const box = window.getComputedStyle(stamp);
      expect(stamp.tagName).toBe('SPAN');
      expect(box.whiteSpace).not.toBe('pre-wrap');
    }
    // No rule fixes the column's size, so its width is its stamp's: the reference's 33 px for 14:02, and a date
    // is never wrapped inside a narrow box.
    const rules = [...(style.sheet?.cssRules ?? [])].filter(
      (rule): rule is CSSStyleRule =>
        rule instanceof CSSStyleRule && /\.pb-it-at\b/.test(rule.selectorText),
    );
    for (const rule of rules)
      for (const prop of ['width', 'max-width', 'min-width', 'display', 'overflow-wrap'])
        expect(rule.style.getPropertyValue(prop)).toBe('');

    // In the panel, the open task fills the content and its line list takes the free height.
    const host = document.body.appendChild(document.createElement('div'));
    const root = host.attachShadow({ mode: 'open' });
    const anchor = root.appendChild(document.createElement('div'));
    stops.push(watchKeys(root, window, createBoundary(() => undefined).guard));
    const session = openInboxPanel({ root, win: window, anchor });
    expect(session).toBeDefined();
    stops.push(() => session?.close());
    await flush();
    const content = root.querySelector<HTMLElement>('.pb-inbox-content')!;
    // The view draws the open task inside its own root, as the reference's pb-iv holds its pb-it.
    const listed = content.appendChild(document.createElement('div'));
    listed.className = 'pb-iv';
    const opened = content.appendChild(document.createElement('div'));
    opened.className = 'pb-iv';
    const task = opened.appendChild(taskNode(document, row, undefined, ctx));
    const lines = task.querySelector<HTMLElement>('.pb-it-lines')!;
    for (const node of [opened, task, lines]) {
      const box = window.getComputedStyle(node);
      expect(box.flexGrow).toBe('1');
      expect(box.minHeight).toBe('0');
    }
    expect(window.getComputedStyle(task).flexDirection).toBe('column');
    expect(window.getComputedStyle(lines).overflowY).toBe('auto');
    // A view with no open task keeps its content size: only the task screen grows.
    expect(window.getComputedStyle(listed).flexGrow).toBe('0');
  });
});
