// The example workspace as a GitPort: the worktrees of the sandbox, each on its branch and with its status, and the Reference of the sandbox, as git reads them.

import type { GitPort } from '../../src/core/ports.ts';
import { EXAMPLE_REFERENCES } from './example-references.ts';
import { EXAMPLE_WORKTREES, type ExampleWorktree } from './example-worktrees.ts';
import { createMemoryGit } from './memory-git.ts';

/** What git says when it fetches `legacy-reports`, whose remote is gone from the sandbox. */
const MISSING_REMOTE = "fatal: '/sandbox/remotes/missing.git' does not appear to be a git repository";

/** The example worktrees, with the files of their last commit, and Reference, as if the workspace root were `workspaceRoot`. A test that needs a worktree that git reads another way gives the list with it changed. */
export function createExampleGit(workspaceRoot: string, worktrees: readonly ExampleWorktree[] = EXAMPLE_WORKTREES): GitPort {
  const root = workspaceRoot.replace(/\/+$/, '');
  return createMemoryGit(
    Object.fromEntries(worktrees.map(({ path, branch }) => [`${root}/${path}`, branch])),
    Object.fromEntries(EXAMPLE_REFERENCES.map(({ name, reading }) => [`${root}/${name}`, reading])),
    Object.fromEntries(worktrees.map(({ path, status }) => [`${root}/${path}`, status])),
    Object.fromEntries(worktrees.map(({ path, gitFolders }) => [`${root}/${path}`, { gitDir: `${root}/${gitFolders.gitDir}`, commonDir: `${root}/${gitFolders.commonDir}` }])),
    Object.fromEntries(worktrees.map(({ path, committed }) => [`${root}/${path}`, committed])),
    { [`${root}/legacy-reports`]: { kind: 'failed', detail: MISSING_REMOTE, output: `${MISSING_REMOTE}\nfatal: Could not read from remote repository.` } },
    {},
    Object.fromEntries(worktrees.map(({ path, preview }) => [`${root}/${path}`, preview])),
  );
}
