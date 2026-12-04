import type { Clock, Timer } from './clock.ts';
import type { FetchItemState } from './fetch-item.ts';
import { lastFetchOf, lastFetchTime } from './last-fetch.ts';
import type { GitPort } from './ports.ts';
import type { SyncRepo } from './sync-repos.ts';

/** What the readings of the repos say: how many repos "Sync all repos" fetches, and the time of the last fetch. */
export type LastFetchState = Pick<FetchItemState, 'repos' | 'lastFetch'>;

export interface LastFetchWatchOptions {
  clock: Clock;
  git: Pick<GitPort, 'readLastFetch'>;
  /** The repos that "Sync all repos" fetches, as they are now: `reposToSync({ kind: 'all' }, …)` with the newest readings. */
  repos(): Promise<readonly SyncRepo[]>;
  /** The names of the repos that have no access in this window (feature 09). */
  noAccess(): ReadonlySet<string>;
  /** Whether a round of fetches goes on. The item shows Syncing then, and the time read is not one it showed: nothing is stored until the round ends. */
  busy(): boolean;
  /** The time stored by the window before this one, or by an earlier `store`: the last time that counted. Undefined when none was ever stored. */
  stored?: number;
  /** Called with the time to keep, when it is not the one stored already, and with undefined to delete the stored time when the last fetch is never. It changes nothing in the reading. */
  store(time: number | undefined): void;
  /** Called with each reading, even when it says what the one before said: the time that passes changes what the item shows. */
  changed(state: LastFetchState): void;
  /** Called when a reading that no newer one overtook failed, after its line went to the log. The next reading is a minute away, and no state is told for this one. */
  failed?(): void;
  /** A line for the output channel. */
  log(line: string): void;
}

/** Reads the last fetch of every repo, and keeps reading. */
export interface LastFetchWatch {
  /** Reads now, as at the end of a round, and resolves when the reading was told. A reading that a newer one overtook tells nothing. */
  reread(): Promise<void>;
  /** Stops the timer and tells nothing more. */
  dispose(): void;
}

const MINUTE_MS = 60 * 1000;

/** How long until the age of the time that the item shows is the next whole minute, so the text of the item changes when it should; a minute when it has no age yet or none that counts. */
function untilNextMinute(state: LastFetchState, now: number): number {
  const time = lastFetchTime(state.lastFetch);
  if (time === undefined) return MINUTE_MS;
  const age = now - time;
  return age < 0 ? MINUTE_MS : MINUTE_MS - (age % MINUTE_MS);
}

/**
 * Reads the last fetch of the repos when it is turned on, at every turn of the minute of the age that counts (a minute at most) and when asked, which the caller does at the end of each round.
 * The turn of the minute is when the text of the item changes, with no other event. Whenever a time counts and no round goes on, it asks the caller to keep it, for the time when no repo counts; when the last fetch is never, it asks to delete it. It never throws: what it cannot read goes to the log, and it tries again in a minute.
 */
export function createLastFetchWatch(options: LastFetchWatchOptions): LastFetchWatch {
  const { clock, git } = options;
  let timer: Timer | undefined;
  // Each reading takes the next number, and only the newest one is told.
  let newest = 0;
  let disposed = false;
  let stored = options.stored;

  const reread = async (): Promise<void> => {
    const mine = ++newest;
    timer?.cancel();
    timer = undefined;
    let delay = MINUTE_MS;
    try {
      const repos = await options.repos();
      const noAccess = options.noAccess();
      const readings = await Promise.all(repos.map(async ({ name, folder }) => ({ name, folder, reading: await git.readLastFetch(folder), noAccess: noAccess.has(name) })));
      if (disposed || mine !== newest) return;
      for (const { folder, reading } of readings) if (reading.kind === 'unreadable') options.log(`${folder}: ${reading.detail}`);
      const { lastFetch, store } = lastFetchOf(readings, stored);
      // The repos leave the count one by one in a round that fails, so the time read in the middle of it may be one that the item never showed. The reading at the end of the round stores, or deletes.
      const next = store && (store.kind === 'save' ? store.time : undefined);
      if (store !== undefined && next !== stored && !options.busy()) {
        stored = next;
        options.store(next);
      }
      const state: LastFetchState = { repos: repos.length, lastFetch };
      options.changed(state);
      delay = untilNextMinute(state, clock.now());
    } catch (error) {
      if (disposed || mine !== newest) return;
      options.log(error instanceof Error ? error.message : String(error));
      options.failed?.();
    }
    timer = clock.after(delay, () => void reread());
  };

  void reread();

  return {
    reread,
    dispose() {
      disposed = true;
      timer?.cancel();
      timer = undefined;
    },
  };
}
