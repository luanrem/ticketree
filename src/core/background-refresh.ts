import { firstLineOfFailure } from './first-line.ts';
import type { Timer } from './clock.ts';
import type { FetchItemState } from './fetch-item.ts';
import { createLastFetchWatch, type LastFetchState, type LastFetchWatch, type LastFetchWatchOptions } from './last-fetch-watch.ts';
import type { SyncProgress, SyncQueue } from './sync-queue.ts';

/** How long after the time of the last fetch the next cycle starts. It is not set by the user (docs/features/10-background-refresh.md). */
export const REFRESH_INTERVAL_MS = 15 * 60 * 1000;

export interface BackgroundRefreshOptions extends Omit<LastFetchWatchOptions, 'busy' | 'changed' | 'failed'> {
  /** Called with everything the fetch item shows, each time it may change, even when it says what the one before said: the time that passes changes the text. The round is in it, and so is the end of the round, until the first reading made after it. */
  changed(state: FetchItemState): void;
  /** The only queue of fetches of the window. The cycle asks it only when it is not busy, as the clock: the round it starts has no click. */
  queue: Pick<SyncQueue, 'busy' | 'request'>;
}

/** The reading of the last fetch of the repos, with the automatic fetch that it decides. */
export interface BackgroundRefresh extends LastFetchWatch {
  /**
   * Tells where the round is, which the caller does each time the queue does; undefined is the end of the round: the time is read again and the rule applied, and the item
   * stays in the last position of the round until that reading is told, or fails.
   */
  progress(progress: SyncProgress | undefined): void;
}

/**
 * Starts a cycle of the automatic fetch when the time of the last fetch that counts is 15 minutes old or more, or when it is never fetched, also when it is turned on: this is the
 * rule, and the two waits described below are its exceptions. A cycle is the Sync of all repos, asked of the queue by the clock, with no confirmation and only when the queue is empty, so a round that goes on is never joined; at the
 * end of the round the time is read again and the rule is applied. When no repo counts, the time says nothing, and the next try is 15 minutes after the end of the round, or at once
 * when no round has ended since it was turned on. When the first reading made after the end of a round that the clock started says the cycle is due, with a repo that counts never fetched
 * or a time 15 minutes old or more, the next cycle also waits 15 minutes after the end of that round, so that a time that no fetch changes never makes it start one cycle after another;
 * the first later reading that says the cycle is not due ends the wait. After a round that a press started, and when it is turned on, a cycle that is due starts at once. It never throws, as the reading does not.
 * It tells the fetch item what to show, round and time together: a round that starts before the first reading shows too, and the end of the round shows the last position of the round until the first reading
 * made after the end is told, so the text of before the round is never between them. If that reading fails, the item goes on with the text of before the round and the reading of the next minute corrects it.
 * The list of repos changing in the middle of a round is not a reason to read: the end of the round reads. It does not know what the time says on the screen.
 */
export function createBackgroundRefresh(options: BackgroundRefreshOptions): BackgroundRefresh {
  const { clock, queue } = options;
  let timer: Timer | undefined;
  let lastRoundEnd: number | undefined;
  // Set from the moment the clock asks until the round it starts ends: a press that joins the round does not change who started it.
  let startedByClock = false;
  // Whether the last round to end was one the clock started, and its end is waiting for the first reading made after it.
  let clockEnded = false;
  let awaitingEndReading = false;
  // Whether the reading made at the end of a round that the clock started said the cycle is due: the next cycle then waits, as it does when no repo counts.
  let waitAfterClock = false;
  // Set from the decision to ask until the request is made, the time it takes to read which repos to ask for.
  let asking = false;
  let disposed = false;
  // What the readings said last, before any: no repo, so nothing but a round shows.
  let reading: LastFetchState = { repos: 0, lastFetch: { kind: 'noRepoCounts' } };
  // Where the round is, or was when it ended and the reading made after its end was not told yet.
  let shown: SyncProgress | undefined;
  let holding = false;

  const tell = (): void => {
    if (!disposed) options.changed({ ...reading, progress: shown });
  };

  /** When the next cycle is due by the time of the last fetch alone, in milliseconds since 1970; a time that has passed is due now. */
  const dueByTime = (lastFetch: LastFetchState['lastFetch']): number => (lastFetch.kind === 'fetched' ? lastFetch.time + REFRESH_INTERVAL_MS : clock.now());

  /** When the next cycle is due, in milliseconds since 1970; a time that has passed is due now. */
  const dueOf = ({ lastFetch }: LastFetchState): number => {
    if (lastFetch.kind === 'noRepoCounts') return lastRoundEnd === undefined ? clock.now() : lastRoundEnd + REFRESH_INTERVAL_MS;
    return waitAfterClock && lastRoundEnd !== undefined ? lastRoundEnd + REFRESH_INTERVAL_MS : dueByTime(lastFetch);
  };

  const ask = async (): Promise<void> => {
    asking = true;
    try {
      const repos = await options.repos();
      // A press may have started a round while the repos were read: the clock never joins a round that goes on, and the end of that round reads again.
      if (disposed || queue.busy) return;
      startedByClock = true;
      const round = queue.request(repos, 'clock');
      // A request that puts no repo in the queue starts no round.
      if (!queue.busy) startedByClock = false;
      round.catch((error: unknown) => options.log(firstLineOfFailure(error)));
    } catch (error) {
      options.log(firstLineOfFailure(error));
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
    busy: () => queue.busy,
    changed(state) {
      // Any reading told after the end of a round was made after it: the one that was running then was overtaken by the one the end started.
      reading = state;
      // The first reading after the end of a round says whether that round left the cycle due; any later one that says it is not due ends the wait.
      const due = state.lastFetch.kind !== 'noRepoCounts' && dueByTime(state.lastFetch) <= clock.now();
      if (awaitingEndReading) {
        awaitingEndReading = false;
        waitAfterClock = clockEnded && due;
      } else if (!due) {
        waitAfterClock = false;
      }
      if (holding) {
        holding = false;
        shown = undefined;
      }
      tell();
      decide(state);
    },
    failed() {
      if (!holding) return;
      holding = false;
      shown = undefined;
      tell();
    },
  });

  return {
    // The round reads at its end, so a notice in the middle of one is dropped.
    reread: () => (queue.busy ? Promise.resolve() : watch.reread()),
    progress(next) {
      if (next) {
        shown = next;
        holding = false;
        tell();
        return;
      }
      lastRoundEnd = clock.now();
      clockEnded = startedByClock;
      startedByClock = false;
      awaitingEndReading = true;
      holding = shown !== undefined;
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
