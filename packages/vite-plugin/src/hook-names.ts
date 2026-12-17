// the variable names of a function component's useState and useReducer hooks, recorded at build time.

import type { Node as BabelNode } from '@babel/types';

type AnyNode = BabelNode & Record<string, unknown>;

export const HOOK_NAMES_PROPERTY = '__passbackHookNames';

const STATE_HOOKS = new Set(['useState', 'useReducer']);
// Built-in hooks that add no useState-like entry to the hook list.
const NEUTRAL_HOOKS = new Set([
  'useRef',
  'useEffect',
  'useLayoutEffect',
  'useInsertionEffect',
  'useMemo',
  'useCallback',
  'useContext',
  'useId',
  'useImperativeHandle',
  'useDebugValue',
  'useDeferredValue',
  'useSyncExternalStore',
]);
const FUNCTION_TYPES = new Set([
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
  'ObjectMethod',
  'ClassMethod',
]);
const CONDITIONAL_TYPES = new Set([
  'IfStatement',
  'ConditionalExpression',
  'LogicalExpression',
  'SwitchStatement',
  'TryStatement',
  'ForStatement',
  'ForInStatement',
  'ForOfStatement',
  'WhileStatement',
  'DoWhileStatement',
]);
const SKIP_KEYS = new Set(['loc', 'start', 'end', 'range', 'extra']);

function isNode(value: unknown): value is AnyNode {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { type?: unknown }).type === 'string'
  );
}

// How the file names React's exports: local name → imported name, and the namespaces that hold them.
interface Imports {
  named: Map<string, string>;
  namespaces: Set<string>;
}

function importsOf(program: { body: unknown[] }): Imports {
  const imports: Imports = { named: new Map(), namespaces: new Set(['React']) };
  for (const statement of program.body) {
    if (!isNode(statement) || statement.type !== 'ImportDeclaration') continue;
    const fromReact = (statement['source'] as { value: string }).value === 'react';
    for (const spec of statement['specifiers'] as AnyNode[]) {
      const local = (spec['local'] as { name: string }).name;
      if (spec.type === 'ImportSpecifier') {
        const imported = spec['imported'] as AnyNode;
        const name = imported.type === 'Identifier' ? imported['name'] : imported['value'];
        imports.named.set(local, name as string);
      } else if (fromReact) {
        imports.namespaces.add(local);
      }
    }
  }
  return imports;
}

// The name a call resolves to through the file's imports: `useReactState()` → `useState`.
function calleeName(call: AnyNode, imports: Imports): string | undefined {
  const callee = call['callee'] as AnyNode;
  if (callee.type === 'Identifier') {
    const local = callee['name'] as string;
    return imports.named.get(local) ?? local;
  }
  if (
    callee.type === 'MemberExpression' &&
    (callee['object'] as AnyNode).type === 'Identifier' &&
    imports.namespaces.has((callee['object'] as { name: string }).name) &&
    (callee['property'] as AnyNode).type === 'Identifier' &&
    !callee['computed']
  ) {
    return (callee['property'] as { name: string }).name;
  }
  return undefined;
}

function isHookName(name: string): boolean {
  return /^use[A-Z0-9]/.test(name);
}

// The first name of `const [name, set] = useState()` when `call` is that initializer.
function declaredName(parent: AnyNode | undefined, call: AnyNode): string | null {
  if (!parent || parent.type !== 'VariableDeclarator' || parent['init'] !== call) return null;
  const id = parent['id'] as AnyNode;
  if (id.type !== 'ArrayPattern') return null;
  const first = (id['elements'] as (AnyNode | null)[])[0];
  return first && first.type === 'Identifier' ? (first['name'] as string) : null;
}

// True when a hook call keeps the names trustworthy; records the name of a state hook.
function recordHook(
  call: AnyNode,
  parent: AnyNode | undefined,
  conditional: boolean,
  found: { names: (string | null)[]; imports: Imports },
): boolean {
  const name = calleeName(call, found.imports);
  if (name === undefined || !isHookName(name)) return true;
  const isState = STATE_HOOKS.has(name);
  if (!isState && !NEUTRAL_HOOKS.has(name)) return false; // a custom hook may hold state
  if (conditional) return false;
  if (isState) found.names.push(declaredName(parent, call));
  return true;
}

function childrenOf(node: AnyNode): AnyNode[] {
  const out: AnyNode[] = [];
  for (const key of Object.keys(node)) {
    if (SKIP_KEYS.has(key)) continue;
    const value = node[key];
    for (const child of Array.isArray(value) ? value : [value]) {
      if (isNode(child) && !FUNCTION_TYPES.has(child.type)) out.push(child);
    }
  }
  return out;
}

/** Names in call order (null where a hook has no variable name); undefined when they cannot be trusted. */
function namesOfFunction(fn: AnyNode, imports: Imports): (string | null)[] | undefined {
  const names: (string | null)[] = [];
  // A hook after a return or throw in source order runs only when that exit was not taken.
  let exited = false;
  const visit = (node: AnyNode, parent: AnyNode | undefined, conditional: boolean): boolean => {
    if (
      node.type === 'CallExpression' &&
      !recordHook(node, parent, conditional || exited, { names, imports })
    )
      return false;
    const inner = conditional || CONDITIONAL_TYPES.has(node.type);
    const ok = childrenOf(node).every((child) => visit(child, node, inner));
    if (node.type === 'ReturnStatement' || node.type === 'ThrowStatement') exited = true;
    return ok;
  };
  const trusted = visit(fn['body'] as AnyNode, undefined, false);
  return trusted && names.some((n) => n !== null) ? names : undefined;
}

function isComponentName(name: string): boolean {
  return /^[A-Z]/.test(name);
}

const WRAPPER_PROPERTY: Record<string, string> = { memo: 'type', forwardRef: 'render' };

/**
 * The component function of `fn`, `memo(fn)`, `forwardRef(fn)` or a nesting of them, and the
 * property path from the wrapper to it (`.type`, `.render`, `.type.render`).
 */
function unwrap(expr: AnyNode, imports: Imports): { fn: AnyNode; path: string } | undefined {
  if (expr.type === 'ArrowFunctionExpression' || expr.type === 'FunctionExpression') {
    return { fn: expr, path: '' };
  }
  if (expr.type !== 'CallExpression') return undefined;
  const name = calleeName(expr, imports);
  const property = name === undefined ? undefined : WRAPPER_PROPERTY[name];
  const first = (expr['arguments'] as AnyNode[])[0];
  if (!property || !first) return undefined;
  const inner = unwrap(first, imports);
  return inner && { fn: inner.fn, path: `.${property}${inner.path}` };
}

/** One change to the source: an insert when `start === end`, otherwise a replacement. */
export interface HookNameEdit {
  start: number;
  end: number;
  text: string;
}

const DEFAULT_BINDING = '__passbackDefault';
const EXPORT_DEFAULT = 'export default';

function assignment(target: string, names: (string | null)[]): string {
  return `\n${target}.${HOOK_NAMES_PROPERTY} = ${JSON.stringify(names)};`;
}

// `name: 'default'` again for a default-exported function that now has a local binding.
const KEEP_DEFAULT_NAME = `\nObject.defineProperty(${DEFAULT_BINDING}, 'name', { value: 'default' });`;

// `export default function () {}`: give it a local name, keep its hoisting and its `name`.
function anonymousDeclarationEdits(
  decl: AnyNode,
  end: number,
  code: string,
  imports: Imports,
): HookNameEdit[] {
  const keyword = decl['start'] as number;
  if (decl['async'] || decl['generator'] || code.slice(keyword, keyword + 8) !== 'function')
    return [];
  const names = namesOfFunction(decl, imports);
  if (!names) return [];
  return [
    { start: keyword + 8, end: keyword + 8, text: ` ${DEFAULT_BINDING}` },
    { start: end, end, text: `;${KEEP_DEFAULT_NAME}${assignment(DEFAULT_BINDING, names)}` },
  ];
}

function defaultExportEdits(statement: AnyNode, code: string, imports: Imports): HookNameEdit[] {
  const start = statement['start'] as number;
  const end = statement['end'] as number;
  const decl = statement['declaration'] as AnyNode;
  if (decl.type === 'FunctionDeclaration') {
    const id = decl['id'] as { name: string } | null;
    return id
      ? componentEdits(id.name, decl, end, imports)
      : anonymousDeclarationEdits(decl, end, code, imports);
  }
  // `export default () => {}` or `export default memo(...)`: bind it, then export the binding.
  const found = unwrap(decl, imports);
  if (!found || code.slice(start, start + EXPORT_DEFAULT.length) !== EXPORT_DEFAULT) return [];
  const names = namesOfFunction(found.fn, imports);
  if (!names) return [];
  const rename = found.path === '' && !found.fn['id'] ? KEEP_DEFAULT_NAME : '';
  return [
    { start, end: start + EXPORT_DEFAULT.length, text: `const ${DEFAULT_BINDING} =` },
    {
      start: end,
      end,
      text: `;${rename}${assignment(DEFAULT_BINDING + found.path, names)}\nexport default ${DEFAULT_BINDING};`,
    },
  ];
}

function componentEdits(
  target: string,
  fn: AnyNode,
  end: number,
  imports: Imports,
): HookNameEdit[] {
  const names = namesOfFunction(fn, imports);
  return names ? [{ start: end, end, text: assignment(target, names) }] : [];
}

function statementEdits(statement: AnyNode, code: string, imports: Imports): HookNameEdit[] {
  if (statement.type === 'ExportDefaultDeclaration') {
    return defaultExportEdits(statement, code, imports);
  }
  const exported = statement.type === 'ExportNamedDeclaration' && isNode(statement['declaration']);
  const decl = exported ? (statement['declaration'] as AnyNode) : statement;
  const end = statement['end'] as number;
  if (decl.type === 'FunctionDeclaration') {
    const id = decl['id'] as { name: string } | null;
    return id && isComponentName(id.name) ? componentEdits(id.name, decl, end, imports) : [];
  }
  if (decl.type !== 'VariableDeclaration') return [];
  return (decl['declarations'] as AnyNode[]).flatMap((d) => declaratorEdits(d, end, imports));
}

// `const Panel = () => {}`, `const Panel = memo(function Panel() {})` and the like.
function declaratorEdits(declarator: AnyNode, end: number, imports: Imports): HookNameEdit[] {
  const id = declarator['id'] as AnyNode;
  const init = declarator['init'] as AnyNode | null;
  if (id.type !== 'Identifier' || !isComponentName(id['name'] as string) || !init) return [];
  const found = unwrap(init, imports);
  if (!found) return [];
  return componentEdits(`${id['name'] as string}${found.path}`, found.fn, end, imports);
}

/** Edits that attach trustworthy hook names to each top-level function component of a module. */
export function hookNameEdits(program: { body: unknown[] }, code: string): HookNameEdit[] {
  const imports = importsOf(program);
  return program.body.flatMap((statement) =>
    isNode(statement) ? statementEdits(statement, code, imports) : [],
  );
}
