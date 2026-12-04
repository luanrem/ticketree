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

/** The text of the Busca item while a round goes on (DESIGN.md C8): the spinning icon, and the position and the total of the round. */
export function syncingText({ position, total }: SyncProgress): string {
  return `$(sync~spin) Syncing ${position} of ${total}`;
}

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
   */
  repoDone(repo: SyncRepo, outcome: SyncOutcome): Promise<void>;
  /** Tells where the round is each time that changes; undefined when the round is over. */
  progress?(progress: SyncProgress | undefined): void;
  /** A line for the output channel. */
  log(line: string): void;
  /** Resolves after this many milliseconds. The core reads no clock: this is how it waits. */
  wait(milliseconds: number): Promise<void>;
}

/** The only queue of fetches of the window: one fetch at a time, and a repo that is already in the round is not put in again. */
export interface SyncQueue {
  /** Whether a round goes on: from the first request that puts a repo in the queue until the queue is empty. It is already false when the end of the round is told. */
  readonly busy: boolean;
  /**
   * Puts the repos at the end of the queue, in alphabetical order ignoring case, less those that are already in the round: they wait, are being fetched, or were fetched in it.
   * Resolves when the queue is empty, which is when the round the request is in is over.
   */
  request(repos: readonly SyncRepo[]): Promise<void>;
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function createSyncQueue(options: SyncQueueOptions): SyncQueue {
  const { git } = options;
  const waiting: SyncRepo[] = [];
  // A round goes from the queue leaving empty to its being empty again. The position and the total are counted in it.
  let active = false;
  // The names of the repos that entered the round, whether they wait, are being fetched or are over: each is fetched once per round, and counted once in the total.
  const entered = new Set<string>();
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
    const clean: AdvanceResult = { kind: 'failed', detail: withoutSecret(result.detail) };
    options.log(`${repo.folder}: ${clean.detail}`);
    return clean;
  };

  const step = async (repo: SyncRepo): Promise<void> => {
    const fetched = await fetch(repo);
    const advanced = fetched.kind === 'fetched' && repo.advance ? await advance(repo) : undefined;
    await options.repoDone(repo, { fetch: fetched, advance: advanced });
  };

  const run = async (): Promise<void> => {
    try {
      for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) {
        options.progress?.({ position: finished + 1, total });
        try {
          await step(next);
        } catch (error) {
          // The queue never stops for one repo: an error that escaped the port, or the reading again, is told and the next repo is fetched.
          options.log(`${next.folder}: ${describe(error)}`);
        }
        finished++;
      }
    } finally {
      active = false;
      entered.clear();
      finished = 0;
      total = 0;
    }
    options.progress?.(undefined);
  };

  return {
    get busy() {
      return active;
    },
    request(repos) {
      const fresh = new Map<string, SyncRepo>();
      for (const repo of repos) if (!entered.has(repo.name) && !fresh.has(repo.name)) fresh.set(repo.name, repo);
      if (fresh.size === 0) return drained;
      for (const name of fresh.keys()) entered.add(name);
      waiting.push(...[...fresh.values()].sort((a, b) => compareNames(a.name, b.name)));
      total += fresh.size;
      if (active) options.progress?.({ position: finished + 1, total });
      else {
        active = true;
        drained = run();
      }
      return drained;
    },
  };
}
