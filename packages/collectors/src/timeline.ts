import type { TimelineEvent } from '@passback/schema';
import { watchActions, watchNavigation } from './actions';
import { watchConsole } from './console';
import { seedBodies, watchNetwork, type KeptBody } from './network';
import { createRing, MAX_ENTRIES, type Entry } from './ring';

export interface TimelineHandle {
  snapshot(): TimelineEvent[];
  stop(): void;
}

/** What the widget's early recorder saw before the collector started: entries with the clock time they happened at, and kept JSON bodies. */
export interface EarlyTake {
  entries: readonly { entry: Entry; at: number }[];
  bodies: readonly KeptBody[];
}

export function startTimeline(
  win: Window,
  now: () => number = () => win.performance.now(),
  early?: EarlyTake,
): TimelineHandle {
  const ring = createRing(now);
  // Early entries come first and are not aged out by the ring's window: the mark may come long after page load.
  const before = early?.entries ?? [];
  const push = (entry: Entry): void => {
    try {
      ring.push(entry);
    } catch {
      // swallow: an exception in any recording path must not reach the host
    }
  };

  const restoreConsole = watchConsole(win, push);
  const restoreNavigation = watchNavigation(win, push);
  const restoreActions = watchActions(win, push, now);
  const restoreNetwork = watchNetwork(win, push, now);
  if (early?.bodies.length) seedBodies(early.bodies);

  let stopped = false;
  return {
    snapshot: () => {
      const own = ring.snapshot();
      if (!before.length) return own;
      const first = before.map(
        ({ entry, at }) => ({ ...entry, t: Math.round(at - now()) }) as TimelineEvent,
      );
      return [...first, ...own].slice(-MAX_ENTRIES);
    },
    stop: () => {
      if (stopped) return;
      stopped = true;
      restoreConsole();
      restoreNavigation();
      restoreActions();
      restoreNetwork();
    },
  };
}
