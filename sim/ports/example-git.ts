// The example workspace as a GitPort: the worktrees of the sandbox, each on its branch and with its status, and the Reference of the sandbox, as git reads them.

import { EXAMPLE_REFERENCES } from './example-references.ts';
import { EXAMPLE_WORKTREES, type ExampleWorktree } from './example-worktrees.ts';
import { createMemoryGit, type MemoryGit } from './memory-git.ts';

/** What git says when it fetches `legacy-reports`, whose remote is gone from the sandbox. The fetch ran with the token of the environment, as it does with the setting off. */
const MISSING_REMOTE = "fatal: '/sandbox/remotes/missing.git' does not appear to be a git repository";

/** The branches of the remote of each Reference of the sandbox: the default, and the branch each worktree pushed. `legacy-reports` has no remote. */
const EXAMPLE_REMOTES: Record<string, string[]> = {
  'admin-tools': ['master'],
  'billing-api': ['main', 'ACME-101-late-fee'],
  'docs-site': ['main'],
  'shared-types': ['main', 'ACME-202-filter-types'],
  'web-app': ['main', 'ACME-201-invoice-filters'],
};

/**
 * The example worktrees, with the files of their last commit, and Reference, as if the workspace root were `workspaceRoot`. A test that needs a worktree that git reads another way
 * gives the list with it changed. `pushed` maps the name of a Reference to the branches someone else pushed to its remote after the sandbox was made, such as `ACME-301-export-csv`.
 */
export function createExampleGit(workspaceRoot: string, worktrees: readonly ExampleWorktree[] = EXAMPLE_WORKTREES, pushed: Record<string, string[]> = {}): MemoryGit {
  const root = workspaceRoot.replace(/\/+$/, '');
  return createMemoryGit(
    Object.fromEntries(worktrees.map(({ path, branch }) => [`${root}/${path}`, branch])),
    Object.fromEntries(EXAMPLE_REFERENCES.map(({ name, reading }) => [`${root}/${name}`, reading])),
    Object.fromEntries(worktrees.map(({ path, status }) => [`${root}/${path}`, status])),
    Object.fromEntries(worktrees.map(({ path, gitFolders }) => [`${root}/${path}`, { gitDir: `${root}/${gitFolders.gitDir}`, commonDir: `${root}/${gitFolders.commonDir}` }])),
    Object.fromEntries(worktrees.map(({ path, committed }) => [`${root}/${path}`, committed])),
    { [`${root}/legacy-reports`]: { kind: 'failed', detail: MISSING_REMOTE, output: `${MISSING_REMOTE}\nfatal: Could not read from remote repository.`, credential: 'environmentToken' } },
    {},
    Object.fromEntries(worktrees.map(({ path, preview }) => [`${root}/${path}`, preview])),
    Object.fromEntries(Object.entries(EXAMPLE_REMOTES).map(([name, branches]) => [`${root}/${name}`, [...branches, ...(pushed[name] ?? [])]])),
    Object.fromEntries(worktrees.map(({ path, ignored }) => [`${root}/${path}`, ignored ?? []])),
  );
}
