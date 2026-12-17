import { describe, expect, it } from 'vitest';
import { injectVueSource } from './inject-vue';

const FILE = 'src/App.vue';

describe('injectVueSource', () => {
  it('every element of a Vue template gets data-source with its line and column', () => {
    const code = [
      '<script setup>',
      'const a = "<div>";',
      '</script>',
      '',
      '<template>',
      '  <div class="a">',
      '    <span>{{ a }}</span>',
      '    <img src="x.png" />',
      '  </div>',
      '</template>',
    ].join('\n');
    const result = injectVueSource(code, FILE);
    expect(result?.code).toContain('<div data-source="src/App.vue:6:3" class="a">');
    expect(result?.code).toContain('<span data-source="src/App.vue:7:5">');
    expect(result?.code).toContain('<img data-source="src/App.vue:8:5" src="x.png" />');
    expect(result?.code).toContain('const a = "<div>";');
    expect(result?.map.sources).toEqual([FILE]);
  });

  it('leaves components, slots, template wrappers and marked elements alone', () => {
    const code = [
      '<template>',
      '  <MyComp>',
      '    <template v-if="x"><slot /><p data-source="mine">t</p></template>',
      '    <b data-passback-ignore>i</b>',
      '    <i :class="a > b ? 1 : 2">k</i>',
      '  </MyComp>',
      '</template>',
      '<style>a > b { color: red }</style>',
    ].join('\n');
    const out = injectVueSource(code, FILE)?.code ?? '';
    expect(out.match(/data-source/g)).toHaveLength(2);
    expect(out).toContain('<i data-source="src/App.vue:5:5" :class="a > b ? 1 : 2">');
    expect(out).toContain('<p data-source="mine">');
  });

  it('leaves markup inside an interpolation and kebab-case components alone', () => {
    const code = [
      '<template>',
      "  <p>{{ '<div>' }} {{ x /* }} <b> */ }}</p>",
      '  <user-card :a="1"><em>e</em></user-card>',
      '</template>',
    ].join('\n');
    const out = injectVueSource(code, FILE)?.code ?? '';
    expect(out.match(/data-source/g)).toHaveLength(2);
    expect(out).toContain("{{ '<div>' }} {{ x /* }} <b> */ }}");
    expect(out).toContain('<user-card :a="1"><em data-source="src/App.vue:3:21">');
  });

  it('returns null without a plain template', () => {
    expect(injectVueSource('<script>export default {}</script>', FILE)).toBeNull();
    expect(injectVueSource('<template lang="pug">\ndiv\n</template>', FILE)).toBeNull();
  });
});
