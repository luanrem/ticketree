// The Stories view with the example data, with the folder that Husky generates taken out of the worktree of ACME-101, and the mouse over its row 101 billing-api ↓3 ●2 hooks missing,
// which shows its four buttons: Install, Commit, Copy command and Sync this repo. The repo of billing-api has hooks of Husky and yarn.lock, so the Install applies; the row of 201 web-app, whose hooks are
// installed, has Update, Push and Sync this repo, as the test of the scenario checks.

import { start } from '../../src/vscode/start.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { EXAMPLE_WORKTREES } from '../ports/example-worktrees.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';

/** The example worktrees, with no generated folder of the hooks in the worktree of ACME-101. */
const WITHOUT_GENERATED = EXAMPLE_WORKTREES.map((worktree) =>
  worktree.path.endsWith('ACME-101/billing-api') && worktree.status.kind === 'read' ? { ...worktree, status: { ...worktree.status, huskyGenerated: false } } : worktree,
);

export const subtaskHooksMissing: Scenario = {
  id: 'subtask-hooks-missing',
  title: 'Hooks missing',
  // The Story 100 is the first row, and 101 billing-api is its third row, after Doc and Notes: 0/2.
  hover: [{ view: 'ticketree.stories', path: '0/2' }],
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    const git = createExampleGit('/workspace', WITHOUT_GENERATED);
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git, gh: createExampleGh(), install: createMemoryInstall(git), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    // The indicators come after the Stories folder is read, and the page draws when setup is over.
    await api.statusesRead();
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
