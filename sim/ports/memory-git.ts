// A GitPort that lives in memory, for tests of the core and for the simulator.

import type { BranchReading, GitPort, ReferenceReading, WorktreeStatus } from '../../src/core/ports.ts';

function normalize(path: string): string {
  return path.replace(/\/+$/, '');
}

const NOT_A_REPO = 'fatal: not a git repository (or any of the parent directories): .git';

/**
 * `worktrees` maps the folder of each worktree to what git says about its branch. No other folder is a worktree.
 * `references` maps the folder of each clone to what git says about it. No other folder is a clone.
 * `statuses` maps the folder of a worktree to what git says about it as a whole; a worktree that is not there is level with everything.
 */
export function createMemoryGit(
  worktrees: Record<string, BranchReading>,
  references: Record<string, ReferenceReading> = {},
  statuses: Record<string, WorktreeStatus> = {},
): GitPort {
  const known = new Map(Object.entries(worktrees).map(([path, branch]) => [normalize(path), branch]));
  const clones = new Map(Object.entries(references).map(([path, reading]) => [normalize(path), reading]));
  const told = new Map(Object.entries(statuses).map(([path, status]) => [normalize(path), status]));
  return {
    isWorktreeRoot: (path) => Promise.resolve({ root: known.has(normalize(path)) }),
    currentBranch: (path) => Promise.resolve(known.get(normalize(path)) ?? { kind: 'failed', detail: NOT_A_REPO }),
    readReference: (path) => Promise.resolve(clones.get(normalize(path)) ?? { kind: 'notARepo' }),
    readWorktreeStatus(path) {
      const given = told.get(normalize(path));
      if (given) return Promise.resolve(given);
      const branch = known.get(normalize(path));
      if (branch === undefined) return Promise.resolve({ kind: 'failed', detail: NOT_A_REPO });
      // A worktree whose branch git cannot read is one that git cannot read at all.
      if (branch.kind === 'failed') return Promise.resolve({ kind: 'failed', detail: branch.detail });
      return Promise.resolve({ kind: 'read', branch, defaultBranch: 'main', behindDefault: 0, behindRemote: 0, unpushed: 0, localOnly: false, localChanges: 0, shallow: false });
    },
  };
}
