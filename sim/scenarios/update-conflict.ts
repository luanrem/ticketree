// The Stories view with the example data while a merge of main stops in conflict in the worktree of ACME-201, with the Story 200 open and the mouse over the row 201 web-app:
// merging · conflict in 2 files ↑2, in the color of error, with the button Abort update in view, and only its two files in conflict below its branch, its pull request and its plan,
// and not the file main brought.

import { start } from '../../src/vscode/start.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { EXAMPLE_WORKTREES, mergingInConflict } from '../ports/example-worktrees.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';

/** The example worktrees with the merge of ACME-201 stopped in conflict. */
const WORKTREES = EXAMPLE_WORKTREES.map((worktree) =>
  worktree.path.endsWith('/ACME-201/web-app') && worktree.status.kind === 'read' ? { ...worktree, status: mergingInConflict(worktree.status) } : worktree,
);

export const updateConflict: Scenario = {
  id: 'update-conflict',
  title: 'Update in conflict',
  // The Story 200 is the second row, and 201 web-app is its third row, after Doc and Notes: 1/2.
  hover: [{ view: 'ticketree.stories', path: '1/2' }],
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace', WORKTREES), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    // The indicators come after the Stories folder is read, and the page draws when setup is over.
    await api.statusesRead();
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
