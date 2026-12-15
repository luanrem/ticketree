// The Stories view with the example data and the changed files of the worktree of ACME-101, open under its branch: src/late-fee.test.ts and
// src/late-fee.ts, each with the badge 01 and the blue of its Story, and the mouse over src/late-fee.ts, which shows its button Open diff. The git letter of
// each row is VS Code's own, and the page does not draw it.

import { start } from '../../src/vscode/start.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';

export const changedFiles: Scenario = {
  id: 'changed-files',
  title: 'Changed files',
  // ACME-101 is the first Sub-task of the first Story, after its rows Doc and Notes: its rows are 0/2/0 (the branch), 0/2/1 (the pull request), 0/2/2 (the plan), 0/2/3
  // (src/late-fee.test.ts) and 0/2/4 (src/late-fee.ts).
  hover: [{ view: 'ticketree.stories', path: '0/2/4' }],
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    // The files come with the status of the worktree, after the Stories folder is read; the page draws when setup is over.
    await api.statusesRead();
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
