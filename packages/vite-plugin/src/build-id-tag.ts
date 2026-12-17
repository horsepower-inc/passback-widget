// injects window.__passback.buildId next to the widget script.

import type { HtmlTagDescriptor } from 'vite';

export function buildIdScript(buildId: string): string {
  const children = `window.__passback=Object.assign(window.__passback||{},{buildId:${JSON.stringify(buildId)}});`;
  return children.replace(/</g, '\\u003c');
}

export function buildIdTag(buildId: string): HtmlTagDescriptor {
  return { tag: 'script', children: buildIdScript(buildId), injectTo: 'head-prepend' };
}
