import { takeBodies } from './network';
import { reactLayers, type OwnerLayer } from './react';
import { ownerCollector, type GivenFramework } from './runtime';
import { INPUT_VALUE_KEY, REDACTED } from './serialize';
import { svelteLayers } from './svelte';
import { vueLayers } from './vue';

// The limits are written as literals because passback-collect.js sits at its size budget:
// at most 3 paths, each at most 200 characters (the schema cap), marked text of at most 60 characters,
// and a deadline 50 ms out, the same budget as the rest of the collection.
const NUMBER_RE = /^-?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$/;
// Only identifier-shaped keys enter a path: a data key (an email, a name) never leaves the page this way.
// `omitted` is the snapshot's count of the keys its size cap left out, not a component value.
const KEY_RE = /^(?!omitted$)[A-Za-z_$][\w$]*$/;

// A key in a response body is the server's data as much as a field name (a map keyed by customer name),
// so it leaves the page as `*`; array indexes and the request say where the value sits.
function stepOf(path: string, k: string, list: boolean, masked: boolean): string {
  if (list) return `${path}[${k}]`;
  const name = masked ? '*' : k;
  return path ? `${path}.${name}` : name;
}

// The owner's other values and the cells beside the marked one, to tell which record is the row.
function otherValues(el: Element, owned: unknown, into: Set<string>, text: string): void {
  const take = (v: unknown, left: number): void => {
    if (Object(v) !== v) into.add(String(v));
    else if (left) for (const x of Object.values(v as object)) take(x, left - 1);
  };
  take(owned, 4);
  for (const c of el.closest('tr,[role=row]')?.children ?? []) into.add(c.textContent!.trim());
  into.delete(text);
}

// How many of the owner's other values sit directly in the record around a hit.
function score(rec: unknown, known: Set<string>): number {
  return Object.values(rec as object).filter((v) => Object(v) !== v && known.has(String(v))).length;
}

// A hit in a list of rows: only the best of each list stays in the trace, a tie keeps the first.
function keepBest(
  found: string[],
  lists: Map<string, [number, number]>,
  grp: string,
  where: string,
  s: number,
): void {
  const best = lists.get(grp);
  if (!best) lists.set(grp, [found.push(where) - 1, s]);
  else if (s > best[1]) {
    found[best[0]] = where;
    best[1] = s;
  }
}

// The owner's and the store's hits take at most two places when a response holds the text; the trace
// ends with the responses' best hits, the best one last. Stable sort: among ties the newest is the best.
// The walk stopped at the deadline, so the list is bounded.
// React keeps the best last; on Vue and Svelte, whose rows rarely add a state hit, the best comes first.
function endWithResponses(found: string[], cands: Map<string, number>, bestFirst: boolean): void {
  found.length = Math.min(found.length, 3 - Math.min(cands.size, 1));
  const best = [...cands]
    .sort((a, b) => b[1] - a[1])
    .map((c) => c[0])
    .slice(0, 3 - found.length);
  found.push(...(bestFirst ? best : best.reverse()));
}

const withVue = (l: OwnerLayer[]): [OwnerLayer[], boolean] => [l, !l[0]];

// The layers, and whether they are React's (no layers at all keeps React's order).
function layersOf(el: Element, framework: GivenFramework | undefined): [OwnerLayer[], boolean] {
  if (framework === 'svelte') return [svelteLayers(el), false];
  const react = framework === 'vue' ? [] : reactLayers(el);
  return react.length > 0 || framework === 'react' ? [react, true] : withVue(vueLayers(el));
}

/**
 * Where the marked element's own text sits in the owner component's props and state, in each parent's,
 * nearest first, then in the store slice the payload carries: paths such as `KpiCard.props.value`, at most
 * three. Reads the owner values redacted the way the payload is, to depth 4 and without the payload's size
 * cap (a parent's list of rows is longer than the cap; only the path leaves the page), the store to its
 * snapshot depth 3, and stops at the deadline.
 */
export function traceValue(
  el: Element,
  framework: GivenFramework | undefined,
  store: unknown,
): string[] | undefined {
  const deadline = Date.now() + 50;
  // Taken before any early return: a mark consumes the response bodies even when its text is not a value.
  const bodies = takeBodies();
  // An element's textContent is never null.
  const text = el.textContent!.trim();
  // Empty text and prose (long, or with runs of whitespace) are not values.
  if (!text || text.length > 60 || /\s\s/.test(text)) return undefined;
  const num = NUMBER_RE.test(text) ? Number(text.replace(/,/g, '')) : undefined;
  const found: string[] = [];
  let tag = '';
  const redact = ownerCollector(el, 4, Infinity);
  let isReact = true;

  // A number matches its text read as a number; without one, the text is compared again.
  const matches = (value: unknown): boolean => value === text || value === (num ?? text);

  // `safe` is the snapshot the payload sends; `raw` the value behind it. A display prop named `value` is
  // masked in the snapshot as if it were an input value; the trace sends its path only, and only for the
  // marked text, which the element text already carries, and never for text the person typed.
  // The deadline is checked before each snapshot is taken and at each step of the walk.
  const isHit = (safe: unknown, raw: unknown, key?: string): boolean =>
    matches(safe) ||
    (safe === REDACTED && INPUT_VALUE_KEY.test(key!) && matches(raw) && redact(text) === text);
  // A response hit is a candidate, listed once per request and path with the best score of its records
  // (first seen, newest, keeps its place among ties); the owner's and the store's go straight in.
  const hit = (where: string, rec: unknown, grp: string): void => {
    if (tag) cands.set(where, Math.max(cands.get(where) ?? 0, score(rec, known)));
    else if (!rec) found.push(where);
    else keepBest(found, lists, grp, where, score(rec, known));
  };
  const lists = new Map<string, [number, number]>();
  const cands = new Map<string, number>();
  const known = new Set<string>();
  // `at` says where the value sits in a list: the record around it, the list's path, and whether the
  // value being visited is itself a list item.
  type At = { rec?: unknown; grp: string; item: boolean };
  const visit = (
    safe: unknown,
    raw: unknown,
    path: string,
    left: number,
    key?: string,
    at: At = { grp: '', item: false },
  ): void => {
    if ((!at.rec && found.length > 2) || Date.now() > deadline) return;
    if (isHit(safe, raw, key)) {
      if (tag.length + path.length <= 200) hit(tag + path, at.rec, at.grp);
      return;
    }
    if (Object(safe) !== safe || !left) return;
    const list = Array.isArray(safe);
    const next: At = {
      rec: tag || at.item ? safe : undefined,
      grp: at.item ? at.grp : path,
      item: list,
    };
    for (const [k, item] of Object.entries(safe as object)) {
      if (list || KEY_RE.test(k)) {
        visit(item, Object(raw)[k], stepOf(path, k, list, tag !== ''), left - 1, k, next);
      }
    }
  };

  try {
    const [layers, react] = layersOf(el, framework);
    isReact = react;
    otherValues(el, redact(layers[0]?.props), known, text);
    for (const layer of layers) {
      if (Date.now() > deadline) break;
      visit(redact(layer.props), layer.props, `${layer.name}.props`, 4);
      if (Date.now() > deadline) break;
      visit(redact(layer.state), layer.state, `${layer.name}.state`, 4);
    }
  } catch {
    // a trace is a hint: keep what was found
  }
  // The store is the slice the payload carries, already serialized and redacted: nothing more is read.
  visit(store, undefined, 'store', 3);
  // Then the recent JSON responses, newest request first: the request and the path in the body, never the
  // body or its keys.
  try {
    for (const body of bodies) {
      tag = `${body.method} ${body.url} → `;
      if (Date.now() > deadline) break;
      if (Object(body.json) === body.json)
        visit(body.json, body.json, '', 6, undefined, { rec: {}, grp: '', item: false });
    }
    endWithResponses(found, cands, !isReact);
  } catch {
    // a trace is a hint: keep what was found
  }
  return found[0] ? found : undefined;
}
