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

describe('parity keys of the clear workspace dialog', () => {
  it('B1 the key map names every element of the confirmation dialog', async () => {
    const host = document.body.appendChild(document.createElement('div'));
    const root = host.attachShadow({ mode: 'open' });
    stop = watchKeys(root, window, createBoundary(() => undefined).guard);
    const panel = root.appendChild(document.createElement('div'));
    const dialog = openClearDialog({
      card: panel,
      win: window,
      counts: { comments: 2, fixed: 1, tracker: 0, working: 0 },
      onConfirm: () => undefined,
      onCancel: () => undefined,
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const keys = (selector: string) => root.querySelector(selector)?.getAttribute('data-pk');
    expect(keys('.pb-cd')).toBe('pb-cd');
    expect(keys('.pb-cd-box')).toBe('pb-cd-box');
    expect(keys('.pb-cd-actions')).toBe('pb-cd-actions');
    expect(keys('.pb-cd-cancel')).toBe('pb-cd-cancel');
    expect(keys('.pb-cd-confirm')).toBe('pb-cd-confirm');
    dialog.close();
  });
});
