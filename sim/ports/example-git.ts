// The example workspace as a GitPort: the worktrees of the sandbox, each on its branch.

import type { GitPort } from '../../src/core/ports.ts';
import { EXAMPLE_WORKTREES } from './example-worktrees.ts';
import { createMemoryGit } from './memory-git.ts';

/** The example worktrees, as if the workspace root were `workspaceRoot`. */
export function createExampleGit(workspaceRoot: string): GitPort {
  const root = workspaceRoot.replace(/\/+$/, '');
  return createMemoryGit(Object.fromEntries(EXAMPLE_WORKTREES.map(({ path, branch }) => [`${root}/${path}`, branch])));
}
