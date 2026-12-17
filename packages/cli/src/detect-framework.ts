export type DetectedFramework = 'next' | 'vite-react' | 'vite' | 'none';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function depNames(pkg: Record<string, unknown>, field: string): string[] {
  const value = pkg[field];
  return isPlainObject(value) ? Object.keys(value) : [];
}

export type ViteFramework = 'react' | 'vue' | 'svelte';

const VITE_FRAMEWORKS: ViteFramework[] = ['react', 'vue', 'svelte'];

/** The plugin's `framework` option for a parsed `package.json`: the one of react, vue and svelte it depends on, else undefined. */
export function detectViteFramework(pkg: unknown): ViteFramework | undefined {
  if (!isPlainObject(pkg)) {
    return undefined;
  }
  const names = new Set([...depNames(pkg, 'dependencies'), ...depNames(pkg, 'devDependencies')]);
  const found = VITE_FRAMEWORKS.filter((name) => names.has(name));
  return found.length === 1 ? found[0] : undefined;
}

/** Pure detection of the customer's framework from a parsed `package.json`. */
export function detectFramework(pkg: unknown): DetectedFramework {
  if (!isPlainObject(pkg)) {
    return 'none';
  }

  const names = new Set([...depNames(pkg, 'dependencies'), ...depNames(pkg, 'devDependencies')]);

  if (names.has('next')) {
    return 'next';
  }
  if (names.has('vite') && names.has('react')) {
    return 'vite-react';
  }
  if (names.has('vite')) {
    return 'vite';
  }
  return 'none';
}
