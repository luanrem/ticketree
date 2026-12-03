import type { Clock } from '../core/clock.ts';

/** The clock of this machine: its time and its timers. `src/extension.ts` is the only one that builds it. */
export function createSystemClock(): Clock {
  return {
    now: () => Date.now(),
    after(milliseconds, callback) {
      const timer = setTimeout(callback, milliseconds);
      return { cancel: () => clearTimeout(timer) };
    },
  };
}
