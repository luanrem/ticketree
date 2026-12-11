import { firstLineOfFailure } from './first-line.ts';
import { worktreeFailureLine } from './output-lines.ts';
import type { GhPort, PrListReading } from './ports.ts';

/** What gh last said about the pull requests of a worktree, with the branch it was asked for: the row shows it only while the worktree is on that branch. */
export interface PrReading {
  branch: string;
  reading: PrListReading;
}

/** The last reading of the pull requests of each worktree, by the path of its folder. A worktree that is not here was not answered for yet. */
export type PrReadings = ReadonlyMap<string, PrReading>;

/** A worktree on a branch, as a reading of the Stories gives it: the only worktrees whose pull request is asked. */
export interface BranchWorktree {
  path: string;
  branch: string;
}

export interface PrWatchOptions {
  gh: GhPort;
  /** Called when the reading of some worktree changed, or was dropped: whoever shows the rows builds them again. */
  changed(): void;
  /**
   * Takes a line for the output channel: `{path of the worktree}: {first line of the error}` for each question to gh that failed (DESIGN.md C11), and the first line of an error
   * that telling a change of an answer threw. The queue goes on with the next either way.
   */
  log(line: string): void;
}

/** What gh last said about the pull requests of each worktree, and the questions to gh that keep it up to date. */
export interface PrWatch {
  /** The last reading of each worktree, by the path of its folder. It changes in place, so ask again at each use. */
  readings(): PrReadings;
  /**
   * Takes the worktrees on a branch of a reading of the Stories. A worktree that is gone, or on another branch, loses its reading at once; one with no reading for the branch
   * it is on now is asked about, also when its question is on: it is asked again after the answer.
   */
  worktrees(list: readonly BranchWorktree[]): void;
  /** Resolves when no question waits and none is on. */
  idle(): Promise<void>;
  /** From now on nothing is asked, kept or told. */
  dispose(): void;
}

/**
 * Keeps the last reading of the pull requests of each worktree, by its path and branch, and asks gh for what it does not know, in the mould of `createBackgroundRefresh`.
 * One question at a time, in a queue: a worktree that waits in it does not enter again, and one that is being asked enters again and is asked after the answer, since the
 * answer may not be for what is wanted now. A question is for the branch the worktree is on when its turn comes, and an answer for a branch the worktree is not on any more
 * is dropped. It never throws: a failure of gh is a reading, which also writes its line with `log`, and an error of `changed` goes to `log`.
 */
export function createPrWatch(options: PrWatchOptions): PrWatch {
  const readings = new Map<string, PrReading>();
  // The branch of each worktree of the last reading of the Stories, by its path.
  let branches = new Map<string, string>();
  const waiting: string[] = [];
  // Whether the queue is being gone through, and the going through, for `idle`.
  let draining = false;
  let drained: Promise<void> = Promise.resolve();
  let disposed = false;

  const ask = async (path: string, branch: string): Promise<PrListReading> => {
    try {
      return await options.gh.listBranchPrs(path, branch);
    } catch (error) {
      return { kind: 'failed', detail: firstLineOfFailure(error) };
    }
  };

  const tell = (): void => {
    try {
      options.changed();
    } catch (error) {
      options.log(firstLineOfFailure(error));
    }
  };

  const drain = async (): Promise<void> => {
    try {
      for (let path = waiting.shift(); path !== undefined && !disposed; path = waiting.shift()) {
        const branch = branches.get(path);
        if (branch === undefined) continue;
        const reading = await ask(path, branch);
        if (disposed) continue;
        // Each question that failed has its line, with the same first line as the tooltip of the row, also when it failed as the last one did.
        if (reading.kind === 'failed') options.log(worktreeFailureLine(path, firstLineOfFailure(reading.detail)));
        if (branches.get(path) !== branch) continue;
        const next: PrReading = { branch, reading };
        const before = readings.get(path);
        readings.set(path, next);
        if (JSON.stringify(before) !== JSON.stringify(next)) tell();
      }
    } finally {
      // Set in the same turn as the end of the loop, so that a worktree put in the queue after it starts a new one.
      draining = false;
    }
  };

  const enqueue = (path: string): void => {
    if (!waiting.includes(path)) waiting.push(path);
    if (draining) return;
    draining = true;
    // It never rejects: `ask` and `tell` take every error.
    drained = drain();
  };

  return {
    readings: () => readings,
    worktrees(list) {
      if (disposed) return;
      branches = new Map(list.map(({ path, branch }) => [path, branch]));
      let dropped = false;
      for (const [path, known] of readings) {
        if (branches.get(path) === known.branch) continue;
        readings.delete(path);
        dropped = true;
      }
      if (dropped) tell();
      for (const { path } of list) {
        if (readings.has(path)) continue;
        enqueue(path);
      }
    },
    async idle() {
      while (draining) await drained;
    },
    dispose() {
      disposed = true;
      waiting.length = 0;
    },
  };
}
