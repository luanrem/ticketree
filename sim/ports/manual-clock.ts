// A Clock that stands still until a test moves it, for tests of the core and of the thin layer, and for the simulator.

import type { Clock } from '../../src/core/clock.ts';

/** A Clock that moves only when `advance` says so. */
export interface ManualClock extends Clock {
  /** Moves the time forward by this many milliseconds, calling each timer that falls due on the way, in the order of its time, with `now()` at that time. Resolves when what they started has settled. */
  advance(milliseconds: number): Promise<void>;
  /** How many timers are set and have not fired nor been cancelled. */
  pending(): number;
}

// Taken now, before a test makes the timers of the machine fake: the clock lets what a timer started settle with the real one. The simulator, in a page, has `setTimeout` only.
const settleLater: (callback: () => void) => unknown = typeof setImmediate === 'function' ? setImmediate : (callback) => setTimeout(callback, 0);
const settle = (): Promise<void> => new Promise((resolve) => settleLater(resolve));

/** The time the clock says when it is given none: noon, 2026-12-03. */
export const EXAMPLE_NOW = Date.UTC(2026, 11, 3, 12, 0, 0);

/** A clock that says `start`, in milliseconds since 1970, until `advance` moves it. */
export function createManualClock(start: number = EXAMPLE_NOW): ManualClock {
  let now = start;
  let created = 0;
  const timers = new Map<number, { due: number; callback: () => void }>();
  return {
    now: () => now,
    after(milliseconds, callback) {
      const id = created++;
      timers.set(id, { due: now + milliseconds, callback });
      return { cancel: () => void timers.delete(id) };
    },
    async advance(milliseconds) {
      const target = now + milliseconds;
      for (;;) {
        // The earliest due timer; one that was set first goes first when two fall due together.
        const next = [...timers].filter(([, timer]) => timer.due <= target).sort(([a, x], [b, y]) => x.due - y.due || a - b)[0];
        if (!next) break;
        const [id, timer] = next;
        timers.delete(id);
        now = Math.max(now, timer.due);
        timer.callback();
        await settle();
      }
      now = target;
      await settle();
    },
    pending: () => timers.size,
  };
}
