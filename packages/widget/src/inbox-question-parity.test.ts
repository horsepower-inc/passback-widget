// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBoundary } from './boundary';
import { createOverlay } from './overlay';
import { watchKeys } from './parity-keys';
import { CLASS, SCHEME_ATTRIBUTE } from './styles';

// with the Inbox panel hidden, the agent's question waits on its mark as a bubble (t-question of
// docs/design/inbox-panel.html). The bubble is drawn the way the dev server delivers a question: a status on a mark.
const QUESTION = 'Should the total also move above the items, or only get bold?';

let stops: Array<() => void> = [];
afterEach(() => {
  stops.forEach((stop) => stop());
  stops = [];
  delete (globalThis as { __passback?: unknown }).__passback;
  document.body.innerHTML = '';
});

/** The answer capability on the window bridge, as the local integration gives it. */
function bridge(sent: Array<[string, unknown]>): void {
  const listeners: Array<(data: unknown) => void> = [];
  (globalThis as { __passback?: unknown }).__passback = {
    caps: ['answer'],
    hot: {
      send: (event: string, data: unknown) => {
        sent.push([event, data]);
        listeners.forEach((cb) => cb({ markId: 'm1', state: 'running' }));
      },
      on: (_event: string, cb: (data: unknown) => void) => listeners.push(cb),
      off: () => undefined,
    },
  };
}

async function asked(scheme: string) {
  const host = document.body.appendChild(document.createElement('div'));
  host.setAttribute(SCHEME_ATTRIBUTE, scheme);
  const root = host.attachShadow({ mode: 'open' });
  stops.push(watchKeys(root, window, createBoundary(() => undefined).guard));
  const overlay = createOverlay({
    doc: document,
    root,
    host,
    selectorOf: (el) => el.tagName.toLowerCase(),
    onSubmit: vi.fn(),
  });
  stops.push(() => overlay.destroy());
  overlay.arm();
  const target = document.body.appendChild(document.createElement('div'));
  target.dispatchEvent(
    new MouseEvent('click', { bubbles: true, cancelable: true, composed: true }),
  );
  const input = root.querySelector<HTMLTextAreaElement>(`.${CLASS.input}`)!;
  input.value = 'Total row should be bold';
  input.dispatchEvent(new Event('input'));
  input.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
  );
  overlay.acked('m1', false);
  overlay.status({ markId: 'm1', state: 'question', message: QUESTION });
  await new Promise((resolve) => setTimeout(resolve, 0));
  return { host, root, bubble: root.querySelector<HTMLElement>(`.${CLASS.bubble}`)! };
}

const keyOf = (el: Element | null | undefined) => el?.getAttribute('data-pk');

describe('inbox question parity', () => {
  it('B1 the Inbox panel draws the question as a bubble with the reference keys', async () => {
    bridge([]);
    for (const scheme of ['light', 'dark']) {
      const { host, bubble } = await asked(scheme);
      expect(keyOf(host)).toBe(`pb-host/${scheme}`);
      expect(bubble.hasAttribute('data-pb-open')).toBe(true);
      expect(keyOf(bubble)).toBe('pb-bubble');
      // The reference's order: the ask line, the question, the answer box, its keys note and Answer.
      expect([...bubble.children].map(keyOf)).toEqual([
        'pb-reply-ask',
        'pb-reply-line',
        'pb-input',
        'pb-note',
        'pb-send',
      ]);
      expect(bubble.querySelector('[data-pk="pb-reply-ask"]')!.textContent).toBe(
        'The agent has a question',
      );
      expect(bubble.querySelector('[data-pk="pb-reply-line"]')!.textContent).toBe(QUESTION);
      expect(bubble.querySelector('[data-pk="pb-send"]')!.textContent).toBe('Answer');
      host.remove();
    }
  });

  it('B2 answering the question sends the same answer as before', async () => {
    const sent: Array<[string, unknown]> = [];
    bridge(sent);
    const { bubble } = await asked('light');
    const area = bubble.querySelector<HTMLTextAreaElement>('[data-pk="pb-input"]')!;
    area.value = '  Only bold  ';
    area.dispatchEvent(new Event('input'));
    bubble.querySelector<HTMLButtonElement>('[data-pk="pb-send"]')!.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(sent).toEqual([['passback:answer', { v: 1, markId: 'm1', text: 'Only bold' }]]);
  });
});
