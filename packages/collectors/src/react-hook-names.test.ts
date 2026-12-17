// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { collectRuntime } from './runtime';

const dispatching = { dispatch: () => undefined };

function mount(names: unknown): Element {
  document.body.innerHTML = '<div id="el"></div>';
  const el = document.getElementById('el')!;
  function Sessions() {}
  if (names) (Sessions as unknown as Record<string, unknown>).__passbackHookNames = names;
  const second = { memoizedState: false, queue: dispatching, next: null };
  const first = { memoizedState: [1], queue: dispatching, next: second };
  (el as unknown as Record<string, unknown>)['__reactFiber$test'] = {
    tag: 0,
    type: Sessions,
    return: null,
    memoizedProps: {},
    memoizedState: first,
  };
  return el;
}

describe('react hook names', () => {
  it('a React owner with recorded names sends its state by name', () => {
    expect(collectRuntime(mount(['sessions', 'loading']), window).state).toEqual({
      sessions: [1],
      loading: false,
    });
    expect(collectRuntime(mount(['sessions', null]), window).state).toEqual({
      sessions: [1],
      '1': false,
    });
    expect(collectRuntime(mount(['sessions', 'sessions']), window).state).toEqual({
      sessions: [1],
      '1': false,
    });
    expect(collectRuntime(mount(['sessions']), window).state).toEqual([[1], false]);
    expect(collectRuntime(mount(undefined), window).state).toEqual([[1], false]);
  });
});
