import {
  takeBodies,
  watchActions,
  watchConsole,
  watchNavigation,
  watchNetwork,
  type EarlyTake,
  type Entry,
} from '@passback/collectors';

/** The ring bounds: at most this many entries, and about this many characters of their JSON. */
export const EARLY_MAX_ENTRIES = 200;
export const EARLY_MAX_BYTES = 64_000;

type Scope = { __passback?: { early?: { take(): EarlyTake; stop(): void } } };

/**
 * A request address without its query values or fragment: a presigned download URL from page load carries its
 * access signature there, and the mark may go out long after. Same-origin addresses keep the path only, as the
 * kept JSON bodies do; the query keys stay, so the request still reads.
 */
export function earlyAddress(win: Window, url: string): string {
  try {
    const address = new URL(url, win.document.baseURI);
    const keys = [...new Set(address.searchParams.keys())].join('&');
    const base = address.origin === win.location.origin ? '' : address.origin;
    return base + address.pathname + (keys && `?${keys}`);
  } catch {
    return '';
  }
}

/**
 * Records what the page does from the moment the widget script runs, with the same collectors the
 * collector chunk uses, into a bounded buffer the chunk takes when it loads. It adds no request, no element
 * and no error of its own; a failure inside it never reaches the page.
 */
export function installEarlyRecorder(win: Window & typeof globalThis): void {
  const scope = win as unknown as Scope & { __passback?: Record<string, unknown> };
  if (scope.__passback?.early) return;
  let items: { entry: Entry; at: number; size: number }[] = [];
  let bytes = 0;
  const now = (): number => win.performance.now();
  const push = (recorded: Entry): void => {
    const entry =
      recorded.kind === 'network'
        ? { ...recorded, url: earlyAddress(win, recorded.url) }
        : recorded;
    const size = JSON.stringify(entry).length;
    items.push({ entry, at: now(), size });
    bytes += size;
    while (items.length > EARLY_MAX_ENTRIES || (bytes > EARLY_MAX_BYTES && items.length > 1)) {
      bytes -= items.shift()!.size;
    }
  };
  const stops: (() => void)[] = [];
  let done = false;
  const stop = (): void => {
    if (done) return;
    done = true;
    for (const restore of stops) restore();
    stops.length = 0;
    items = [];
    bytes = 0;
  };
  try {
    stops.push(
      watchConsole(win, push),
      watchNavigation(win, push),
      watchActions(win, push, now),
      watchNetwork(win, push, now, { bodyWindowMs: Infinity }),
    );
  } catch {
    stop();
    return;
  }
  // Taking hands the buffer over once and stops recording: the collector records from then on.
  const take = (): EarlyTake => {
    const taken = { entries: items.map(({ entry, at }) => ({ entry, at })), bodies: takeBodies() };
    stop();
    return taken;
  };
  scope.__passback = Object.assign(scope.__passback ?? {}, { early: { take, stop } });
}

export function stopEarlyRecorder(win: Window): void {
  (win as unknown as Scope).__passback?.early?.stop();
}
