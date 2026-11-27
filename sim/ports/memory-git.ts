// A GitPort that lives in memory, for tests of the core and for the simulator.

import type { BranchReading, GitPort } from '../../src/core/ports.ts';

function normalize(path: string): string {
  return path.replace(/\/+$/, '');
}

/** `worktrees` maps the folder of each worktree to what git says about its branch. No other folder is a worktree. */
export function createMemoryGit(worktrees: Record<string, BranchReading>): GitPort {
  const known = new Map(Object.entries(worktrees).map(([path, branch]) => [normalize(path), branch]));
  return {
    isWorktreeRoot: (path) => Promise.resolve({ root: known.has(normalize(path)) }),
    currentBranch: (path) =>
      Promise.resolve(known.get(normalize(path)) ?? { kind: 'failed', detail: 'fatal: not a git repository (or any of the parent directories): .git' }),
  };
}
