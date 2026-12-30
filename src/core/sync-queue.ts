import { firstLineOfFailure, firstLineOfRefusal } from './first-line.ts';
import { compareNames } from './issue-key.ts';
import { withoutSecret } from './no-access.ts';
import { pathFailureLine, syncProgressFailureLine } from './output-lines.ts';
import type { AdvanceResult, FetchResult, GitPort, UnshallowResult } from './ports.ts';
import { referenceStatus } from './reference-status.ts';
import type { SyncRepo } from './sync-repos.ts';
import type { UnshallowRepo } from './unshallow.ts';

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

/** How long a fetch, or an Unshallow, that found the lock of another fetch waits before it is tried again, once. */
export const LOCK_RETRY_MS = 5000;

/** What the step of a repo found out: the fetch, and the advance of its Reference; undefined when no advance was tried. Their errors have no secret in them. */
export interface SyncOutcome {
  fetch: FetchResult;
  advance: AdvanceResult | undefined;
}

/**
 * What an Unshallow found out, with no secret in its error. One that found the lock of another fetch on its second try too failed, with the first line of the lock: the queue
 * tries no third time.
 */
export type UnshallowOutcome = Exclude<UnshallowResult, { kind: 'locked' }>;

export interface SyncQueueOptions {
  git: Pick<GitPort, 'fetch' | 'readReference' | 'advanceReference' | 'unshallow'>;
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
  /** Tells where the round is each time that changes; undefined when the round is over. A failure of it goes to the log, and the round goes on. */
  progress?(progress: SyncProgress | undefined): void;
  /** Tells that a request of a click entered the round, once in each round: the first one, which may be the one that started it. A failure of it goes to the log, and the round goes on. */
  clicked?(): void;
  /** A line for the output channel. */
  log(line: string): void;
  /** Resolves after this many milliseconds. The core reads no clock: this is how it waits. */
  wait(milliseconds: number): Promise<void>;
}

/**
 * The only queue of fetches of the window: one git that reaches the remote at a time, fetch or Unshallow, and a repo that is already in the round is not put in again.
 * A round is made of fetches only: an Unshallow waits its turn in the queue, but counts in no round and opens none.
 */
export interface SyncQueue {
  /**
   * Whether a round goes on: from the first request that puts a repo in the queue until the step of the last fetch of the round is over, even when an Unshallow still waits
   * after it. It is already false when the end of the round is told.
   */
  readonly busy: boolean;
  /** Whether a request of a click entered the round that goes on. It is false out of a round and in one that only the clock asked for. */
  readonly clicked: boolean;
  /**
   * Puts the repos at the end of the queue, in alphabetical order ignoring case, less those that are already in the round: they wait, are being fetched, or were fetched in it.
   * Resolves when the queue is empty, which is when the round the request is in is over.
   * A request of a click puts the round in the state of having a click, even when all its repos are in the round already; one for no repo is no request. A request with no origin is a click.
   */
  request(repos: readonly SyncRepo[], origin?: SyncOrigin): Promise<void>;
  /**
   * Puts the Unshallow of the repo at the end of the queue, after everything that waits now; what is asked for later waits for it. It is in no `{i}` and no `{n}`, is no repo
   * of the round, and by itself tells no progress and no click. Its step is over when `unshallowed`, which gets what the Unshallow found out, resolves: the next of the queue
   * starts after it. Resolves when its step is over, and never rejects: an error that escapes the port or `unshallowed` goes to the log, with the folder, and the queue goes on.
   */
  requestUnshallow(repo: UnshallowRepo, unshallowed: (outcome: UnshallowOutcome) => Promise<void>): Promise<void>;
}

/** What waits in the queue: the fetch of a repo of the round, or an Unshallow with its function of end and what resolves its request. */
type Step = { kind: 'fetch'; repo: SyncRepo } | { kind: 'unshallow'; repo: UnshallowRepo; unshallowed: (outcome: UnshallowOutcome) => Promise<void>; over: () => void };

export function createSyncQueue(options: SyncQueueOptions): SyncQueue {
  const { git } = options;
  const waiting: Step[] = [];
  // Whether a step runs, or the loop that takes the next one goes on: a request then only puts its step in the queue.
  let working = false;
  // A round goes from the first fetch that enters an empty round to the end of the step of the last fetch of it. The position and the total are counted in it.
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
  // The progress told last in the round, so that it is told again only when it changes.
  let told: SyncProgress | undefined;
  let drained: Promise<void> = Promise.resolve();
  let roundOver = (): void => undefined;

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
    options.log(pathFailureLine(repo.folder, clean.detail));
    return clean;
  };

  /** The Reference is read again after the fetch, because it may have changed since it was last read: only one that is up to date is touched. */
  const advance = async (repo: SyncRepo): Promise<AdvanceResult | undefined> => {
    const status = referenceStatus(await git.readReference(repo.folder));
    if (status.kind !== 'upToDate') return undefined;
    const result = await git.advanceReference(repo.folder, status.defaultBranch);
    if (result.kind === 'advanced') return result;
    const clean: AdvanceResult = { kind: 'failed', output: withoutSecret(result.output) };
    options.log(pathFailureLine(repo.folder, firstLineOfRefusal(clean.output)));
    return clean;
  };

  const fetchStep = async (repo: SyncRepo): Promise<void> => {
    const fetched = await fetch(repo);
    const advanced = fetched.kind === 'fetched' && repo.advance ? await advance(repo) : undefined;
    // From here on a click for the repo is told at once, even while it is read again: the step would not tell it any more.
    done.add(repo.name);
    await options.repoDone(repo, { fetch: fetched, advance: advanced }, askedByClick.has(repo.name));
  };

  /**
   * Completes the clone, and once more after a wait when it found the lock of another fetch. A lock on the second try is a failure. Nothing goes to the log: the notice of
   * the function of end says it.
   */
  const unshallow = async (repo: UnshallowRepo): Promise<UnshallowOutcome> => {
    let result = await git.unshallow(repo.folder);
    if (result.kind === 'locked') {
      await options.wait(LOCK_RETRY_MS);
      result = await git.unshallow(repo.folder);
    }
    if (result.kind === 'unshallowed') return result;
    return { kind: 'failed', detail: withoutSecret(result.detail), output: withoutSecret(result.output) };
  };

  /**
   * Tells the screen something about the round. One that throws goes to the log, one line each time, and the queue goes on as if it had been told: the round never stops for
   * the screen.
   */
  const tellScreen = (tell: () => void): void => {
    try {
      tell();
    } catch (error) {
      options.log(syncProgressFailureLine(firstLineOfFailure(error)));
    }
  };

  /** Tells where the round is, when that changed since it was told last. A position whose telling failed counts as told. */
  const tellProgress = (): void => {
    const now = { position: finished + 1, total };
    if (told?.position === now.position && told.total === now.total) return;
    told = now;
    tellScreen(() => options.progress?.(now));
  };

  const endRound = (): void => {
    const over = roundOver;
    active = false;
    clicked = false;
    entered.clear();
    askedByClick.clear();
    done.clear();
    finished = 0;
    total = 0;
    told = undefined;
    tellScreen(() => options.progress?.(undefined));
    over();
  };

  const take = async (step: Step): Promise<void> => {
    if (step.kind === 'unshallow') {
      try {
        await step.unshallowed(await unshallow(step.repo));
      } catch (error) {
        // An error that escaped the port, or the function of end, is told and the queue goes on, as for a fetch.
        options.log(pathFailureLine(step.repo.folder, firstLineOfFailure(error)));
      }
      step.over();
      return;
    }
    tellProgress();
    try {
      await fetchStep(step.repo);
    } catch (error) {
      // The queue never stops for one repo: an error that escaped the port, or the reading again, is told and the next repo is fetched.
      options.log(pathFailureLine(step.repo.folder, firstLineOfFailure(error)));
    }
    done.add(step.repo.name);
    finished++;
    // The round is over with its last fetch: an Unshallow that waits after it is in no round.
    if (!waiting.some(({ kind }) => kind === 'fetch')) endRound();
  };

  const work = async (): Promise<void> => {
    working = true;
    try {
      for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) await take(next);
    } finally {
      working = false;
    }
  };

  const enqueue = (...steps: Step[]): void => {
    waiting.push(...steps);
    // A failure here is one of the functions given, which say nothing back: it goes to the log, and the next request starts the loop again.
    if (!working) void work().catch((error: unknown) => options.log(firstLineOfFailure(error)));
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
          void (async () => options.clickedDone?.(repo))().catch((error: unknown) => options.log(pathFailureLine(repo.folder, firstLineOfFailure(error))));
        }
      }
      // A click counts even when every repo it asks for is in the round already: the user asked, and the bar of progress follows the user.
      const tellClick = (): void => {
        if (origin !== 'click' || repos.length === 0 || !active || clicked) return;
        clicked = true;
        tellScreen(() => options.clicked?.());
      };
      if (fresh.size === 0) {
        tellClick();
        return drained;
      }
      for (const name of fresh.keys()) entered.add(name);
      total += fresh.size;
      if (!active) {
        active = true;
        drained = new Promise((resolve) => (roundOver = resolve));
      }
      // Told before the first fetch of the round, so that the bar of progress is there from its start, also while an Unshallow asked for before runs.
      tellClick();
      tellProgress();
      enqueue(...[...fresh.values()].sort((a, b) => compareNames(a.name, b.name)).map((repo): Step => ({ kind: 'fetch', repo })));
      return drained;
    },
    requestUnshallow(repo, unshallowed) {
      return new Promise((resolve) => enqueue({ kind: 'unshallow', repo, unshallowed, over: resolve }));
    },
  };
}
