// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { collectSvelteChain } from './svelte';
import { collectVueChain } from './vue';

function page(): { host: HTMLElement; el: HTMLElement } {
  document.body.innerHTML =
    '<div id="host"><table id="t"><tbody><tr><td id="el"></td></tr></tbody></table></div>';
  return { host: document.getElementById('host')!, el: document.getElementById('el')! };
}

function set(el: Element, key: string, value: unknown): void {
  (el as unknown as Record<string, unknown>)[key] = value;
}

describe('owner source line', () => {
  it('the Vue and Svelte collectors copy the source line of the marked element onto the owner file', () => {
    // Vue: the table element carries the data-source, the owner is the component that rendered it.
    const vue = page();
    const root = { type: { name: 'VuePage' }, parent: null };
    const owner = {
      type: { name: 'ClientTable', __file: 'src/pages/vue/ClientTable.vue' },
      parent: root,
    };
    set(vue.host, '__vueParentComponent', owner);
    document.getElementById('t')!.setAttribute('data-source', 'src/pages/vue/ClientTable.vue:12:7');
    const vueChain = collectVueChain(vue.el).chain;
    expect(vueChain[vueChain.length - 1]).toEqual({
      name: 'ClientTable',
      file: 'src/pages/vue/ClientTable.vue',
      line: 12,
      col: 7,
    });
    expect(vueChain[0]).toEqual({ name: 'VuePage' });

    // Svelte: the same for the component file named by __svelte_meta.
    const svelte = page();
    set(svelte.el, '__svelte_meta', {
      loc: { file: 'src/pages/svelte/ClientTable.svelte', line: 1 },
    });
    set(document.getElementById('t')!, '__svelte_meta', {
      loc: { file: 'src/pages/svelte/ClientTable.svelte', line: 9 },
    });
    document
      .getElementById('t')!
      .setAttribute('data-source', 'src/pages/svelte/ClientTable.svelte:9:3');
    const svelteChain = collectSvelteChain(svelte.el).chain;
    expect(svelteChain[svelteChain.length - 1]).toEqual({
      name: 'ClientTable',
      file: 'src/pages/svelte/ClientTable.svelte',
      line: 9,
      col: 3,
    });
  });
});
