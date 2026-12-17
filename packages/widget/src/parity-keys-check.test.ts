// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { createBoundary } from './boundary';
import { openClearDialog } from './inbox-clear-dialog';
import { watchKeys } from './parity-keys';

let stop: (() => void) | undefined;

afterEach(() => {
  stop?.();
  stop = undefined;
  document.body.innerHTML = '';
});

describe('parity keys of the clear workspace dialog check and lines', () => {
  it('B1 the dialog check label and lines carry their keys', async () => {
    const host = document.body.appendChild(document.createElement('div'));
    const root = host.attachShadow({ mode: 'open' });
    stop = watchKeys(root, window, createBoundary(() => undefined).guard);
    const panel = root.appendChild(document.createElement('div'));
    const dialog = openClearDialog({
      card: panel,
      win: window,
      counts: { comments: 3, fixed: 0, tracker: 0, working: 1 },
      onConfirm: () => undefined,
      onCancel: () => undefined,
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const keys = (selector: string) =>
      [...root.querySelectorAll(selector)].map((el) => el.getAttribute('data-pk'));
    expect(keys('.pb-cd-check')).toEqual(['pb-cd-check']);
    expect(keys('.pb-cd-line')).toEqual(['pb-cd-line', 'pb-cd-line/note', 'pb-cd-line']);
    dialog.close();
  });
});
