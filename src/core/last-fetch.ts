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
  /**
   * No repo counts: each has no access, or failed on its last attempt, or could not be read; or there is no repo. This is not the same as never fetched.
   * It carries the stored time, the last one that counted, which is what the item shows; without it, the item says not fetched yet.
   */
  | { kind: 'noRepoCounts'; stored?: number };

/** The last fetch, and the time that the caller is to keep for when no repo counts. */
export interface LastFetchResult {
  lastFetch: LastFetch;
  /** The time to store, in milliseconds since 1970, set whenever a time counts; undefined when none does, and the stored time stays. */
  store: number | undefined;
}

/** The time that the item shows for the last fetch, in milliseconds since 1970: the one that counts, or the stored one when no repo counts. Never fetched has none. */
export function lastFetchTime(lastFetch: LastFetch): number | undefined {
  if (lastFetch.kind === 'fetched') return lastFetch.time;
  return lastFetch.kind === 'noRepoCounts' ? lastFetch.stored : undefined;
}

/**
 * The time of the last fetch of the repos: the oldest among those that count, so that it says how stale the most behind repo can be. A repo with no access, one whose last
 * attempt failed (`FETCH_HEAD` is empty, which survives a reload when the window has forgotten the `no access`) and one that could not be read are left out.
 * A repo that counts and was never fetched makes it never fetched.
 * Whenever a time counts, it is the one to store. When no repo counts, the time is the stored one, the last the item showed before every repo failed, and not the most recent fetch of
 * some repo: the text goes on from it, without going back. Without a stored time, the item says not fetched yet.
 */
export function lastFetchOf(repos: readonly RepoLastFetch[], stored: number | undefined): LastFetchResult {
  let oldest: number | undefined;
  for (const { reading, noAccess } of repos) {
    if (noAccess || reading.kind === 'failed' || reading.kind === 'unreadable') continue;
    if (reading.kind === 'never') return { lastFetch: { kind: 'never' }, store: undefined };
    oldest = oldest === undefined ? reading.time : Math.min(oldest, reading.time);
  }
  if (oldest !== undefined) return { lastFetch: { kind: 'fetched', time: oldest }, store: oldest };
  return { lastFetch: stored === undefined ? { kind: 'noRepoCounts' } : { kind: 'noRepoCounts', stored }, store: undefined };
}
