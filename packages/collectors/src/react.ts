import type { Code, Payload } from '@passback/schema';
import { redact } from '@passback/schema/redact';

export interface Fiber {
  readonly tag: number;
  readonly type: unknown;
  readonly return: Fiber | null;
  readonly memoizedProps?: unknown;
}

export const MAX_CHAIN = 8;
export const MAX_HOPS = 1000;

const FIBER_KEY_PREFIX = '__reactFiber$';
const DATA_SOURCE_RE = /^(.+):(\d+):(\d+)$/;
const HASH_SOURCE_RE = /^[0-9a-f]{8}$/;

type ChainEntry = Code['chain'][number];

function fiberKey(el: Element): string | undefined {
  return Object.keys(el).find((key) => key.startsWith(FIBER_KEY_PREFIX));
}

export function findFiber(el: Element): Fiber | undefined {
  let node: Element | null = el;
  while (node) {
    const key = fiberKey(node);
    if (key) return (node as unknown as Record<string, Fiber>)[key];
    node = node.parentElement;
  }
  return undefined;
}

function propOf<T>(value: unknown, key: string): T | undefined {
  if (value !== null && (typeof value === 'object' || typeof value === 'function')) {
    return (value as Record<string, T>)[key];
  }
  return undefined;
}

function nonEmpty(name: string | undefined): string | undefined {
  return name ? name : undefined;
}

function nameOf(value: unknown): string | undefined {
  return nonEmpty(propOf<string>(value, 'displayName') ?? propOf<string>(value, 'name'));
}

function forwardRefName(type: unknown): string | undefined {
  return nonEmpty(propOf<string>(type, 'displayName')) ?? nameOf(propOf<unknown>(type, 'render'));
}

function memoComponentName(type: unknown): string | undefined {
  return nonEmpty(propOf<string>(type, 'displayName')) ?? nameOf(propOf<unknown>(type, 'type'));
}

const NAME_BY_TAG: Record<number, (type: unknown) => string | undefined> = {
  0: nameOf,
  1: nameOf,
  15: nameOf,
  11: forwardRefName,
  14: memoComponentName,
};

export function componentName(fiber: Fiber): string | undefined {
  const resolve = NAME_BY_TAG[fiber.tag];
  return resolve ? resolve(fiber.type) : undefined;
}

function isComponentTag(tag: number): boolean {
  return tag in NAME_BY_TAG;
}

export function nearestComponentFiber(el: Element): Fiber | undefined {
  let fiber = findFiber(el);
  for (let hops = 0; fiber && hops < MAX_HOPS; hops += 1) {
    if (isComponentTag(fiber.tag)) return fiber;
    fiber = fiber.return ?? undefined;
  }
  return undefined;
}

interface Hook {
  readonly memoizedState?: unknown;
  readonly queue?: unknown;
  readonly next?: Hook | null;
}

function hookValue(hook: Hook): unknown {
  const queue = hook.queue as object;
  return 'lastRenderedState' in queue ? propOf(queue, 'lastRenderedState') : hook.memoizedState;
}

// The build plugin's list of useState/useReducer variable names, on the component function.
function recordedNames(type: unknown): unknown[] | undefined {
  for (const fn of [type, propOf<unknown>(type, 'type'), propOf<unknown>(type, 'render')]) {
    const names = propOf<unknown>(fn, '__passbackHookNames');
    if (Array.isArray(names)) return names;
  }
  return undefined;
}

// State by variable name; a hook without a name, or whose name an earlier hook already used (the same
// local name in two blocks), keeps its call-order position as the key, so no value is dropped.
function byName(values: unknown[], names: unknown[] | undefined): unknown {
  if (!names || names.length !== values.length) return values;
  const used = new Set<string>();
  return Object.fromEntries(
    values.map((value, i) => {
      const name = names[i];
      const key = typeof name === 'string' && !used.has(name) ? name : String(i);
      used.add(key);
      return [key, value];
    }),
  );
}

/**
 * The state of the owner component of the element: a function component's useState and useReducer
 * values in call order (a hook with a dispatching queue; refs, effects, memos and context have none),
 * a class component's state object. Undefined when there is none.
 *
 * The DOM node's fiber may be the stale alternate after an update commits, so values come from what
 * both alternates share: a hook's queue (`lastRenderedState`) and a class instance (`state`).
 */
export function reactOwnerState(el: Element): unknown {
  try {
    const fiber = nearestComponentFiber(el);
    return fiber ? reactFiberState(fiber) : undefined;
  } catch {
    return undefined;
  }
}

/** The state of one component fiber, read as reactOwnerState does. */
export function reactFiberState(component: Fiber): unknown {
  try {
    const fiber = component as Fiber & { memoizedState?: unknown; stateNode?: unknown };
    if (fiber.tag === 1)
      return propOf(fiber.stateNode, 'state') ?? fiber.memoizedState ?? undefined;
    const values: unknown[] = [];
    let hook = fiber.memoizedState as Hook | null | undefined;
    for (let hops = 0; hook && hops < MAX_HOPS; hops += 1) {
      if (typeof propOf<unknown>(hook.queue, 'dispatch') === 'function')
        values.push(hookValue(hook));
      hook = hook.next;
    }
    if (values.length === 0) return undefined;
    return byName(values, recordedNames(fiber.type));
  } catch {
    return undefined;
  }
}

export interface OwnerLayer {
  readonly name: string;
  readonly props: unknown;
  readonly state: unknown;
}

/** The owner component of the element and its parents, nearest first, at most MAX_CHAIN. */
export function reactLayers(el: Element): OwnerLayer[] {
  const out: OwnerLayer[] = [];
  try {
    let fiber = nearestComponentFiber(el);
    for (let hops = 0; fiber && hops < MAX_HOPS && out.length < MAX_CHAIN; hops += 1) {
      if (isComponentTag(fiber.tag)) {
        out.push({
          name: componentName(fiber) ?? 'Component',
          props: fiber.memoizedProps,
          state: reactFiberState(fiber),
        });
      }
      fiber = fiber.return ?? undefined;
    }
  } catch {
    // keep what was read
  }
  return out;
}

interface TreeFiber {
  readonly tag: number;
  readonly return: TreeFiber | null;
  readonly child?: TreeFiber | null;
  readonly sibling?: TreeFiber | null;
  readonly stateNode?: unknown;
}

const HOST_ROOT = 3;
const HOST_TAGS = new Set([5, 26, 27]);
const MAX_TREE_NODES = 10000;

function currentRoot(el: Element): TreeFiber | undefined {
  let fiber = findFiber(el) as TreeFiber | undefined;
  for (let hops = 0; fiber && hops < MAX_HOPS; hops += 1) {
    if (fiber.tag === HOST_ROOT) return propOf<TreeFiber>(fiber.stateNode, 'current') ?? fiber;
    fiber = fiber.return ?? undefined;
  }
  return undefined;
}

/**
 * Every DOM element the React tree of the element renders, the ones inside closed shadow roots and
 * portals included: the fiber holds the node even where the DOM hides it. Empty when there is none.
 */
export function reactHostElements(el: Element): Element[] {
  const out: Element[] = [];
  try {
    const stack: TreeFiber[] = [];
    const root = currentRoot(el);
    if (root) stack.push(root);
    for (let seen = 0; stack.length > 0 && seen < MAX_TREE_NODES; seen += 1) {
      const fiber = stack.pop()!;
      if (HOST_TAGS.has(fiber.tag) && fiber.stateNode instanceof Element) out.push(fiber.stateNode);
      if (fiber.sibling) stack.push(fiber.sibling);
      if (fiber.child) stack.push(fiber.child);
    }
  } catch {
    // A tree we cannot walk adds nothing; the DOM scan still runs.
  }
  return out;
}

const UNKNOWN_RESULT: Pick<Code, 'framework' | 'chain'> = { framework: 'unknown', chain: [] };

interface ChainResult {
  chain: ChainEntry[];
  innermost?: Fiber;
}

function buildChain(el: Element): ChainResult {
  const entries: { name: string; fiber: Fiber }[] = [];
  let current = findFiber(el);
  for (let hops = 0; current && hops < MAX_HOPS && entries.length < MAX_CHAIN; hops += 1) {
    const name = componentName(current);
    if (name !== undefined) entries.push({ name, fiber: current });
    current = current.return ?? undefined;
  }
  entries.reverse();
  return {
    chain: entries.map(({ name }) => ({ name })),
    innermost: entries[entries.length - 1]?.fiber,
  };
}

/** Copies a `data-source` value (`file:line:col` or a build hash) onto the chain entry of the owner component. */
export function copySourceToEntry(source: string, last: ChainEntry): void {
  const match = DATA_SOURCE_RE.exec(source);
  if (match) {
    last.file = match[1];
    last.line = Number(match[2]);
    last.col = Number(match[3]);
    return;
  }
  if (HASH_SOURCE_RE.test(source)) {
    last.hash = source;
  }
}

function applySource(source: string, last: ChainEntry, node: Element, innermost: Fiber): void {
  if (nearestComponentFiber(node) !== innermost) return;
  copySourceToEntry(source, last);
}

function applyDataSource(el: Element, chain: ChainEntry[], innermost: Fiber | undefined): void {
  const last = chain[chain.length - 1];
  if (!last || !innermost) return;
  let node: Element | null = el;
  while (node) {
    const source = node.getAttribute('data-source');
    if (source) return applySource(source, last, node, innermost);
    node = node.parentElement;
  }
}

export function collectReactChain(el: Element): Pick<Code, 'framework' | 'chain'> {
  try {
    if (!findFiber(el)) return UNKNOWN_RESULT;
    const { chain, innermost } = buildChain(el);
    applyDataSource(el, chain, innermost);
    return { framework: 'react', chain };
  } catch {
    return UNKNOWN_RESULT;
  }
}

// A control character or a lone surrogate in a name makes the whole path unsafe.
function isUnsafeName(name: string): boolean {
  for (let i = 0; i < name.length; i += 1) {
    const code = name.charCodeAt(i);
    if (code < 0x20 || (code >= 0x7f && code <= 0x9f)) return true;
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = name.charCodeAt(i + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return true;
      i += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) return true;
  }
  return false;
}

function redactsUnchanged(path: string): boolean {
  const probe = {
    element: {
      tag: 'div',
      attrs: {},
      text: '',
      outerHTML: '',
      selectors: [{ kind: 'react', value: path }],
    },
  } as unknown as Payload;
  const out = redact(probe) as unknown as { element: { selectors: { value: string }[] } };
  return out.element.selectors[0]?.value === path;
}

function ownFiber(el: Element): Fiber | undefined {
  const key = fiberKey(el);
  return key ? (el as unknown as Record<string, Fiber>)[key] : undefined;
}

/** The full component path, outermost first, joined by " > "; undefined when there is none or it is not safe whole. */
export function reactComponentPath(el: Element): string | undefined {
  try {
    let current = ownFiber(el);
    if (!current) return undefined;
    const names: string[] = [];
    let hops = 0;
    while (current) {
      if (hops >= MAX_HOPS) return undefined;
      hops += 1;
      const name = componentName(current);
      if (name !== undefined) names.push(name);
      current = current.return ?? undefined;
    }
    if (names.length === 0) return undefined;
    names.reverse();
    if (names.some((name) => typeof name !== 'string' || isUnsafeName(name))) return undefined;
    const path = names.join(' > ');
    return redactsUnchanged(path) ? path : undefined;
  } catch {
    return undefined;
  }
}
