// A GitPort that says every repo was last fetched at one time, for tests that open the extension on a real git (the sandbox) with the clock that stands still.

import type { Clock } from '../../src/core/clock.ts';
import type { GitPort, LastFetchReading } from '../../src/core/ports.ts';
import { EXAMPLE_NOW } from './manual-clock.ts';

/**
 * `inner`, with the last fetch of every folder read as `fetched` at `time` (the time a manual clock starts at, when it is not given). The window opened on it has nothing for the
 * automatic fetch to do for 15 minutes, so that a test about something else sees only what it sets up: a clone of the sandbox was never fetched, and a window would fetch it at once.
 * What the reading says does not change with a fetch.
 */
export function fetchedAt(inner: GitPort, time: number = EXAMPLE_NOW): GitPort {
  return { ...inner, readLastFetch: () => Promise.resolve({ kind: 'fetched', time }) };
}

/**
 * `inner`, with the last fetch of a folder kept as `FETCH_HEAD` keeps it: every fetch writes it at the time of the clock, `fetched` when the fetch worked or found a lock, `failed` when it did not
 * work (`docs/reference/git-commands.md`). Before the first fetch of a folder it says `first`, the time the example clock starts at when it is not given. For a test in which the clock moves
 * past 15 minutes and that sees only what it sets up: the time that the fetch item shows, and that the next cycle is counted from, is the time of the fetch the test made.
 */
export function recordingFetches(inner: GitPort, clock: Pick<Clock, 'now'>, first: LastFetchReading = { kind: 'fetched', time: EXAMPLE_NOW }): GitPort {
  const written = new Map<string, LastFetchReading>();
  const key = (folder: string): string => folder.replace(/\/+$/, '');
  return {
    ...inner,
    async fetch(folder) {
      const result = await inner.fetch(folder);
      written.set(key(folder), { kind: result.kind === 'failed' ? 'failed' : 'fetched', time: clock.now() });
      return result;
    },
    readLastFetch: (folder) => Promise.resolve(written.get(key(folder)) ?? first),
  };
}
