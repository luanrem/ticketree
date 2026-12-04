import type { Timer } from './clock.ts';
import { createLastFetchWatch, type LastFetchState, type LastFetchWatch, type LastFetchWatchOptions } from './last-fetch-watch.ts';
import type { SyncQueue } from './sync-queue.ts';

/** How long after the time of the last fetch the next cycle starts. It is not set by the user (docs/features/10-background-refresh.md). */
export const REFRESH_INTERVAL_MS = 15 * 60 * 1000;

export interface BackgroundRefreshOptions extends LastFetchWatchOptions {
  /** The only queue of fetches of the window. The cycle asks it only when it is not busy. */
  queue: Pick<SyncQueue, 'busy' | 'request'>;
}

/** The reading of the last fetch of the repos, with the automatic fetch that it decides. */
export interface BackgroundRefresh extends LastFetchWatch {
  /** Tells that the queue is empty again, which the caller does at the end of each round: the time is read again and the rule applied. */
  roundEnded(): void;
}

/**
 * Starts a cycle of the automatic fetch when the time of the last fetch that counts is 15 minutes old or more, or when it is never fetched, also when it is turned on: the only
 * rule. A cycle is the Sync of all repos, asked of the queue by the clock, with no confirmation and only when the queue is empty, so a round that goes on is never joined; at the
 * end of the round the time is read again and the rule is applied. When no repo counts, the time says nothing, and the next try is 15 minutes after the end of the round, or at once
 * when no round has ended since it was turned on. The same holds when a cycle ended and the time that counts is still older than its start, or never fetched: a fetch that left no
 * trace in the repo, such as one that found a lock twice, would else start one cycle after another with no time between. It never throws, as the reading does not.
 * It does not know what the time says on the screen.
 */
export function createBackgroundRefresh(options: BackgroundRefreshOptions): BackgroundRefresh {
  const { clock, queue } = options;
  let timer: Timer | undefined;
  let lastRoundEnd: number | undefined;
  // The cycle that the clock asked for: when it started, and, once its round is over, when it ended.
  let cycle: { start: number; end: number | undefined } | undefined;
  // Set from the decision to ask until the request is made, the time it takes to read which repos to ask for.
  let asking = false;
  let disposed = false;

  /** When the next cycle is due, in milliseconds since 1970; a time that has passed is due now. */
  const dueOf = ({ lastFetch }: LastFetchState): number => {
    if (lastFetch.kind === 'noRepoCounts') return lastRoundEnd === undefined ? clock.now() : lastRoundEnd + REFRESH_INTERVAL_MS;
    // The last cycle is over and did not bring the time that counts to its own start: trying at once would do the same.
    if (cycle?.end !== undefined && (lastFetch.kind === 'never' || lastFetch.time < cycle.start)) return cycle.end + REFRESH_INTERVAL_MS;
    return lastFetch.kind === 'never' ? clock.now() : lastFetch.time + REFRESH_INTERVAL_MS;
  };

  const ask = async (): Promise<void> => {
    asking = true;
    try {
      const repos = await options.repos();
      // A press may have started a round while the repos were read: the clock never joins a round that goes on, and the end of that round reads again.
      if (disposed || queue.busy) return;
      cycle = { start: clock.now(), end: undefined };
      queue.request(repos).catch((error: unknown) => options.log(error instanceof Error ? error.message : String(error)));
    } catch (error) {
      options.log(error instanceof Error ? error.message : String(error));
    } finally {
      asking = false;
    }
  };

  /** Applies the rule to what the reading says: asks now, or sets the timer for the moment the time is 15 minutes old. */
  const decide = (state: LastFetchState): void => {
    timer?.cancel();
    timer = undefined;
    if (disposed || state.repos === 0 || queue.busy || asking) return;
    const wait = dueOf(state) - clock.now();
    if (wait <= 0) void ask();
    // The reading is made again when it fires: the time may have changed since, by a fetch from outside.
    else timer = clock.after(wait, () => void watch.reread());
  };

  const watch = createLastFetchWatch({
    ...options,
    changed(state) {
      options.changed(state);
      decide(state);
    },
  });

  return {
    reread: () => watch.reread(),
    roundEnded() {
      lastRoundEnd = clock.now();
      if (cycle && cycle.end === undefined) cycle.end = lastRoundEnd;
      void watch.reread();
    },
    dispose() {
      disposed = true;
      timer?.cancel();
      timer = undefined;
      watch.dispose();
    },
  };
}
