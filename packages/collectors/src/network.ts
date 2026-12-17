import { WINDOW_MS, type Entry } from './ring';

export const BODY_MAX = 4096;

// `XMLHttpRequest` is a global, not a member of the DOM `Window` type; this reaches it on the given window.
type WindowWithXHR = Window & Pick<typeof globalThis, 'XMLHttpRequest'>;

type NetworkEntry = Extract<Entry, { kind: 'network' }>;

function safeRecord(record: () => void): void {
  try {
    record();
  } catch {
    // swallow: the host's call must still complete
  }
}

function fetchMethod(input: RequestInfo | URL, init: RequestInit | undefined): string {
  if (init?.method) return init.method.toUpperCase();
  if (input instanceof Request) return input.method.toUpperCase();
  return 'GET';
}

function fetchUrl(input: RequestInfo | URL): string {
  if (input instanceof Request) return input.url;
  if (input instanceof URL) return input.href;
  return input;
}

const INGEST_PATH = /^\/v1\/ingest\/[^/]+(?:\/|$)/;

// The widget's own uploads go to the relay's ingest routes with a plain string address. Only a
// string primitive is parsed, against the base the browser uses for the request; an object the
// page supplied (`URL`, `Request`) is never inspected and is recorded as before.
function isOwnIngest(win: Window, address: unknown): boolean {
  if (typeof address !== 'string') return false;
  try {
    return INGEST_PATH.test(new URL(address, win.document.baseURI).pathname);
  } catch {
    return false;
  }
}

export interface KeptBody {
  method: string;
  url: string;
  at: number;
  json: unknown;
}

// JSON response bodies of recent same-origin requests, in the page only: read by the value trace for
// its matched paths, never put in an entry, a payload or a log. Older than the timeline, or past the
// count, they go.
const MAX_KEPT = 20;
let kept: KeptBody[] = [];
// Bodies the early recorder kept from page load: the page still shows them, so every mark may match them.
let early: KeptBody[] = [];
// The early recorder keeps bodies from page load, so it widens the window; the collector uses the default.
let bodyWindowMs = WINDOW_MS;
// Off once the recorder stops: a response still in flight then keeps nothing.
let keeping = false;

function prune(): KeptBody[] {
  const cutoff = Date.now() - bodyWindowMs;
  return (kept = kept.filter((item) => item.at >= cutoff));
}

/**
 * The recent JSON bodies with their request, newest first, then the early recorder's. Taking them drops the
 * recent ones: the value trace takes them once, while the mark is assembled for sending, so a later mark never
 * matches an earlier one's bodies. The early ones stay, as the page's load-time data stays on screen.
 */
export function takeBodies(): KeptBody[] {
  const taken = [...prune().reverse(), ...early];
  kept = [];
  return taken;
}

/** Keeps the bodies the early recorder took (newest first, as takeBodies returns them), at most the cap, for every mark. */
export function seedBodies(bodies: readonly KeptBody[]): void {
  early = bodies.slice(0, MAX_KEPT);
}

function keepBody(win: Window, method: string, url: string, text: string): void {
  try {
    if (!keeping || text.length > BODY_MAX) return;
    const address = new URL(url, win.document.baseURI);
    if (address.origin !== new URL(win.location.href).origin) return;
    const keys = [...new Set(address.searchParams.keys())].join('&');
    const shown = address.pathname + (keys && `?${keys}`);
    kept.push({ method, url: shown, at: Date.now(), json: JSON.parse(text) });
    kept = prune().slice(-MAX_KEPT);
  } catch {
    // not parseable, or not an address: nothing kept
  }
}

async function keepFetchBody(
  win: Window,
  response: Response,
  method: string,
  url: string,
): Promise<void> {
  try {
    if (!/json/i.test(response.headers.get('content-type') ?? '')) return;
    keepBody(win, method, url, await readCappedText(response, BODY_MAX + 1));
  } catch {
    // nothing kept
  }
}

async function readCappedText(response: Response, limit = BODY_MAX): Promise<string> {
  const body = response.clone().body;
  if (!body) return '';

  const reader = body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  try {
    while (text.length < limit) {
      const { done, value } = await reader.read();
      if (done) {
        text += decoder.decode();
        break;
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    // Not awaited: a sibling branch from `response.clone()`'s tee can leave this pending forever
    // (e.g. an endless stream the caller never reads), and only the cap matters here.
    reader.cancel().catch(() => {});
  }
  return text.slice(0, limit);
}

async function recordFailureBody(
  response: Response,
  entry: NetworkEntry,
  push: (entry: Entry) => void,
): Promise<void> {
  try {
    const body = await readCappedText(response);
    safeRecord(() => push({ ...entry, body }));
  } catch {
    safeRecord(() => push(entry));
  }
}

function wrapFetch(win: Window, push: (entry: Entry) => void, now: () => number): () => void {
  const trueOriginal = win.fetch;
  const original = trueOriginal.bind(win);

  const wrapped = async function fetch(
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> {
    if (isOwnIngest(win, input)) return original(input, init);
    const start = now();
    const method = fetchMethod(input, init);
    const url = fetchUrl(input);

    let response: Response;
    try {
      response = await original(input, init);
    } catch (error) {
      const ms = Math.round(now() - start);
      safeRecord(() => push({ kind: 'network', url, method, status: 0, ms }));
      throw error;
    }

    const ms = Math.round(now() - start);
    const entry: NetworkEntry = { kind: 'network', url, method, status: response.status, ms };
    if (response.status >= 400) {
      void recordFailureBody(response, entry, push);
    } else {
      safeRecord(() => push(entry));
      void keepFetchBody(win, response, method, url);
    }
    return response;
  };
  win.fetch = wrapped;

  // A wrapper the host put over this one stays: it still calls through, and nothing is recorded once stopped.
  return () => {
    if (win.fetch === wrapped) win.fetch = trueOriginal;
  };
}

function recordXhrLoad(
  xhr: XMLHttpRequest,
  request: { method: string; url: string } | undefined,
  clock: { start: number; now: () => number; win: Window },
  push: (entry: Entry) => void,
): void {
  safeRecord(() => {
    if (!request) return;
    const status = xhr.status || 0;
    const entry: Entry = {
      kind: 'network',
      url: request.url,
      method: request.method,
      status,
      ms: Math.round(clock.now() - clock.start),
    };
    const hasTextBody = xhr.responseType === '' || xhr.responseType === 'text';
    push(
      status >= 400 && hasTextBody
        ? { ...entry, body: xhr.responseText.slice(0, BODY_MAX) }
        : entry,
    );
    safeRecord(() => {
      if (status < 400 && hasTextBody && /json/i.test(xhr.getResponseHeader('content-type')!)) {
        keepBody(clock.win, request.method, request.url, xhr.responseText);
      }
    });
  });
}

function wrapXHR(win: Window, push: (entry: Entry) => void, now: () => number): () => void {
  const XHR = (win as WindowWithXHR).XMLHttpRequest;
  const trueOriginalOpen = XHR.prototype.open;
  const trueOriginalSend = XHR.prototype.send;
  const requests = new WeakMap<XMLHttpRequest, { method: string; url: string }>();

  const wrappedOpen = function (
    this: XMLHttpRequest,
    method: string,
    url: string | URL,
    ...rest: unknown[]
  ): void {
    const previous = requests.get(this);
    // Set before native `open`: it can fire `readystatechange` synchronously, and a `send()` from
    // that handler must still be recorded.
    if (isOwnIngest(win, url)) requests.delete(this);
    else requests.set(this, { method: method.toUpperCase(), url: String(url) });
    try {
      (trueOriginalOpen as (...args: unknown[]) => void).apply(this, [method, url, ...rest]);
    } catch (error) {
      if (previous) requests.set(this, previous);
      else requests.delete(this);
      throw error;
    }
  } as XMLHttpRequest['open'];

  const wrappedSend = function (this: XMLHttpRequest, ...args: unknown[]): void {
    const request = requests.get(this);
    const start = now();
    const onLoadEnd = (): void => recordXhrLoad(this, request, { start, now, win }, push);
    this.addEventListener('loadend', onLoadEnd, { once: true });
    try {
      (trueOriginalSend as (...args: unknown[]) => void).apply(this, args);
    } catch (error) {
      this.removeEventListener('loadend', onLoadEnd);
      throw error;
    }
  } as XMLHttpRequest['send'];

  XHR.prototype.open = wrappedOpen;
  XHR.prototype.send = wrappedSend;

  return () => {
    if (XHR.prototype.open === wrappedOpen) XHR.prototype.open = trueOriginalOpen;
    if (XHR.prototype.send === wrappedSend) XHR.prototype.send = trueOriginalSend;
  };
}

export function watchNetwork(
  win: Window,
  push: (entry: Entry) => void,
  now: () => number,
  options: { bodyWindowMs?: number } = {},
): () => void {
  let active = true;
  keeping = true;
  bodyWindowMs = options.bodyWindowMs ?? WINDOW_MS;
  const guardedPush = (entry: Entry): void => {
    if (active) push(entry);
  };

  const restoreFetch = wrapFetch(win, guardedPush, now);
  const restoreXHR = wrapXHR(win, guardedPush, now);

  return () => {
    active = false;
    keeping = false;
    kept = [];
    early = [];
    bodyWindowMs = WINDOW_MS;
    restoreFetch();
    restoreXHR();
  };
}
