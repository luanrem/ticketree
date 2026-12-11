import { firstLineOfFailure, firstLineOfRefusal } from './first-line.ts';
import { compareNames } from './issue-key.ts';
import { withoutSecret } from './no-access.ts';
import type { AdvanceResult, FetchResult, GitPort } from './ports.ts';
import { referenceStatus } from './reference-status.ts';
import type { SyncRepo } from './sync-repos.ts';

/** Where the round is: the position, from 1, of the repo whose step goes on, and how many repos entered the round. They are the `{i}` and the `{n}` of DESIGN.md C8. */
export interface SyncProgress {
  position: number;
  total: number;
}

/** The text of the fetch item while a round goes on (DESIGN.md C8): the spinning icon, and the position and the total of the round. */
export function syncingText({ position, total }: SyncProgress): string {
  return `$(sync~spin) Syncing ${position} of ${total}`;
}

/** Who asked: the user, by a click or a command, or the clock, for the automatic fetch. A round that only the clock asked for shows no bar of progress in the views (DESIGN.md C2). */
export type SyncOrigin = 'click' | 'clock';

/** How long a fetch that found the lock of another fetch waits before it is tried again, once. */
export const LOCK_RETRY_MS = 5000;

/** What the step of a repo found out: the fetch, and the advance of its Reference; undefined when no advance was tried. Their errors have no secret in them. */
export interface SyncOutcome {
  fetch: FetchResult;
  advance: AdvanceResult | undefined;
}

export interface SyncQueueOptions {
  git: Pick<GitPort, 'fetch' | 'readReference' | 'advanceReference'>;
  /**
   * Called when a repo was fetched, or its fetch failed, and its Reference advanced or left alone. The Reference and the worktrees of the repo
   * are read again here, and the step of the repo is over when this resolves: the next fetch starts after it.
   * `askedByClick` says whether a click asked for the repo in the round before its fetch was over: a round of the clock that a click entered has repos of both.
   * A click that asks for the repo from then on is told by `clickedDone`, also while this has not resolved.
   */
  repoDone(repo: SyncRepo, outcome: SyncOutcome, askedByClick: boolean): Promise<void>;
  /**
   * Called at once when a click asks for a repo whose fetch is over in the round: the queue does not fetch it again, so this is the only word of that click for it.
   * A failure of it goes to the log, with the folder of the fetch.
   */
  clickedDone?(repo: SyncRepo): Promise<void>;
  /** Tells where the round is each time that changes; undefined when the round is over. */
  progress?(progress: SyncProgress | undefined): void;
  /** Tells that a request of a click entered the round, once in each round: the first one, which may be the one that started it. */
  clicked?(): void;
  /** A line for the output channel. */
  log(line: string): void;
  /** Resolves after this many milliseconds. The core reads no clock: this is how it waits. */
  wait(milliseconds: number): Promise<void>;
}

/** The only queue of fetches of the window: one fetch at a time, and a repo that is already in the round is not put in again. */
export interface SyncQueue {
  /** Whether a round goes on: from the first request that puts a repo in the queue until the queue is empty. It is already false when the end of the round is told. */
  readonly busy: boolean;
  /** Whether a request of a click entered the round that goes on. It is false out of a round and in one that only the clock asked for. */
  readonly clicked: boolean;
  /**
   * Puts the repos at the end of the queue, in alphabetical order ignoring case, less those that are already in the round: they wait, are being fetched, or were fetched in it.
   * Resolves when the queue is empty, which is when the round the request is in is over.
   * A request of a click puts the round in the state of having a click, even when all its repos are in the round already; one for no repo is no request. A request with no origin is a click.
   */
  request(repos: readonly SyncRepo[], origin?: SyncOrigin): Promise<void>;
}

export function createSyncQueue(options: SyncQueueOptions): SyncQueue {
  const { git } = options;
  const waiting: SyncRepo[] = [];
  // A round goes from the queue leaving empty to its being empty again. The position and the total are counted in it.
  let active = false;
  // Whether a request of a click entered the round.
  let clicked = false;
  // The names of the repos that entered the round, whether they wait, are being fetched or are over: each is fetched once per round, and counted once in the total.
  const entered = new Set<string>();
  // The names of the repos that a click asked for in the round, and of those whose fetch is over in it: a click for one of these is told at once.
  const askedByClick = new Set<string>();
  const done = new Set<string>();
  let finished = 0;
  let total = 0;
  let drained: Promise<void> = Promise.resolve();

  /** Fetches the repo, and once more after a wait when it found the lock of another fetch. The errors of what it answers have no secret in them. */
  const fetch = async (repo: SyncRepo): Promise<FetchResult> => {
    let result = await git.fetch(repo.folder);
    if (result.kind === 'locked') {
      await options.wait(LOCK_RETRY_MS);
      result = await git.fetch(repo.folder);
    }
    if (result.kind === 'fetched') return result;
    const clean: FetchResult = { ...result, detail: withoutSecret(result.detail), output: withoutSecret(result.output) };
    // Every fetch that did not work goes to the log, one line, whether it is a failure of the repo or a lock that the second try found again.
    options.log(`${repo.folder}: ${clean.detail}`);
    return clean;
  };

  /** The Reference is read again after the fetch, because it may have changed since it was last read: only one that is up to date is touched. */
  const advance = async (repo: SyncRepo): Promise<AdvanceResult | undefined> => {
    const status = referenceStatus(await git.readReference(repo.folder));
    if (status.kind !== 'upToDate') return undefined;
    const result = await git.advanceReference(repo.folder, status.defaultBranch);
    if (result.kind === 'advanced') return result;
    const clean: AdvanceResult = { kind: 'failed', output: withoutSecret(result.output) };
    options.log(`${repo.folder}: ${firstLineOfRefusal(clean.output)}`);
    return clean;
  };

  const step = async (repo: SyncRepo): Promise<void> => {
    const fetched = await fetch(repo);
    const advanced = fetched.kind === 'fetched' && repo.advance ? await advance(repo) : undefined;
    // From here on a click for the repo is told at once, even while it is read again: the step would not tell it any more.
    done.add(repo.name);
    await options.repoDone(repo, { fetch: fetched, advance: advanced }, askedByClick.has(repo.name));
  };

  const run = async (): Promise<void> => {
    try {
      for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) {
        options.progress?.({ position: finished + 1, total });
        try {
          await step(next);
        } catch (error) {
          // The queue never stops for one repo: an error that escaped the port, or the reading again, is told and the next repo is fetched.
          options.log(`${next.folder}: ${firstLineOfFailure(error)}`);
        }
        done.add(next.name);
        finished++;
      }
    } finally {
      active = false;
      clicked = false;
      entered.clear();
      askedByClick.clear();
      done.clear();
      finished = 0;
      total = 0;
    }
    options.progress?.(undefined);
  };

  return {
    get busy() {
      return active;
    },
    get clicked() {
      return clicked;
    },
    request(repos, origin = 'click') {
      const fresh = new Map<string, SyncRepo>();
      for (const repo of repos) if (!entered.has(repo.name) && !fresh.has(repo.name)) fresh.set(repo.name, repo);
      if (origin === 'click') {
        // A repo whose fetch is over is not fetched again in the round: the click is told for it now, once per repo, in alphabetical order.
        const over = new Map<string, SyncRepo>();
        for (const repo of repos) {
          if (done.has(repo.name)) over.set(repo.name, repo);
          else askedByClick.add(repo.name);
        }
        for (const repo of [...over.values()].sort((a, b) => compareNames(a.name, b.name))) {
          // Called now, inside an async function, so that what it throws at once is caught with what it rejects.
          void (async () => options.clickedDone?.(repo))().catch((error: unknown) => options.log(`${repo.folder}: ${firstLineOfFailure(error)}`));
        }
      }
      // A click counts even when every repo it asks for is in the round already: the user asked, and the bar of progress follows the user.
      const tellClick = (): void => {
        if (origin !== 'click' || repos.length === 0 || !active || clicked) return;
        clicked = true;
        options.clicked?.();
      };
      if (fresh.size === 0) {
        tellClick();
        return drained;
      }
      for (const name of fresh.keys()) entered.add(name);
      waiting.push(...[...fresh.values()].sort((a, b) => compareNames(a.name, b.name)));
      total += fresh.size;
      if (active) {
        options.progress?.({ position: finished + 1, total });
        tellClick();
      } else {
        active = true;
        // Told before the first fetch of the round, so that the bar of progress is there from its start.
        tellClick();
        drained = run();
      }
      return drained;
    },
  };
}
