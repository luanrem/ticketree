import type { LastFetchReading } from './ports.ts';

/** What one repo says for the time of the last fetch: what its folders say, and whether the window has it as `no access` (feature 09). */
export interface RepoLastFetch {
  name: string;
  reading: LastFetchReading;
  noAccess: boolean;
}

/** The time of the last fetch of the repos as a whole (DESIGN.md C8). */
export type LastFetch =
  /** The oldest time among the repos that count, in milliseconds since 1970. */
  | { kind: 'fetched'; time: number }
  /** A repo that counts was never fetched. */
  | { kind: 'never' }
  /** No repo counts: each has no access, or failed on its last attempt, or could not be read; or there is no repo. This is not the same as never fetched. */
  | { kind: 'noRepoCounts' };

/**
 * The time of the last fetch of the repos: the oldest among those that count, so that it says how stale the most behind repo can be. A repo with no access, one whose last
 * attempt failed (`FETCH_HEAD` is empty, which survives a reload when the window has forgotten the `no access`) and one that could not be read are left out.
 * A repo that counts and was never fetched makes it never fetched.
 */
export function lastFetchOf(repos: readonly RepoLastFetch[]): LastFetch {
  let oldest: number | undefined;
  for (const { reading, noAccess } of repos) {
    if (noAccess || reading.kind === 'failed' || reading.kind === 'unreadable') continue;
    if (reading.kind === 'never') return { kind: 'never' };
    oldest = oldest === undefined ? reading.time : Math.min(oldest, reading.time);
  }
  return oldest === undefined ? { kind: 'noRepoCounts' } : { kind: 'fetched', time: oldest };
}
