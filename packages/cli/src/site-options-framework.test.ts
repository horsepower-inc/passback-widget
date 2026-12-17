import { describe, expect, it } from 'vitest';
import { FRAMEWORK_NOTE, planSiteOptions } from './site-options';

const SITE = { siteKey: 'pb_1', endpoint: 'https://api.passback.dev' };

function plan(packageJson: unknown) {
  return planSiteOptions(
    [{ path: 'vite.config.ts', text: 'plugins: [passback()],', packageJson }],
    [],
    SITE,
  );
}

describe('site options framework', () => {
  it('init writes the framework of a Vite project with react, vue or svelte', () => {
    for (const name of ['react', 'vue', 'svelte']) {
      const dep = plan({ dependencies: { vite: '5.0.0', [name]: '1.0.0' } });
      const dev = plan({ devDependencies: { vite: '5.0.0', [name]: '1.0.0' } });

      expect(dep.writes[0]?.text).toContain(`framework: '${name}'`);
      expect(dev.writes[0]?.text).toContain(`framework: '${name}'`);
      expect(dep.printed.some((l) => l.includes(FRAMEWORK_NOTE))).toBe(false);
    }
    const first = plan({ dependencies: { vue: '3.0.0' } }).writes[0]!.text;
    const again = planSiteOptions(
      [{ path: 'vite.config.ts', text: first, packageJson: { dependencies: { vue: '3.0.0' } } }],
      [],
      SITE,
    );
    expect(again.writes).toEqual([]);
    expect(first).toContain("siteKey: 'pb_1'");
  });

  it('init writes no framework when the project has none or several of them', () => {
    const none = plan({ dependencies: { vite: '5.0.0' } });
    const several = plan({ dependencies: { react: '18.0.0', vue: '3.0.0' } });

    for (const result of [none, several]) {
      expect(result.writes[0]?.text).not.toContain('framework');
      expect(result.writes[0]?.text).toContain("siteKey: 'pb_1'");
      expect(result.printed.some((l) => l.includes(FRAMEWORK_NOTE))).toBe(true);
    }
  });
});
