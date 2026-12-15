// The Stories view with the example data, the Story 200 open and the mouse over the row 202 shared-types ⇣4 from remote, which shows its two buttons: Pull and Sync this repo. The
// worktree of ACME-202 is 4 commits behind its own branch on the remote, which is when the Pull applies; the row of 201 web-app, with no ⇣, has only Sync this repo.

import { start } from '../../src/vscode/start.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';

export const pullAvailable: Scenario = {
  id: 'pull-available',
  title: 'Pull available',
  // The Story 200 is the second row, and 202 shared-types is its fourth row, after Doc, Notes and 201 web-app: 1/3.
  hover: [{ view: 'ticketree.stories', path: '1/3' }],
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    // The indicators come after the Stories folder is read, and the page draws when setup is over.
    await api.statusesRead();
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
