// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { assemblePayload } from './assemble';
import type { Fiber } from './react';
import { selectorChain } from './selectors';

function mark(): HTMLElement {
  document.body.innerHTML = '<div id="outer"><button data-testid="go" id="el">Go</button></div>';
  const el = document.getElementById('el')!;
  (el as unknown as Record<string, Fiber>)['__reactFiber$test'] = {
    tag: 0,
    type: function Shell() {},
    return: null,
    memoizedProps: {},
  };
  return el;
}

const kinds = (el: Element, fw?: 'react' | 'vue' | 'svelte') =>
  selectorChain(el, fw).map((s) => s.kind);

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('selectorChain with a configured framework', () => {
  it('the selector chain holds a react path only when the configured framework is react', () => {
    const el = mark();
    expect(kinds(el, 'react')).toContain('react');
    expect(kinds(el, 'vue')).not.toContain('react');
    expect(kinds(el, 'svelte')).not.toContain('react');
    expect(kinds(el, 'vue')).toEqual(['testid', 'id', 'role', 'css']);
    const payload = assemblePayload({
      el,
      comment: 'c',
      win: window,
      timeline: [],
      framework: 'vue',
    });
    expect(payload.element.selectors.map((s) => s.kind)).not.toContain('react');
  });

  it('the selector chain is unchanged when no framework is configured', () => {
    const el = mark();
    expect(kinds(el)).toEqual(['react', 'testid', 'id', 'role', 'css']);
  });
});
