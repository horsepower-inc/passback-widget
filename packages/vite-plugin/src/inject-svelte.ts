// data-source injection for the markup of a Svelte component.
// a Svelte 5 runtime stamps only file and line on an element, so the plugin also records the component
// instance's props and state: each element gets an action that sets `__passback_owner` ({ props, state } getters).

import { parse } from '@babel/parser';
import type { SourceMap } from 'magic-string';
import { formatLoc, type SourceLoc } from './inject';
import { isPlainElement, scanTags, writeSourcesWith, type ExtraEdit } from './scan-markup';

type AnyNode = { type: string } & Record<string, unknown>;

const SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
const MODULE_SCRIPT = /\bcontext\s*=\s*["']module["']|(^|\s)module(\s|=|$)/;
const OWN = '__passback_own';
const STATE_RUNES = new Set(['$state', '$state.raw']);

// The instance `<script>` (not the module one): its content and where its closing tag starts.
function instanceScript(code: string): { content: string; end: number } | undefined {
  for (const match of code.matchAll(SCRIPT)) {
    if (MODULE_SCRIPT.test(match[1] ?? '')) continue;
    return { content: match[2] ?? '', end: (match.index ?? 0) + match[0].lastIndexOf('</') };
  }
  return undefined;
}

function calleeName(init: unknown): string | undefined {
  const node = init as AnyNode | null;
  if (node?.type !== 'CallExpression') return undefined;
  const callee = node['callee'] as AnyNode;
  if (callee.type === 'Identifier') return callee['name'] as string;
  const object = callee['object'] as AnyNode | undefined;
  const property = callee['property'] as AnyNode | undefined;
  return callee.type === 'MemberExpression' &&
    object?.type === 'Identifier' &&
    property?.type === 'Identifier'
    ? `${object['name'] as string}.${property['name'] as string}`
    : undefined;
}

// One `key: local` of a props pattern, `"key": local`; a nested pattern or a computed key gives nothing.
function propField(prop: AnyNode): string | undefined {
  if (prop.type === 'RestElement') {
    const arg = prop['argument'] as AnyNode;
    return arg.type === 'Identifier' ? `...${arg['name'] as string}` : undefined;
  }
  const key = prop['key'] as AnyNode;
  const raw = prop['value'] as AnyNode;
  const value = raw.type === 'AssignmentPattern' ? (raw['left'] as AnyNode) : raw;
  const name = key.type === 'Identifier' ? key['name'] : key['value'];
  if (value.type !== 'Identifier' || typeof name !== 'string' || prop['computed']) return undefined;
  return `${JSON.stringify(name)}: ${value['name'] as string}`;
}

// `{ a, b: local, c = 1, ...rest }` → `{ "a": a, "b": local, "c": c, ...rest }`; `props` → `props`.
function propsExpression(id: AnyNode): string | undefined {
  if (id.type === 'Identifier') return id['name'] as string;
  if (id.type !== 'ObjectPattern') return undefined;
  const parts = (id['properties'] as AnyNode[]).map(propField).filter((part) => part !== undefined);
  return `{ ${parts.join(', ')} }`;
}

function parseScript(content: string): AnyNode[] | undefined {
  try {
    return parse(content, { sourceType: 'module', plugins: ['typescript'] }).program
      .body as unknown as AnyNode[];
  } catch {
    return undefined;
  }
}

// The top-level `$props()` pattern and `$state(...)` names of an instance script.
function ownerValues(body: AnyNode[]): { props: string | undefined; state: string[] } {
  let props: string | undefined;
  const state: string[] = [];
  const declarators = body
    .filter((statement) => statement.type === 'VariableDeclaration')
    .flatMap((statement) => statement['declarations'] as AnyNode[]);
  for (const decl of declarators) {
    const id = decl['id'] as AnyNode;
    const callee = calleeName(decl['init']);
    if (callee === '$props') props = propsExpression(id) ?? props;
    if (STATE_RUNES.has(callee ?? '') && id.type === 'Identifier') state.push(id['name'] as string);
  }
  return { props, state };
}

// The owner record the script declares, and the action that sets it on an element.
function ownerScript(content: string): string | undefined {
  const body = parseScript(content);
  if (!body) return undefined;
  const { props, state } = ownerValues(body);
  const fields = [
    props === undefined ? '' : `props: () => (${props})`,
    state.length === 0 ? '' : `state: () => ({ ${state.join(', ')} })`,
  ].filter(Boolean);
  if (fields.length === 0) return undefined;
  return (
    `\n;const __passback_owner = { ${fields.join(', ')} };\n` +
    `function ${OWN}(node) { node.__passback_owner = __passback_owner; }\n`
  );
}

function ownerEdit(code: string): ExtraEdit | undefined {
  const script = instanceScript(code);
  const text = script && ownerScript(script.content);
  return script && text ? { attr: `use:${OWN}`, at: script.end, text } : undefined;
}

export function injectSvelteSource(
  code: string,
  relPath: string,
  format: (loc: SourceLoc) => string = formatLoc,
): { code: string; map: SourceMap } | null {
  const { tags } = scanTags(code, 0, { svelte: true, stopAtTemplateClose: false });
  const plain = tags.filter((tag) => isPlainElement(tag, true));
  return writeSourcesWith(code, relPath, plain, { format, extra: ownerEdit(code) });
}
