import type { Runtime } from '@passback/schema';
import { redactSegment } from './element';
import { nearestComponentFiber, reactHostElements, reactOwnerState } from './react';
import { routePattern, safeUrl } from './route';
import { toSafeJson } from './serialize';
import { svelteOwnerProps, svelteOwnerState } from './svelte';
import { vueOwnerProps, vueOwnerState } from './vue';

/** The framework a widget install names; the marks read that framework only. */
export type GivenFramework = 'react' | 'vue' | 'svelte';

export interface RuntimeGetters {
  readonly flags?: () => Record<string, unknown>;
  readonly role?: () => unknown;
  readonly store?: () => unknown;
}

function safeCall<T>(fn: (() => T) | undefined): T | undefined {
  if (!fn) return undefined;
  try {
    return fn();
  } catch {
    return undefined;
  }
}

const OWNER_CAP_BYTES = 1000;

function ownerProps(el: Element, framework: GivenFramework | undefined): unknown {
  if (framework === 'vue') return vueOwnerProps(el);
  if (framework === 'svelte') return svelteOwnerProps(el);
  return nearestComponentFiber(el)?.memoizedProps;
}

function ownerState(el: Element, framework: GivenFramework | undefined): unknown {
  if (framework === 'vue') return vueOwnerState(el);
  if (framework === 'svelte') return svelteOwnerState(el);
  return reactOwnerState(el);
}

const byteLength = (value: unknown): number =>
  new TextEncoder().encode(String(JSON.stringify(value))).length;

/**
 * Depth 2, redacted, capped at 1000 UTF-8 bytes of JSON. Keys (or list items) that would pass the cap
 * are left out whole, never sliced, and counted in `omitted`.
 */
function capOwner(owned: unknown, depth: number, cap: number): unknown {
  if (owned === undefined) return undefined;
  const safe = toSafeJson(owned, depth, Infinity);
  if (cap === Infinity || byteLength(safe) <= cap) return safe;
  if (safe === null || typeof safe !== 'object') return undefined;
  const isList = Array.isArray(safe);
  const entries: [string, unknown][] = isList
    ? safe.map((item, i) => [String(i), item])
    : Object.entries(safe);
  const build = (kept: [string, unknown][], omitted: number): unknown => {
    if (isList) return [...kept.map(([, v]) => v), { omitted }];
    return { ...Object.fromEntries(kept), omitted };
  };
  const kept: [string, unknown][] = [];
  for (const entry of entries) {
    if (byteLength(build([...kept, entry], entries.length - kept.length - 1)) > cap) {
      continue;
    }
    kept.push(entry);
  }
  return build(kept, entries.length - kept.length);
}

const FIELDS =
  'input:not([type=checkbox],[type=radio],[type=button],[type=submit],[type=reset]),textarea,[contenteditable]:not([contenteditable=false]),[role=textbox]';

// A custom element (a design-system input, often with a closed shadow root) exposes what was typed as `value`.
function fieldText(el: Element): string | undefined {
  if (el.matches(FIELDS))
    return 'value' in el ? (el as HTMLInputElement).value : (el.textContent ?? undefined);
  if (!el.localName.includes('-')) return undefined;
  const value = (el as unknown as { value?: unknown }).value;
  return typeof value === 'string' ? value : undefined;
}

/**
 * What the person typed into the page's form fields: open shadow roots by walking them, closed shadow
 * roots and portals through the React tree of the element. An owner value equal to one never leaves the page.
 */
function typedValues(el: Element): Set<string> {
  const typed = new Set<string>();
  const add = (field: Element): void => {
    const text = safeCall(() => fieldText(field));
    if (text) typed.add(text);
  };
  const walk = (node: ParentNode): void => {
    for (const child of Array.from(node.querySelectorAll('*'))) {
      add(child);
      if (child.shadowRoot) walk(child.shadowRoot);
    }
  };
  walk(el.ownerDocument);
  for (const host of reactHostElements(el)) add(host);
  return typed;
}

function maskTyped(value: unknown, typed: Set<string>): unknown {
  if (typeof value === 'string') return typed.has(value) ? '[redacted]' : value;
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((item) => maskTyped(item, typed));
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, maskTyped(item, typed)]),
  );
}

/**
 * Redacts and caps owner values the way the payload does; the typed values are read once, on first use.
 * The value trace reads deeper and uncapped (`cap` Infinity): it sends a path, never the values.
 */
export function ownerCollector(
  el: Element,
  depth = 2,
  cap = OWNER_CAP_BYTES,
): (owned: unknown) => unknown {
  let typed: Set<string> | undefined;
  return (owned) => {
    if (owned === undefined) return undefined;
    typed ??= safeCall(() => typedValues(el)) ?? new Set<string>();
    return capOwner(maskTyped(toSafeJson(owned, depth, Infinity), typed), depth, cap);
  };
}

// Hook state carries no variable names, so key-based redaction cannot see a typed password there.
function collectOwner(owned: unknown, el: Element): unknown {
  return ownerCollector(el)(owned);
}

function collectProps(el: Element, framework: GivenFramework | undefined): unknown {
  return collectOwner(ownerProps(el, framework), el);
}

function collectState(el: Element, framework: GivenFramework | undefined): unknown {
  return collectOwner(ownerState(el, framework), el);
}

function collectFlags(getters: RuntimeGetters): Record<string, boolean> | undefined {
  const raw = safeCall(getters.flags);
  if (raw === undefined) return undefined;
  return Object.fromEntries(
    Object.entries(raw).filter(([, value]) => typeof value === 'boolean'),
  ) as Record<string, boolean>;
}

function collectRole(getters: RuntimeGetters): string | undefined {
  const role = safeCall(getters.role);
  return typeof role === 'string' ? role : undefined;
}

// Key names only: values are never read. Blocked or failing storage throws, and the field is omitted.
function collectStorage(win: Window): Runtime['storage'] {
  try {
    const [local, session] = [win.localStorage, win.sessionStorage].map((store) =>
      // Default sort is by UTF-16 code unit: locale-independent. Redact before the cut (see redactSegment).
      Array.from({ length: store.length }, (_, i) => store.key(i))
        .filter((name): name is string => name !== null)
        .sort()
        .slice(0, 50)
        .map((name) => redactSegment(name, 100)),
    ) as [string[], string[]];
    return local.length || session.length ? { local, session } : undefined;
  } catch {
    return undefined;
  }
}

export function collectRuntime(
  el: Element,
  win: Window,
  getters: RuntimeGetters = {},
  framework?: GivenFramework,
): Runtime {
  const fields: Record<string, unknown> = {
    url: safeUrl(win),
    route: routePattern(win),
    props: collectProps(el, framework),
    state: collectState(el, framework),
    store: toSafeJson(safeCall(getters.store)),
    flags: collectFlags(getters),
    role: collectRole(getters),
    storage: collectStorage(win),
  };
  // Optional fields are omitted, never undefined or null.
  return Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined),
  ) as unknown as Runtime;
}
