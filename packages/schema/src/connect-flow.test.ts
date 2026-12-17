import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ConnectFlowState, ConnectReturnPage, ConnectStarted } from './index';
import { jsonSchemaOf } from './json-schema';

const STATES = ['waiting', 'ready', 'failed'] as const;
const TRACKERS = ['linear', 'jira', 'trello', 'gitlab', 'notion', 'clickup', 'github'] as const;
const FAILURES = [
  'denied',
  'exchange_failed',
  'install_requested',
  'installation_not_yours',
] as const;

function undescribed(node: unknown, path: string): string[] {
  if (node === null || typeof node !== 'object') return [];
  const n = node as Record<string, unknown>;
  const out: string[] = [];
  if (typeof n.description !== 'string' || !n.description.trim()) out.push(path);
  const props = (n.properties ?? {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(props)) out.push(...undescribed(v, `${path}.${k}`));
  return out;
}

describe('connect flow answers', () => {
  it('accepts the connect start, flow state and return page answers', () => {
    const start = { url: 'https://provider.example/authorize?x=1', handle: 'h_1' };
    expect(ConnectStarted.parse(start)).toEqual(start);
    expect(ConnectFlowState.parse({ state: 'waiting', tracker: 'jira' })).toEqual({
      state: 'waiting',
      tracker: 'jira',
    });
    for (const failure of FAILURES) {
      const f = { state: 'failed', tracker: 'github', failure };
      expect(ConnectFlowState.parse(f)).toEqual(f);
    }
    expect(ConnectReturnPage.parse('<!doctype html><p>Done</p>')).toBe(
      '<!doctype html><p>Done</p>',
    );
  });

  it('describes every schema and property of the connect answers', () => {
    for (const name of ['ConnectStarted', 'ConnectFlowState', 'ConnectReturnPage']) {
      expect(undescribed(jsonSchemaOf(name, 'output'), name)).toEqual([]);
    }
  });

  it('refuses a start answer without a handle, an unknown state and an unknown failure', () => {
    expect(ConnectStarted.safeParse({ url: 'https://provider.example/' }).success).toBe(false);
    expect(ConnectFlowState.safeParse({ state: 'done', tracker: 'jira' }).success).toBe(false);
    expect(
      ConnectFlowState.safeParse({ state: 'failed', tracker: 'jira', failure: 'timeout' }).success,
    ).toBe(false);
  });

  it('refuses a flow state for a tracker the connect controller cannot return', () => {
    expect(ConnectFlowState.safeParse({ state: 'waiting', tracker: 'asana' }).success).toBe(false);
    for (const tracker of TRACKERS) {
      expect(ConnectFlowState.safeParse({ state: 'waiting', tracker }).success).toBe(true);
    }
  });

  it('keeps every generated flow state valid against its schema', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...STATES),
        fc.constantFrom(...TRACKERS),
        fc.option(fc.constantFrom(...FAILURES), { nil: undefined }),
        (state, tracker, failure) => {
          const value = failure === undefined ? { state, tracker } : { state, tracker, failure };
          expect(ConnectFlowState.parse(value)).toEqual(value);
        },
      ),
      { seed: 6164 },
    );
  });
});
