// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { assemblePayload } from './assemble';
import type { Fiber } from './react';

function mark(): HTMLElement {
  document.body.innerHTML = '<div id="outer"><strong id="el">98</strong></div>';
  return document.getElementById('el')!;
}

function withReact(el: Element): void {
  (el as unknown as Record<string, Fiber>)['__reactFiber$test'] = {
    tag: 0,
    type: function Layout() {},
    return: null,
    memoizedProps: { as: 'div', gap: 4 },
  };
}

function withVue(el: Element): void {
  const app = { type: { __name: 'App' }, parent: null, props: {} };
  (el as unknown as Record<string, unknown>)['__vueParentComponent'] = {
    type: { __name: 'Kpi' },
    parent: app,
    props: { label: 'Total' },
  };
}

function collect(el: Element, framework?: 'react' | 'vue' | 'svelte') {
  return assemblePayload({
    el,
    comment: 'c',
    win: window,
    timeline: [],
    ...(framework === undefined ? {} : { framework }),
  });
}

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('assemblePayload with a given framework', () => {
  it('a given framework vue reads the Vue chain and owner props inside a React page', () => {
    const el = mark();
    withReact(el);
    withVue(el);
    const payload = collect(el, 'vue');
    expect(payload.code.framework).toBe('vue');
    expect(payload.code.chain).toEqual([{ name: 'App' }, { name: 'Kpi' }]);
    expect(payload.runtime.props).toEqual({ label: 'Total' });
  });

  it('a given framework that finds no component sends an empty chain and no props', () => {
    const el = mark();
    withReact(el);
    const payload = collect(el, 'vue');
    expect(payload.code.chain).toEqual([]);
    expect(payload.runtime).not.toHaveProperty('props');
    const svelte = collect(el, 'svelte');
    expect(svelte.code.chain).toEqual([]);
    expect(svelte.runtime).not.toHaveProperty('props');
  });

  it('no given framework collects as before', () => {
    const el = mark();
    withReact(el);
    withVue(el);
    const payload = collect(el);
    expect(payload.code.framework).toBe('react');
    expect(payload.code.chain).toEqual([{ name: 'Layout' }]);
    expect(payload.runtime.props).toEqual({ as: 'div', gap: 4 });
  });
});

describe('assemblePayload owner state without a given framework', () => {
  it('a Vue page found by detection sends the Vue owner props and state', () => {
    const el = mark();
    withVue(el);
    const instance = (el as unknown as Record<string, Record<string, unknown>>)[
      '__vueParentComponent'
    ]!;
    instance.setupState = { count: { __v_isRef: true, value: 3 } };
    const payload = collect(el);
    expect(payload.code.framework).toBe('vue');
    expect(payload.runtime.props).toEqual({ label: 'Total' });
    expect(payload.runtime.state).toEqual({ count: 3 });
  });
});
