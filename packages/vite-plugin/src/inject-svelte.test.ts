import { describe, expect, it } from 'vitest';
import { injectSvelteSource } from './inject-svelte';

const FILE = 'src/App.svelte';

describe('injectSvelteSource', () => {
  it('every element of Svelte markup gets data-source with its line and column', () => {
    const code = [
      '<script>',
      '  let n = 1 < 2 ? "<p>" : 0;',
      '</script>',
      '',
      '<main class="a {n > 1 ? "x" : "y"}">',
      '  {#if n < 3}',
      '    <button on:click={() => (n += 1)}>go</button>',
      '  {/if}',
      '  <input value={n} />',
      '</main>',
      '<style>main > p { color: red }</style>',
    ].join('\n');
    const result = injectSvelteSource(code, FILE);
    const out = result?.code ?? '';
    expect(out).toContain('<main data-source="src/App.svelte:5:1" class="a {n > 1 ? "x" : "y"}">');
    expect(out).toContain('<button data-source="src/App.svelte:7:5" on:click=');
    expect(out).toContain('<input data-source="src/App.svelte:9:3" value={n} />');
    expect(out.match(/data-source/g)).toHaveLength(3);
    expect(result?.map.sources).toEqual([FILE]);
  });

  it('leaves components, slots, svelte: elements and marked elements alone', () => {
    const code = [
      '<Widget><slot /></Widget>',
      '<svelte:head><title>x</title></svelte:head>',
      '<p data-source="mine" {...rest}>t</p>',
      '<!-- <div> -->',
    ].join('\n');
    const out = injectSvelteSource(code, FILE)?.code ?? '';
    expect(out.match(/data-source/g)).toHaveLength(2);
    expect(out).toContain('<title data-source="src/App.svelte:2:14">');
  });

  it('skips braces inside comments of an expression', () => {
    const code = ['<p>{count /* { */}</p>', '{a // {', '}', '<span>s</span>'].join('\n');
    const out = injectSvelteSource(code, FILE)?.code ?? '';
    expect(out).toContain('<span data-source="src/App.svelte:4:1">');
    expect(out.match(/data-source/g)).toHaveLength(2);
  });

  it('a component that declares $props or $state records them on each element', () => {
    const code = [
      '<script lang="ts">',
      "  let { client, label: text = 'x', ...rest }: Props = $props();",
      '  let open = $state(false);',
      '  let rows = $state.raw<string[]>([]);',
      '</script>',
      '<script module>export const k = 1;</script>',
      '<tr><td>{client.name}</td></tr>',
      '<Badge {text} />',
    ].join('\n');
    const out = injectSvelteSource(code, FILE)?.code ?? '';
    expect(out).toContain(
      'const __passback_owner = { props: () => ({ "client": client, "label": text, ...rest }), ' +
        'state: () => ({ open, rows }) };',
    );
    expect(out.indexOf('__passback_owner = ')).toBeLessThan(out.indexOf('</script>'));
    expect(out).toContain('<tr data-source="src/App.svelte:7:1" use:__passback_own>');
    expect(out).toContain('<td data-source="src/App.svelte:7:5" use:__passback_own>');
    expect(out.match(/use:__passback_own/g)).toHaveLength(2);
    expect(out).toContain('<script module>export const k = 1;</script>');
  });

  it('a component without $props or $state gets no owner record', () => {
    const out = injectSvelteSource('<script>let a = 1;</script>\n<p>{a}</p>', FILE)?.code ?? '';
    expect(out).toContain('<p data-source="src/App.svelte:2:1">');
    expect(out).not.toContain('__passback_own');
    const markupOnly = injectSvelteSource('<p>t</p>', FILE)?.code ?? '';
    expect(markupOnly).not.toContain('__passback_own');
  });

  it('returns null when there is no element', () => {
    expect(injectSvelteSource('<script>let a = 1;</script>', FILE)).toBeNull();
  });
});
