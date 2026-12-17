import type { Code } from '@passback/schema';
import { MAX_CHAIN, copySourceToEntry, type OwnerLayer } from './react';

type ChainEntry = Code['chain'][number];

const UNKNOWN_RESULT: Pick<Code, 'framework' | 'chain'> = { framework: 'unknown', chain: [] };

function entryOf(node: Element): ChainEntry | undefined {
  const meta = (node as unknown as { __svelte_meta?: { loc?: { file?: unknown } } }).__svelte_meta;
  const file = meta?.loc?.file;
  if (typeof file !== 'string' || file === '') return undefined;
  const base = file.split(/[\\/]/).pop() ?? '';
  const name = base.replace(/\.svelte$/, '');
  return name === '' ? undefined : { name, file };
}

// The data-source of the marked element or its nearest ancestor with one, when that element is in the owner's file.
function applyDataSource(el: Element, entry: ChainEntry): void {
  let node: Element | null = el;
  while (node) {
    const source = node.getAttribute('data-source');
    if (source) {
      if (entryOf(node)?.file === entry.file) copySourceToEntry(source, entry);
      return;
    }
    node = node.parentElement;
  }
}

interface SvelteOwner {
  readonly props?: unknown;
  readonly state?: unknown;
}

// The component instance's values, exposed as `__passback_owner` ({ props, state }, or functions returning them) on
// an element of the owner's file: the marked element or an ancestor, up to the first element of another file.
// The Passback build plugin sets it on each element of a component that declares `$props()` or `$state`; a Svelte 5
// dev build alone stamps only file and line on `__svelte_meta`, so a page without the plugin gives none.
function ownerRecord(el: Element): { name: string; owner: SvelteOwner } | undefined {
  let owner: ChainEntry | undefined;
  let node: Element | null = el;
  while (node) {
    const entry = entryOf(node);
    if (entry && owner && entry.file !== owner.file) return undefined;
    owner ??= entry;
    const rec = entry && (node as unknown as { __passback_owner?: SvelteOwner }).__passback_owner;
    if (owner && rec && typeof rec === 'object') return { name: owner.name, owner: rec };
    node = node.parentElement;
  }
  return undefined;
}

function read(value: unknown): unknown {
  return typeof value === 'function' ? (value as () => unknown)() : value;
}

function ownerValue(el: Element, key: 'props' | 'state'): unknown {
  try {
    const found = ownerRecord(el);
    return found && read(found.owner[key]);
  } catch {
    return undefined;
  }
}

export const svelteOwnerProps = (el: Element): unknown => ownerValue(el, 'props');
export const svelteOwnerState = (el: Element): unknown => ownerValue(el, 'state');

export function svelteLayers(el: Element): OwnerLayer[] {
  const found = ownerRecord(el);
  if (!found) return [];
  const props = svelteOwnerProps(el);
  const state = svelteOwnerState(el);
  return props === undefined && state === undefined ? [] : [{ name: found.name, props, state }];
}

export function collectSvelteChain(el: Element): Pick<Code, 'framework' | 'chain'> {
  try {
    const chain: ChainEntry[] = [];
    let node: Element | null = el;
    while (node && chain.length < MAX_CHAIN) {
      const entry = entryOf(node);
      const last = chain[chain.length - 1];
      if (entry && !(last && last.name === entry.name && last.file === entry.file)) {
        chain.push(entry);
      }
      node = node.parentElement;
    }
    if (chain.length === 0) return UNKNOWN_RESULT;
    const owner = chain[0];
    if (owner) applyDataSource(el, owner);
    return { framework: 'svelte', chain: chain.reverse() };
  } catch {
    return UNKNOWN_RESULT;
  }
}
