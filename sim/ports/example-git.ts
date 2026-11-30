// The example workspace as a GitPort: the worktrees of the sandbox, each on its branch and with its status, and the Reference of the sandbox, as git reads them.

import type { GitPort } from '../../src/core/ports.ts';
import { EXAMPLE_REFERENCES } from './example-references.ts';
import { EXAMPLE_WORKTREES } from './example-worktrees.ts';
import { createMemoryGit } from './memory-git.ts';

/** The example worktrees, with the files of their last commit, and Reference, as if the workspace root were `workspaceRoot`. */
export function createExampleGit(workspaceRoot: string): GitPort {
  const root = workspaceRoot.replace(/\/+$/, '');
  return createMemoryGit(
    Object.fromEntries(EXAMPLE_WORKTREES.map(({ path, branch }) => [`${root}/${path}`, branch])),
    Object.fromEntries(EXAMPLE_REFERENCES.map(({ name, reading }) => [`${root}/${name}`, reading])),
    Object.fromEntries(EXAMPLE_WORKTREES.map(({ path, status }) => [`${root}/${path}`, status])),
    Object.fromEntries(EXAMPLE_WORKTREES.map(({ path, gitFolders }) => [`${root}/${path}`, { gitDir: `${root}/${gitFolders.gitDir}`, commonDir: `${root}/${gitFolders.commonDir}` }])),
    Object.fromEntries(EXAMPLE_WORKTREES.map(({ path, committed }) => [`${root}/${path}`, committed])),
  );
}
