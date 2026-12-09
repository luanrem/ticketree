import { lastFetchTime, type LastFetch } from './last-fetch.ts';
import { syncingText, type SyncProgress } from './sync-queue.ts';
import { SYNC_ALL } from './sync-repos.ts';

/** What the fetch item knows: how many repos the Sync of all repos would fetch, where the round is, and the time of the last fetch. */
export interface FetchItemState {
  /** The repos that "Sync all repos" fetches. With none and no round, the item is not there. */
  repos: number;
  /** Where the round is, or where it was until the reading after its end is told; undefined with no round and none to hold. */
  progress: SyncProgress | undefined;
  lastFetch: LastFetch;
}

/** What the fetch item of the status bar shows (DESIGN.md C8). It has no color in any state. */
export type FetchItem =
  | { kind: 'hidden' }
  /** A round goes on. It has no tooltip. */
  | { kind: 'syncing'; text: string }
  /** No round: how long ago the last fetch was, with the tooltip that says what the click does. */
  | { kind: 'resting'; text: string; tooltip: string };

/** The minute of the age of the last fetch: the text of the item turns on it, and the watch of the last fetch reads again at most this often. */
export const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

/** How long ago `time` was, said as DESIGN.md C8 does: rounded down, in minutes up to 59 and then in hours, with no days. A time in the future is just now. */
function agoText(time: number, now: number): string {
  const age = now - time;
  if (age < MINUTE_MS) return 'fetched just now';
  if (age < HOUR_MS) return `fetched ${Math.floor(age / MINUTE_MS)} min ago`;
  return `fetched ${Math.floor(age / HOUR_MS)} h ago`;
}

/** How long until the text of the fetch item can change, for the last fetch as it is at `now`: the rest of the minute of its age, which is when the text changes below an hour, and never more than a minute. A minute when there is no time that counts or it is in the future. The text never changes before this wait is over. */
export function untilFetchTextChanges(lastFetch: LastFetch, now: number): number {
  const time = lastFetchTime(lastFetch);
  if (time === undefined) return MINUTE_MS;
  const age = now - time;
  return age < 0 ? MINUTE_MS : MINUTE_MS - (age % MINUTE_MS);
}

/** What the fetch item shows now, in this order: the round when there is one, even before it is known how many repos "Sync all repos" fetches; nothing without repos to fetch; else the time of the last fetch. `now` is in milliseconds since 1970. */
export function fetchItemOf(state: FetchItemState, now: number): FetchItem {
  if (state.progress) return { kind: 'syncing', text: syncingText(state.progress) };
  if (state.repos === 0) return { kind: 'hidden' };
  const time = lastFetchTime(state.lastFetch);
  const text = time === undefined ? 'not fetched yet' : agoText(time, now);
  return { kind: 'resting', text, tooltip: SYNC_ALL.title };
}
