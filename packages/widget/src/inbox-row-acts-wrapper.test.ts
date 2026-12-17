// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { inboxViewRules } from './inbox-view-styles';
import { mountInboxView } from './inbox-view';

type Cb = (data: unknown) => void;
const iso = { iterations: [], createdAt: 't', route: '/', iteration: 1 };

function mount(kept: unknown[]) {
  const doc = document.implementation.createHTMLDocument('');
  const host = doc.createElement('div');
  const content = doc.createElement('div');
  host.append(content);
  doc.body.append(host);
  const handlers = new Map<string, Cb>();
  const hot = { send: vi.fn(), on: (e: string, cb: Cb) => void handlers.set(e, cb), off: vi.fn() };
  const win = {
    __passback: { hot, caps: ['list'], kept },
    navigator: { platform: 'Linux' },
  } as unknown as Window;
  mountInboxView({ content, host, win });
  handlers.get('passback:items')?.({
    v: 1,
    truncated: false,
    items: [
      { id: 'n1', status: 'declined', comment: 'Needs one', ...iso },
      { id: 'w1', status: 'ack', comment: 'Working one', ...iso },
    ],
  });
  const row = (comment: string) =>
    [...content.querySelectorAll<HTMLElement>('.pb-iv-row')].find(
      (r) => r.querySelector('.pb-iv-comment')?.textContent === comment,
    )!;
  return { row };
}

describe('inbox row actions wrapper', () => {
  it('B1 the row actions sit in their own wrapper', () => {
    const act = vi.fn();
    const { row } = mount([{ n: 1, comment: 'Kept one', locked: false, act }]);
    // The Working row: its action sits in one wrapper, and no action button sits directly in the row.
    const working = row('Working one');
    const acts = [...working.children].filter((c) => c.matches('.pb-iv-acts'));
    expect(acts).toHaveLength(1);
    expect([...acts[0]!.children].map((b) => b.textContent)).toEqual(['Open']);
    expect([...working.children].some((c) => c.matches('button'))).toBe(false);
    // The wrapper keeps the reference's Park column, so the comment and line keep their width.
    expect(acts[0]!.hasAttribute('data-reserve')).toBe(true);
    expect(inboxViewRules()).toMatch(/\.pb-iv-acts\[data-reserve\] \{ width: 50px; \}/);
    // The rows the reference draws with a loose action keep it, and the actions behave as before.
    for (const name of ['Kept one', 'Needs one']) {
      const loose = row(name);
      expect(loose.querySelector('.pb-iv-acts')).toBeNull();
      expect([...loose.children].filter((c) => c.matches('button.pb-iv-act'))).toHaveLength(1);
    }
    row('Kept one').querySelector<HTMLElement>('.pb-iv-act')!.click();
    expect(act).toHaveBeenCalledWith('delete');
  });
});
