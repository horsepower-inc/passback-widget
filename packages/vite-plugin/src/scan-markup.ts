// a small tag scanner for Vue templates and Svelte markup, so the plugin needs no framework compiler.

import MagicString, { type SourceMap } from 'magic-string';
import { formatLoc, type SourceLoc } from './inject';

export type OpenTag = { name: string; start: number; nameEnd: number; attrs: string[] };

type Mode = { svelte: boolean; stopAtTemplateClose: boolean };

const RAW_TEXT = new Set(['script', 'style']);
const QUOTES = new Set(['"', "'", '`']);

function skipQuoted(code: string, at: number): number {
  const quote = code[at]!;
  let i = at + 1;
  while (i < code.length && code[i] !== quote) i += code[i] === '\\' ? 2 : 1;
  return i + 1;
}

// Skips a string or a JavaScript comment at `at`; returns `at` when there is neither.
function skipStringOrComment(code: string, at: number): number {
  const c = code[at]!;
  if (QUOTES.has(c)) return skipQuoted(code, at);
  if (c === '/' && code[at + 1] === '/') {
    const nl = code.indexOf('\n', at);
    return nl < 0 ? code.length : nl;
  }
  if (c === '/' && code[at + 1] === '*') return skipPast(code, '*/', at + 2);
  return at;
}

// A `{...}` expression in Svelte: ends at its matching brace, strings, comments and nested braces included.
function skipBraces(code: string, at: number): number {
  let depth = 0;
  let i = at;
  while (i < code.length) {
    const c = code[i]!;
    const skipped = skipStringOrComment(code, i);
    if (skipped !== i) i = skipped;
    else {
      i += 1;
      if (c === '{') depth += 1;
      else if (c === '}' && --depth === 0) return i;
    }
  }
  return code.length;
}

// A `{{ ... }}` interpolation in a Vue template: its text is an expression, never markup.
function skipInterpolation(code: string, at: number): number {
  let i = at + 2;
  while (i < code.length) {
    if (code.startsWith('}}', i)) return i + 2;
    const skipped = skipStringOrComment(code, i);
    i = skipped !== i ? skipped : i + 1;
  }
  return code.length;
}

function skipRawText(code: string, from: number, name: string): number {
  const close = code.toLowerCase().indexOf(`</${name}`, from);
  return close < 0 ? code.length : close;
}

function readValue(code: string, at: number, svelte: boolean): number {
  const c = code[at];
  if (c === '"' || c === "'") {
    if (!svelte) return skipQuoted(code, at);
    let i = at + 1;
    while (i < code.length && code[i] !== c) i = code[i] === '{' ? skipBraces(code, i) : i + 1;
    return i + 1;
  }
  let i = at;
  while (i < code.length && !/[\s>]/.test(code[i]!)) {
    i = svelte && code[i] === '{' ? skipBraces(code, i) : i + 1;
  }
  return i;
}

function skipSpace(code: string, at: number): number {
  let i = at;
  while (i < code.length && /\s/.test(code[i]!)) i += 1;
  return i;
}

// Reads one attribute (name and optional value) at `at`; returns the position after it.
function readAttr(code: string, at: number, svelte: boolean, attrs: string[]): number {
  let i = at;
  while (i < code.length && !/[\s=/>]/.test(code[i]!)) i += 1;
  if (i === at) i += 1;
  attrs.push(code.slice(at, i));
  const eq = skipSpace(code, i);
  return code[eq] === '=' ? readValue(code, skipSpace(code, eq + 1), svelte) : i;
}

function readTag(
  code: string,
  start: number,
  svelte: boolean,
): { tag: OpenTag; end: number; selfClosing: boolean } {
  let i = start + 1;
  while (i < code.length && !/[\s/>]/.test(code[i]!)) i += 1;
  const tag: OpenTag = { name: code.slice(start + 1, i), start, nameEnd: i, attrs: [] };
  for (;;) {
    i = skipSpace(code, i);
    const c = code[i];
    if (c === undefined || c === '>') return { tag, end: i + 1, selfClosing: false };
    if (c === '/' && code[i + 1] === '>') return { tag, end: i + 2, selfClosing: true };
    if (c === '/') i += 1;
    else if (svelte && c === '{') i = skipBraces(code, i);
    else i = readAttr(code, i, svelte, tag.attrs);
  }
}

function closingName(code: string, at: number): string {
  return /^<\/([^\s>]*)/.exec(code.slice(at, at + 64))?.[1] ?? '';
}

function closesTemplate(code: string, at: number, mode: Mode): boolean {
  return mode.stopAtTemplateClose && closingName(code, at) === 'template';
}

function skipPast(code: string, token: string, from: number): number {
  const close = code.indexOf(token, from);
  return close < 0 ? code.length : close + token.length;
}

// Text outside tags that is an expression, never markup: a Svelte `{...}` or a Vue `{{ ... }}`, and comments.
function skipNonMarkup(code: string, at: number, mode: Mode): number {
  if (mode.svelte && code[at] === '{') return skipBraces(code, at);
  if (!mode.svelte && code.startsWith('{{', at)) return skipInterpolation(code, at);
  if (code.startsWith('<!--', at)) return skipPast(code, '-->', at + 4);
  return at;
}

export function scanTags(code: string, from: number, mode: Mode): { tags: OpenTag[]; end: number } {
  const tags: OpenTag[] = [];
  let depth = 0;
  let i = from;
  while (i < code.length) {
    const skipped = skipNonMarkup(code, i, mode);
    if (skipped !== i) {
      i = skipped;
    } else if (code.startsWith('</', i)) {
      if (closesTemplate(code, i, mode) && depth-- === 0) return { tags, end: i };
      i = skipPast(code, '>', i);
    } else if (code[i] === '<' && /[A-Za-z]/.test(code[i + 1] ?? '')) {
      const { tag, end, selfClosing } = readTag(code, i, mode.svelte);
      tags.push(tag);
      depth += tag.name === 'template' && !selfClosing ? 1 : 0;
      i = RAW_TEXT.has(tag.name) && !selfClosing ? skipRawText(code, end, tag.name) : end;
    } else {
      i += 1;
    }
  }
  return { tags, end: code.length };
}

const IGNORED_ATTRS = new Set([
  'data-source',
  ':data-source',
  'v-bind:data-source',
  'data-passback-ignore',
]);

const VUE_BUILT_INS = new Set([
  'template',
  'slot',
  'component',
  'transition',
  'transition-group',
  'keep-alive',
  'teleport',
  'suspense',
]);

export function isPlainElement(tag: OpenTag, svelte: boolean): boolean {
  const { name } = tag;
  if (!/^[a-z]/.test(name) || name.includes('.') || name.includes(':')) return false;
  if (RAW_TEXT.has(name)) return false;
  if (name === 'slot' || (!svelte && VUE_BUILT_INS.has(name))) return false;
  if (svelte && name === 'template') return false;
  // Vue resolves `<user-card>` to a registered `UserCard` component; a custom element is left alone with it.
  if (!svelte && name.includes('-')) return false;
  return !tag.attrs.some((attr) => IGNORED_ATTRS.has(attr));
}

function locOf(code: string, offset: number, file: string): SourceLoc {
  const lineStart = code.lastIndexOf('\n', offset - 1) + 1;
  const line = code.slice(0, lineStart).split('\n').length;
  return { file, line, col: offset - lineStart + 1 };
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/\{/g, '&#123;')
    .replace(/\}/g, '&#125;');
}

/** An attribute written after each `data-source`, and one text inserted at an offset, in the same edit. */
export type ExtraEdit = { attr: string; at: number; text: string };

export function writeSources(
  code: string,
  relPath: string,
  tags: OpenTag[],
  format: (loc: SourceLoc) => string = formatLoc,
): { code: string; map: SourceMap } | null {
  return writeSourcesWith(code, relPath, tags, { format });
}

export function writeSourcesWith(
  code: string,
  relPath: string,
  tags: OpenTag[],
  { format, extra }: { format: (loc: SourceLoc) => string; extra?: ExtraEdit | undefined },
): { code: string; map: SourceMap } | null {
  if (tags.length === 0) return null;
  const s = new MagicString(code);
  if (extra) s.appendLeft(extra.at, extra.text);
  for (const tag of tags) {
    const value = escapeAttr(format(locOf(code, tag.start, relPath)));
    s.appendLeft(tag.nameEnd, ` data-source="${value}"${extra ? ` ${extra.attr}` : ''}`);
  }
  return { code: s.toString(), map: s.generateMap({ hires: true, source: relPath }) };
}
