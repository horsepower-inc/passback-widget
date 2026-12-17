// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { collectRuntime } from './runtime';

const bytes = (value: unknown): number => new TextEncoder().encode(JSON.stringify(value)).length;

function hook(memoizedState: unknown, queue: unknown): Record<string, unknown> {
  return { memoizedState, queue, next: null };
}

function chain(hooks: Record<string, unknown>[]): Record<string, unknown> | null {
  hooks.forEach((h, i) => {
    h.next = hooks[i + 1] ?? null;
  });
  return hooks[0] ?? null;
}

function mountReact(fiber: Record<string, unknown>): Element {
  document.body.innerHTML = '<div id="el"></div>';
  const el = document.getElementById('el')!;
  (el as unknown as Record<string, unknown>)['__reactFiber$test'] = {
    tag: 0,
    type: function Card() {},
    return: null,
    memoizedProps: {},
    ...fiber,
  };
  return el;
}

function mountVue(instance: Record<string, unknown>): Element {
  document.body.innerHTML = '<div id="el"></div>';
  const el = document.getElementById('el')!;
  (el as unknown as Record<string, unknown>).__vueParentComponent = { props: {}, ...instance };
  return el;
}

const dispatching = { dispatch: () => undefined };

describe('runtime owner state', () => {
  it('a React owner sends its useState values in call order and no refs or effects', () => {
    const state = chain([
      hook(1, dispatching),
      hook({ current: 'ref' }, null),
      hook({ create: () => 1, deps: [] }, null),
      hook('two', dispatching),
      hook([1, 2], null),
    ]);
    expect(collectRuntime(mountReact({ memoizedState: state }), window).state).toEqual([1, 'two']);

    const cls = mountReact({ tag: 1, memoizedState: { open: true, n: 2 } });
    expect(collectRuntime(cls, window).state).toEqual({ open: true, n: 2 });

    const none = collectRuntime(mountReact({ memoizedState: null }), window);
    expect('state' in none).toBe(false);
  });

  it('a Vue owner sends its setupState and data by name with refs unwrapped', () => {
    const el = mountVue({
      setupState: {
        count: { __v_isRef: true, value: 3 },
        label: 'hi',
        inc: () => 1,
        __isScriptSetup: true,
      },
      data: { open: false },
    });
    expect(collectRuntime(el, window, {}, 'vue').state).toEqual({
      count: 3,
      label: 'hi',
      open: false,
    });
    const empty = collectRuntime(mountVue({ setupState: {}, data: {} }), window, {}, 'vue');
    expect('state' in empty).toBe(false);
  });

  it('state is redacted like props and keys over the cap are left out whole and counted', () => {
    const redacted = mountReact({ tag: 1, memoizedState: { apiKey: 'sekret', ok: 1 } });
    expect(collectRuntime(redacted, window).state).toEqual({ apiKey: '[redacted]', ok: 1 });

    const big = mountReact({
      tag: 1,
      memoizedState: { a: 'x'.repeat(400), b: 'y'.repeat(400), c: 'z'.repeat(400), d: 1 },
    });
    const state = collectRuntime(big, window).state as Record<string, unknown>;
    expect(bytes(state)).toBeLessThanOrEqual(1000);
    expect(state).toEqual({ a: 'x'.repeat(400), b: 'y'.repeat(400), d: 1, omitted: 1 });
  });
});

describe('runtime owner state, review round', () => {
  it('a React owner sends the committed hook value when the DOM points at the stale fiber', () => {
    const queue = { dispatch: () => undefined, lastRenderedState: 1 };
    const el = mountReact({ memoizedState: chain([hook(0, queue)]) });
    expect(collectRuntime(el, window).state).toEqual([1]);

    const cls = mountReact({ tag: 1, memoizedState: { n: 0 }, stateNode: { state: { n: 1 } } });
    expect(collectRuntime(cls, window).state).toEqual({ n: 1 });
  });

  it('a string in state or props that a form field on the page holds is masked', () => {
    const el = mountReact({
      memoizedState: chain([hook('hunter2', dispatching), hook({ q: 'note text' }, dispatching)]),
      memoizedProps: { label: 'Sign in', initial: 'hunter2' },
    });
    document.body.insertAdjacentHTML(
      'beforeend',
      '<input type="password" id="pw"><div contenteditable="true" id="ed"></div>' +
        '<input type="checkbox" id="cb" value="Sign in">',
    );
    (document.getElementById('pw') as HTMLInputElement).value = 'hunter2';
    document.getElementById('ed')!.textContent = 'note text';
    const runtime = collectRuntime(el, window);
    expect(runtime.state).toEqual(['[redacted]', { q: '[redacted]' }]);
    expect(runtime.props).toEqual({ label: 'Sign in', initial: '[redacted]' });
  });

  it('a string in state that a form field inside an open shadow root holds is masked', () => {
    const el = mountReact({ memoizedState: chain([hook('hunter2', dispatching)]) });
    const host = document.createElement('sign-in-form');
    document.body.append(host);
    const inner = host.attachShadow({ mode: 'open' });
    inner.innerHTML = '<div><span></span></div>';
    const nested = inner.querySelector('span')!.attachShadow({ mode: 'open' });
    nested.innerHTML = '<input type="password">';
    nested.querySelector('input')!.value = 'hunter2';
    expect(collectRuntime(el, window).state).toEqual(['[redacted]']);
  });

  it('a string in state that a React-rendered field inside a closed shadow root holds is masked', () => {
    const el = mountReact({
      memoizedState: chain([hook('hunter2', dispatching), hook('ok', dispatching)]),
    });
    const host = document.createElement('div');
    document.body.append(host);
    const closed = host.attachShadow({ mode: 'closed' });
    closed.innerHTML = '<input type="password">';
    const input = closed.querySelector('input')!;
    input.value = 'hunter2';
    const owner = (el as unknown as Record<string, Record<string, unknown>>)['__reactFiber$test']!;
    const field = {
      tag: 5,
      type: 'input',
      return: owner,
      child: null,
      sibling: null,
      stateNode: input,
    };
    const stale = { tag: 3, return: null, child: null, stateNode: {} };
    const current = { tag: 3, return: null, child: owner, stateNode: {} };
    (stale.stateNode as Record<string, unknown>).current = current;
    Object.assign(owner, { return: stale, child: field, sibling: null });
    expect(collectRuntime(el, window).state).toEqual(['[redacted]', 'ok']);
  });

  it('a string in state that a custom element with a closed shadow root holds as value is masked', () => {
    const el = mountReact({ memoizedState: chain([hook('hunter2', dispatching)]) });
    const field = document.createElement('pw-field');
    field.attachShadow({ mode: 'closed' }).innerHTML = '<input type="password">';
    Object.defineProperty(field, 'value', { get: () => 'hunter2' });
    document.body.append(field);
    expect(collectRuntime(el, window).state).toEqual(['[redacted]']);
  });
});
