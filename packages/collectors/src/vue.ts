import type { Code } from '@passback/schema';
import { MAX_CHAIN, copySourceToEntry, type OwnerLayer } from './react';

interface VueInstance {
  readonly type?: Record<string, unknown>;
  readonly parent?: VueInstance | null;
}

type ChainEntry = Code['chain'][number];

const UNKNOWN_RESULT: Pick<Code, 'framework' | 'chain'> = { framework: 'unknown', chain: [] };

function findInstance(el: Element): VueInstance | undefined {
  let node: Element | null = el;
  while (node) {
    const found = (node as unknown as { __vueParentComponent?: VueInstance }).__vueParentComponent;
    if (found) return found;
    node = node.parentElement;
  }
  return undefined;
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

function fileBaseName(file: string | undefined): string | undefined {
  if (!file) return undefined;
  const base = file.split(/[\\/]/).pop() ?? '';
  return str(base.replace(/\.vue$/, ''));
}

function entryOf(instance: VueInstance): ChainEntry | undefined {
  const type = instance.type;
  const file = str(type?.__file);
  const name = str(type?.__name) ?? str(type?.name) ?? fileBaseName(file);
  if (name === undefined) return undefined;
  return file === undefined ? { name } : { name, file };
}

/** The props of the nearest Vue component instance that owns the element, undefined when there is none. */
export function vueOwnerProps(el: Element): unknown {
  try {
    return (findInstance(el) as { props?: unknown } | undefined)?.props;
  } catch {
    return undefined;
  }
}

function unwrap(value: unknown): unknown {
  if (value !== null && typeof value === 'object' && (value as { __v_isRef?: unknown }).__v_isRef) {
    return (value as { value: unknown }).value;
  }
  return value;
}

function readStateEntry(
  source: Record<string, unknown>,
  key: string,
  out: Record<string, unknown>,
): void {
  if (key.startsWith('__')) return;
  try {
    const value = unwrap(source[key]);
    if (typeof value !== 'function') out[key] = value;
  } catch {
    out[key] = '[unavailable]';
  }
}

function instanceState(instance: unknown): unknown {
  const found = instance as
    { setupState?: Record<string, unknown>; data?: Record<string, unknown> } | undefined;
  const out: Record<string, unknown> = {};
  for (const source of [found?.setupState, found?.data]) {
    if (source === null || typeof source !== 'object') continue;
    for (const key of Object.keys(source)) readStateEntry(source, key, out);
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** The own reactive state (setupState, then data) of the owner component by name, refs unwrapped, no functions; undefined when empty. */
export function vueOwnerState(el: Element): unknown {
  try {
    return instanceState(findInstance(el));
  } catch {
    return undefined;
  }
}

/** The owner component of the element and its parents, nearest first, at most MAX_CHAIN. */
export function vueLayers(el: Element): OwnerLayer[] {
  const out: OwnerLayer[] = [];
  try {
    let current = findInstance(el);
    while (current && out.length < MAX_CHAIN) {
      out.push({
        name: entryOf(current)?.name ?? 'Component',
        props: (current as { props?: unknown }).props,
        state: instanceState(current),
      });
      current = current.parent ?? undefined;
    }
  } catch {
    // keep what was read
  }
  return out;
}

// The data-source of the marked element or its nearest ancestor with one, when that element belongs to the same owner.
function applyDataSource(el: Element, owner: VueInstance, entry: ChainEntry): void {
  let node: Element | null = el;
  while (node) {
    const source = node.getAttribute('data-source');
    if (source) {
      if (findInstance(node) === owner) copySourceToEntry(source, entry);
      return;
    }
    node = node.parentElement;
  }
}

export function collectVueChain(el: Element): Pick<Code, 'framework' | 'chain'> {
  try {
    let current = findInstance(el);
    if (!current) return UNKNOWN_RESULT;
    const owner = current;
    const chain: ChainEntry[] = [];
    while (current && chain.length < MAX_CHAIN) {
      const entry = entryOf(current);
      if (entry) chain.push(entry);
      if (entry && current === owner) applyDataSource(el, owner, entry);
      current = current.parent ?? undefined;
    }
    return { framework: 'vue', chain: chain.reverse() };
  } catch {
    return UNKNOWN_RESULT;
  }
}
