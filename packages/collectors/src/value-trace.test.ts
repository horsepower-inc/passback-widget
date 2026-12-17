// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { assemblePayload } from './assemble';
import { ownerCollector } from './runtime';
import { seedBodies } from './network';
import { traceValue } from './value-trace';
import type { Fiber } from './react';

function fiber(name: string, props: unknown, state: unknown, parent: Fiber | null): Fiber {
  const type = { displayName: name };
  const hook =
    state === undefined ? null : { queue: { dispatch() {}, lastRenderedState: state }, next: null };
  return {
    tag: 0,
    type,
    return: parent,
    memoizedProps: props,
    memoizedState: hook,
  } as unknown as Fiber;
}

function classFiber(name: string, state: unknown, parent: Fiber | null): Fiber {
  return {
    tag: 1,
    type: { displayName: name },
    return: parent,
    stateNode: { state },
  } as unknown as Fiber;
}

function mount(text: string, leaf: Fiber): Element {
  document.body.innerHTML = '<div id="el"></div>';
  const el = document.getElementById('el')!;
  el.textContent = text;
  (el as unknown as Record<string, Fiber>)['__reactFiber$t'] = leaf;
  return el;
}

describe('value trace', () => {
  it('the marked text is traced to the owner prop and the parent state it came from, nearest first', () => {
    const sessions = Array.from({ length: 12 }, (_, i) => (i === 11 ? '98' : String(i)));
    const dash = classFiber('Dashboard', { sessions }, null);
    // `value` is the lab's KpiCard prop: masked in the snapshot as an input value, traced by path.
    const card = fiber('KpiCard', { value: '98', label: 'Sessions' }, undefined, dash);
    const el = mount('98', card);
    expect(traceValue(el, 'react', undefined)).toEqual([
      'KpiCard.props.value',
      'Dashboard.state.sessions[11]',
    ]);
    expect(traceValue(el, undefined, { total: '98', a: '98', b: '98' })).toEqual([
      'KpiCard.props.value',
      'Dashboard.state.sessions[11]',
      'store.total',
    ]);
  });

  it('a number matches with thousands separators removed', () => {
    const card = fiber('KpiCard', { total: 12345.5 }, undefined, null);
    expect(traceValue(mount('12,345.5', card), 'react', undefined)).toEqual([
      'KpiCard.props.total',
    ]);
    expect(traceValue(mount('12,34', card), 'react', undefined)).toBeUndefined();
  });

  it('no trace is sent for empty or prose text or when nothing matches', () => {
    const prose = 'The number is not correct because it counts every session twice';
    const card = fiber('KpiCard', { total: '', note: prose, other: 'x' }, undefined, null);
    expect(traceValue(mount('', card), 'react', undefined)).toBeUndefined();
    expect(traceValue(mount(prose, card), 'react', undefined)).toBeUndefined();
    expect(traceValue(mount('99', card), 'react', undefined)).toBeUndefined();
  });

  it('redacted values are not traced', () => {
    const card = fiber('Login', { apiKey: 'abc' }, undefined, null);
    expect(traceValue(mount('abc', card), 'react', undefined)).toBeUndefined();
  });

  it('a value the person typed is not traced, even under a value prop', () => {
    const card = fiber('Echo', { value: 'hunter2' }, undefined, null);
    const el = mount('hunter2', card);
    const input = document.createElement('input');
    input.value = 'hunter2';
    document.body.appendChild(input);
    expect(traceValue(el, 'react', undefined)).toBeUndefined();
  });

  it('a data key such as an email never enters a trace path', () => {
    const dash = classFiber('Dashboard', { countsByEmail: { 'customer@example.com': 98 } }, null);
    const card = fiber('KpiCard', { label: 'Sessions' }, undefined, dash);
    const store = { byEmail: { 'customer@example.com': 98 } };
    expect(traceValue(mount('98', card), 'react', store)).toBeUndefined();
  });

  it('the store is searched to its own snapshot depth, and a path over the cap is dropped', () => {
    const card = fiber('KpiCard', { label: 'Sessions' }, undefined, null);
    const store = { dashboard: { sessions: { total: 98 } } };
    expect(traceValue(mount('98', card), 'react', store)).toEqual([
      'store.dashboard.sessions.total',
    ]);
    const long = 'k'.repeat(40);
    const deep = { [long]: { [long]: { [long]: { [long]: 98 } } } };
    const named = fiber('N'.repeat(160), { [long]: 98 }, undefined, null);
    expect(traceValue(mount('98', named), 'react', deep)).toBeUndefined();
  });

  it('the store getter runs once and the trace points into the store slice the payload carries', () => {
    document.body.innerHTML = '<div id="el">98</div>';
    const el = document.getElementById('el')!;
    let calls = 0;
    const store = () => ((calls += 1) === 1 ? { sessions: 98 } : { other: 98 });
    const payload = assemblePayload({
      el,
      comment: 'x',
      win: window,
      timeline: [],
      getters: { store },
    });
    expect(calls).toBe(1);
    expect(payload.runtime.store).toEqual({ sessions: 98 });
    expect(payload.runtime.trace).toEqual(['store.sessions']);
  });

  it('the size cap count of a snapshot is not traced as a component value', () => {
    const big = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`k${i}`, 'x'.repeat(40)]));
    const card = fiber('KpiCard', big, undefined, null);
    const el = mount('', card);
    const { omitted } = ownerCollector(el)(big) as { omitted: number };
    expect(omitted).toBeGreaterThan(0);
    el.textContent = String(omitted);
    expect(traceValue(el, 'react', undefined)).toBeUndefined();
  });

  it('a repeated value is traced to the response record that holds the other values of its row', () => {
    const cell = fiber('Cell', { name: 'Ada L.', plan: 'Growth' }, undefined, null);
    const el = mount('Growth', cell);
    const at = Date.now();
    seedBodies([
      { method: 'GET', url: '/clients/primary-4.json', at, json: [['x', 'Growth']] },
      { method: 'GET', url: '/clients/primary-0.json', at, json: [['Ada L.', 'Growth']] },
    ]);
    expect(traceValue(el, 'react', undefined)).toEqual([
      'Cell.props.plan',
      'GET /clients/primary-4.json → [0][1]',
      'GET /clients/primary-0.json → [0][1]',
    ]);
    // Two retained responses of the same request: the one path is listed once, with its better record.
    seedBodies([
      { method: 'GET', url: '/clients/primary-1.json', at, json: [['x', 'Growth']] },
      { method: 'GET', url: '/clients/primary-4.json', at, json: [['y', 'Growth']] },
      { method: 'GET', url: '/clients/primary-1.json', at, json: [['Ada L.', 'Growth']] },
    ]);
    expect(traceValue(el, 'react', undefined)).toEqual([
      'Cell.props.plan',
      'GET /clients/primary-4.json → [0][1]',
      'GET /clients/primary-1.json → [0][1]',
    ]);
    seedBodies([]);
  });

  it('a value in a list of rows in a parent state is traced to that state path', () => {
    // 250 rows, as on the lab pages: far past the payload's 1000-byte snapshot cap.
    const rows = Array.from({ length: 250 }, (_, i) => [`AT-${i}`, `Client ${i}`, 'Starter']);
    rows[1] = ['AT-0002', 'Ada L.', 'Growth'];
    const table = classFiber('ClientTable', { rows }, null);
    const cell = fiber('Cell', { label: 'x' }, undefined, table);
    const el = mount('Growth', cell);
    expect(traceValue(el, 'react', undefined)).toEqual(['ClientTable.state.rows[1][2]']);
    // Between the owner's props and the response.
    const named = fiber('Cell', { plan: 'Growth' }, undefined, table);
    seedBodies([
      { method: 'GET', url: '/clients/primary-0.json', at: Date.now(), json: [rows[1]] },
    ]);
    expect(traceValue(mount('Growth', named), 'react', undefined)).toEqual([
      'Cell.props.plan',
      'ClientTable.state.rows[1][2]',
      'GET /clients/primary-0.json → [0][2]',
    ]);
    seedBodies([]);
  });

  it('a list of rows in a parent state adds only the row that holds the other values of the marked row', () => {
    const rows = Array.from({ length: 8 }, (_, i) => [`AT-${i}`, `Client ${i}`, 'Starter']);
    rows[1] = ['AT-0002', 'Ada L.', 'Growth'];
    rows[5] = ['AT-0006', 'Bo K.', 'Growth'];
    const table = classFiber('ClientTable', { rows }, null);
    const row = fiber('ClientRow', { cells: ['AT-0002', 'Ada L.', 'Growth'] }, undefined, table);
    document.body.innerHTML =
      '<table><tr><td>AT-0002</td><td>Ada L.</td><td id="el">Growth</td></tr></table>';
    const el = document.getElementById('el')!;
    (el as unknown as Record<string, Fiber>)['__reactFiber$t'] = row;
    expect(traceValue(el, 'react', undefined)).toEqual([
      'ClientRow.props.cells[2]',
      'ClientTable.state.rows[1][2]',
    ]);
  });

  it('a trace with a response hit ends with the best response', () => {
    const rows = Array.from({ length: 8 }, (_, i) => [`AT-${i}`, `Client ${i}`, 'Starter']);
    rows[1] = ['AT-0002', 'Ada L.', 'Growth'];
    rows[5] = ['AT-0006', 'Bo K.', 'Growth'];
    const table = classFiber('ClientTable', { rows }, null);
    const row = fiber('ClientRow', { cells: ['AT-0002', 'Ada L.', 'Growth'] }, undefined, table);
    document.body.innerHTML =
      '<table><tr><td>AT-0002</td><td>Ada L.</td><td id="el">Growth</td></tr></table>';
    const el = document.getElementById('el')!;
    (el as unknown as Record<string, Fiber>)['__reactFiber$t'] = row;
    const at = Date.now();
    seedBodies([
      { method: 'GET', url: '/clients/primary-4.json', at, json: [rows[5]] },
      { method: 'GET', url: '/clients/primary-0.json', at, json: rows },
    ]);
    expect(traceValue(el, 'react', { a: 'Growth', b: 'Growth' })).toEqual([
      'ClientRow.props.cells[2]',
      'ClientTable.state.rows[1][2]',
      'GET /clients/primary-0.json → [1][2]',
    ]);
    seedBodies([]);
  });

  it('a Svelte mark trace starts at the owner props', () => {
    document.body.innerHTML = '<div id="row"><span id="el">Acme</span></div>';
    const row = document.getElementById('row')!;
    const el = document.getElementById('el')!;
    for (const node of [row, el]) {
      (node as unknown as Record<string, unknown>)['__svelte_meta'] = {
        loc: { file: 'src/ClientRow.svelte', line: 1, column: 0 },
      };
    }
    (row as unknown as Record<string, unknown>)['__passback_owner'] = {
      props: () => ({ client: { name: 'Acme' } }),
    };
    expect(traceValue(el, 'svelte', undefined)).toEqual(['ClientRow.props.client.name']);
    expect(traceValue(el, 'react', undefined)).toBeUndefined();
  });

  it('a repeated value on a Vue row is traced first to the response that holds the other cells of that row', () => {
    document.body.innerHTML =
      '<table><tr><td>AT-0002</td><td>Hal D.</td><td id="el">Growth</td></tr></table>';
    const el = document.getElementById('el')!;
    (el as unknown as Record<string, unknown>)['__vueParentComponent'] = {
      type: { __name: 'ClientRow' },
      props: { cells: ['AT-0002', 'Hal D.', 'Growth'] },
    };
    const at = Date.now();
    seedBodies([
      {
        method: 'GET',
        url: '/clients/primary-0.json',
        at,
        json: [
          ['AT-0001', 'x', 'y'],
          ['AT-0002', 'Hal D.', 'Growth', 'Active'],
        ],
      },
      {
        method: 'GET',
        url: '/clients/primary-4.json',
        at,
        json: [
          ['AT-0001', 'x', 'y'],
          ['AT-0202', 'Dara F.', 'Growth', 'Active'],
        ],
      },
    ]);
    expect(traceValue(el, 'vue', undefined)).toEqual([
      'ClientRow.props.cells[2]',
      'GET /clients/primary-0.json → [1][2]',
      'GET /clients/primary-4.json → [1][2]',
    ]);
    seedBodies([]);
  });

  it('a repeated value on a Svelte row is traced first to the response that holds the other cells of that row', () => {
    document.body.innerHTML =
      '<table><tr id="row"><td>AT-0002</td><td>Hal D.</td><td id="el">Growth</td></tr></table>';
    const row = document.getElementById('row')!;
    const el = document.getElementById('el')!;
    for (const node of [row, el]) {
      (node as unknown as Record<string, unknown>)['__svelte_meta'] = {
        loc: { file: 'src/ClientRow.svelte', line: 1, column: 0 },
      };
    }
    (row as unknown as Record<string, unknown>)['__passback_owner'] = {
      props: () => ({ cells: ['AT-0002', 'Hal D.', 'Growth'] }),
    };
    const at = Date.now();
    seedBodies([
      {
        method: 'GET',
        url: '/clients/primary-0.json',
        at,
        json: [
          ['AT-0001', 'x', 'y'],
          ['AT-0002', 'Hal D.', 'Growth', 'Active'],
        ],
      },
      {
        method: 'GET',
        url: '/clients/primary-4.json',
        at,
        json: [
          ['AT-0001', 'x', 'y'],
          ['AT-0202', 'Dara F.', 'Growth', 'Active'],
        ],
      },
    ]);
    expect(traceValue(el, 'svelte', undefined)).toEqual([
      'ClientRow.props.cells[2]',
      'GET /clients/primary-0.json → [1][2]',
      'GET /clients/primary-4.json → [1][2]',
    ]);
    seedBodies([]);
  });

  // seedBodies takes the newest response first: here the other client's response is the newest.
  const otherClientNewest = () => {
    const at = Date.now();
    seedBodies([
      {
        method: 'GET',
        url: '/clients/primary-4.json',
        at,
        json: [
          ['AT-0001', 'x', 'y'],
          ['AT-0202', 'Dara F.', 'Growth', 'Active'],
        ],
      },
      {
        method: 'GET',
        url: '/clients/primary-0.json',
        at,
        json: [
          ['AT-0001', 'x', 'y'],
          ['AT-0002', 'Hal D.', 'Growth', 'Active'],
        ],
      },
    ]);
  };

  it('a Vue row is traced to the response with its row values even when another client response is newer', () => {
    document.body.innerHTML =
      '<table><tr><td>AT-0002</td><td>Hal D.</td><td id="el">Growth</td></tr></table>';
    const el = document.getElementById('el')!;
    (el as unknown as Record<string, unknown>)['__vueParentComponent'] = {
      type: { __name: 'ClientRow' },
      props: { cells: ['AT-0002', 'Hal D.', 'Growth'] },
    };
    otherClientNewest();
    expect(traceValue(el, 'vue', undefined)).toEqual([
      'ClientRow.props.cells[2]',
      'GET /clients/primary-0.json → [1][2]',
      'GET /clients/primary-4.json → [1][2]',
    ]);
    seedBodies([]);
  });

  it('a Svelte row is traced to the response with its row values even when another client response is newer', () => {
    document.body.innerHTML =
      '<table><tr id="row"><td>AT-0002</td><td>Hal D.</td><td id="el">Growth</td></tr></table>';
    const row = document.getElementById('row')!;
    const el = document.getElementById('el')!;
    for (const node of [row, el]) {
      (node as unknown as Record<string, unknown>)['__svelte_meta'] = {
        loc: { file: 'src/ClientRow.svelte', line: 1, column: 0 },
      };
    }
    (row as unknown as Record<string, unknown>)['__passback_owner'] = {
      props: () => ({ cells: ['AT-0002', 'Hal D.', 'Growth'] }),
    };
    otherClientNewest();
    expect(traceValue(el, 'svelte', undefined)).toEqual([
      'ClientRow.props.cells[2]',
      'GET /clients/primary-0.json → [1][2]',
      'GET /clients/primary-4.json → [1][2]',
    ]);
    seedBodies([]);
  });
});
