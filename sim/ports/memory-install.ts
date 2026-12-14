// An InstallPort that lives in memory, for the tests of the thin layer and for the simulator.

import type { InstallPort, InstallResult } from '../../src/core/ports.ts';
import type { MemoryGit } from './memory-git.ts';

/** An install in memory, with what the tests read and change of it. */
export interface MemoryInstall extends InstallPort {
  /** Each run asked, in order: the folder and the command. */
  readonly runs: { folder: string; command: string }[];
  /** From now on, each run writes its lines and then waits, with no result, until `release`. */
  hold(): void;
  /** Lets go of every run that waits, and of no run that comes later. */
  release(): void;
}

/**
 * An install that writes `lines` and gives `result`, by default installed. An install that works does to `git` what an install with Husky does: the worktree of a repo with hooks of
 * Husky then has them installed (`MemoryGit.installHooks`). One that fails changes nothing.
 */
export function createMemoryInstall(git?: MemoryGit, given: { lines?: readonly string[]; result?: InstallResult } = {}): MemoryInstall {
  const runs: { folder: string; command: string }[] = [];
  let holding = false;
  let waiting: (() => void)[] = [];
  return {
    runs,
    hold() {
      holding = true;
    },
    release() {
      holding = false;
      const released = waiting;
      waiting = [];
      for (const go of released) go();
    },
    async run(folder, command, onLine) {
      runs.push({ folder, command });
      for (const line of given.lines ?? []) onLine(line);
      if (holding) await new Promise<void>((resolve) => waiting.push(resolve));
      const result = given.result ?? { kind: 'installed' };
      if (result.kind === 'installed') git?.installHooks(folder);
      return result;
    },
  };
}
