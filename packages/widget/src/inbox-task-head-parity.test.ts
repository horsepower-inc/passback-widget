// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import type { InboxRowView } from './inbox-sections';
import { taskNode, type TaskContext } from './inbox-task';
import { inboxViewRules } from './inbox-view-styles';

// the head of the task screen (t-question of docs/design/inbox-panel.html) draws the task's title as the
// reference does: a block of normal text whose name wraps onto as many lines as the panel's width needs, so the
// reference's task takes its two lines (title 36 px, name 330 px) and the head its 105 px.
const TITLE = 'Total row should be bold and separated from the items.';

const row: InboxRowView = {
  id: 'n',
  status: 'ack',
  iteration: 2,
  comment: TITLE,
  createdAt: '2026-11-30T09:00:00.000Z',
  route: '/cart',
  iterations: [],
};

afterEach(() => {
  document.body.innerHTML = '';
  document.head.innerHTML = '';
});

describe('inbox task head parity', () => {
  it('B1 the task head draws its title at the reference size', () => {
    const style = document.head.appendChild(document.createElement('style'));
    style.textContent = inboxViewRules();
    const ctx: TaskContext = {
      port: undefined,
      mac: false,
      state: { draft: '', failed: false },
      close: () => undefined,
    };
    const view = taskNode(document, row, undefined, ctx);
    document.body.append(view);
    const title = view.querySelector<HTMLElement>('.pb-it-head > .pb-it-title');
    const name = title?.querySelector<HTMLElement>('.pb-it-name');
    // The whole title is drawn, not cut to one line.
    expect(name?.textContent).toBe(TITLE);
    expect(title?.children.length).toBe(1);
    const box = window.getComputedStyle(title as HTMLElement);
    expect(box.display).toBe('block');
    expect(box.fontWeight).toBe('600');
    // The name is the title's inline text, as the reference's span is.
    expect(name?.tagName).toBe('SPAN');
    // No rule of the title or its name fixes a size, holds the text on one line or cuts it.
    const rules = [...(style.sheet?.cssRules ?? [])].filter(
      (rule): rule is CSSStyleRule =>
        rule instanceof CSSStyleRule && /\.pb-it-(title|name)\b/.test(rule.selectorText),
    );
    expect(rules.length).toBeGreaterThan(0);
    for (const rule of rules)
      for (const prop of [
        'height',
        'max-height',
        'width',
        'max-width',
        'white-space',
        'overflow',
        'text-overflow',
        'display',
        'flex',
      ])
        expect(rule.style.getPropertyValue(prop), `${rule.selectorText} ${prop}`).toBe('');
  });
});
