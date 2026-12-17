export type ScriptFramework = 'react' | 'vue' | 'svelte';
export type ScriptConfig = { chunkSrc?: string; endpoint?: string; framework?: ScriptFramework };

const FRAMEWORKS: readonly string[] = ['react', 'vue', 'svelte'];

type WithChunks = { __passback?: Record<string, unknown> };

type EarlyHandle = { take(): unknown };

/** What the early recorder saw before now, once: the first call stops it and later calls return nothing. */
export function takeEarly<T>(win: Window): T | undefined {
  const early = (win as unknown as { __passback?: { early?: EarlyHandle } }).__passback?.early;
  try {
    return early?.take() as T | undefined;
  } catch {
    return undefined;
  }
}

const loads = new WeakMap<Document, Map<string, Promise<unknown>>>();

// The CDN serves the collector chunk under this name next to the widget script, like the Next route and the Vite plugin do.
const CHUNK_FILE = 'collector.js';

export function besideScript(
  file: string,
  script: Element | null,
  doc: Document,
): string | undefined {
  const src = script?.getAttribute('src');
  if (!src) return undefined;
  try {
    return new URL(file, new URL(src, doc.baseURI)).href;
  } catch {
    return undefined;
  }
}

export function readScriptConfig(doc: Document): ScriptConfig {
  const endpointScript = doc.querySelector('script[data-passback-endpoint]');
  // The first script in document order that names a chunk or an endpoint decides the collector.
  const script = doc.querySelector('script[data-passback-chunk], script[data-passback-endpoint]');
  const config: ScriptConfig = {};
  const chunkSrc =
    script?.getAttribute('data-passback-chunk') ||
    besideScript(CHUNK_FILE, endpointScript ?? script, doc);
  const endpoint = endpointScript?.getAttribute('data-passback-endpoint');
  if (chunkSrc) config.chunkSrc = chunkSrc;
  if (endpoint) config.endpoint = endpoint;
  const frameworkAttr = 'data-passback-framework';
  const framework = doc.querySelector(`script[${frameworkAttr}]`)?.getAttribute(frameworkAttr);
  if (framework && FRAMEWORKS.includes(framework)) config.framework = framework as ScriptFramework;
  return config;
}

/** Loads a lazy chunk once per document and key, and resolves with what it registered under the key on window.__passback. */
export function loadRegistered<T>(
  doc: Document,
  win: Window,
  key: string,
  name: string,
  source: () => string,
): Promise<T> {
  const registered = (): T | undefined => {
    const made = (win as unknown as WithChunks).__passback?.[key];
    return typeof made === 'function' ? (made as T) : undefined;
  };
  const ready = registered();
  if (ready) return Promise.resolve(ready);
  const pending = loads.get(doc) ?? new Map<string, Promise<unknown>>();
  loads.set(doc, pending);
  const known = pending.get(key) as Promise<T> | undefined;
  if (known) return known;
  // After the two checks above: a load in flight is answered even if its script tag has gone since.
  const load = new Promise<T>((resolve, reject) => {
    const src = source();
    const script = doc.createElement('script');
    script.async = true;
    script.src = src;
    script.addEventListener('load', () => {
      const made = registered();
      if (made) resolve(made);
      else reject(new Error(`passback: the ${name} chunk loaded but registered nothing`));
    });
    script.addEventListener('error', () => {
      reject(new Error(`passback: cannot load the ${name} chunk (${src})`));
    });
    doc.head.appendChild(script);
  });
  pending.set(key, load);
  load.catch(() => {
    if (pending.get(key) === load) pending.delete(key);
  });
  return load;
}
export function loadCollectFactory<T>(doc: Document, win: Window): Promise<T> {
  return loadRegistered(doc, win, 'collect', 'collector', () => {
    const { chunkSrc } = readScriptConfig(doc);
    if (!chunkSrc) throw new Error('passback: the widget script has no data-passback-chunk');
    return chunkSrc;
  });
}
