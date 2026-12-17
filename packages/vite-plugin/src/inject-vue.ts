// data-source injection for the template block of a Vue single-file component.

import type { SourceMap } from 'magic-string';
import { formatLoc, type SourceLoc } from './inject';
import { isPlainElement, scanTags, writeSources, type OpenTag } from './scan-markup';

const VUE_MODE = { svelte: false, stopAtTemplateClose: true };

// The top-level blocks of the file; script, style and custom blocks are skipped as raw text.
function templateTags(code: string): OpenTag[] {
  const tags: OpenTag[] = [];
  let at = 0;
  while (at < code.length) {
    const open = code.indexOf('<', at);
    if (open < 0) break;
    if (code.startsWith('<!--', open)) {
      const close = code.indexOf('-->', open);
      at = close < 0 ? code.length : close + 3;
      continue;
    }
    const head = /^<([A-Za-z][^\s/>]*)([^>]*)>/.exec(code.slice(open));
    if (!head) {
      at = open + 1;
      continue;
    }
    const blockEnd = open + head[0].length;
    const name = head[1]!;
    const selfClosing = head[2]!.endsWith('/');
    const lang = /\blang\s*=\s*["']?([\w-]+)/.exec(head[2]!)?.[1];
    const plainHtml = lang === undefined || lang === 'html';
    if (name === 'template' && plainHtml && !selfClosing) {
      const inner = scanTags(code, blockEnd, VUE_MODE);
      tags.push(...inner.tags);
      at = inner.end;
    } else {
      const close = selfClosing ? -1 : code.indexOf(`</${name}`, blockEnd);
      at = close < 0 ? blockEnd : close;
    }
  }
  return tags;
}

export function injectVueSource(
  code: string,
  relPath: string,
  format: (loc: SourceLoc) => string = formatLoc,
): { code: string; map: SourceMap } | null {
  const plain = templateTags(code).filter((tag) => isPlainElement(tag, false));
  return writeSources(code, relPath, plain, format);
}
