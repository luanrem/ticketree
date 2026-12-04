// A GitPort that says every repo was last fetched at one time, for tests that open the extension on a real git (the sandbox) with the clock that stands still.

import type { GitPort } from '../../src/core/ports.ts';
import { EXAMPLE_NOW } from './manual-clock.ts';

/**
 * `inner`, with the last fetch of every folder read as `fetched` at `time` (the time a manual clock starts at, when it is not given). The window opened on it has nothing for the
 * automatic fetch to do for 15 minutes, so that a test about something else sees only what it sets up: a clone of the sandbox was never fetched, and a window would fetch it at once.
 * What the reading says does not change with a fetch.
 */
export function fetchedAt(inner: GitPort, time: number = EXAMPLE_NOW): GitPort {
  return { ...inner, readLastFetch: () => Promise.resolve({ kind: 'fetched', time }) };
}
