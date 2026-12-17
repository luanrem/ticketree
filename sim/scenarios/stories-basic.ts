// The Stories view with the example data: three Stories with their Sub-tasks, the indicators of their worktrees and their branches and, at the end, Other folders, closed.
// The mouse is over the Story 100 and the Sub-tasks 101 and 102, which show their buttons Sync this Story, Commit, Copy command and Sync this repo, and Start.

import { start } from '../../src/vscode/start.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';

export const storiesBasic: Scenario = {
  id: 'stories-basic',
  title: 'Stories',
  // The buttons of a row show with the mouse over it.
  hover: [
    { view: 'ticketree.stories', path: '0' },
    // 101 billing-api comes after the rows Doc and Notes of the Story 100.
    { view: 'ticketree.stories', path: '0/2' },
    // 102 web-app, with no worktree, has the button Start.
    { view: 'ticketree.stories', path: '0/3' },
  ],
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    // The indicators of the worktrees come after the Stories folder is read; the page draws when setup is over.
    await api.statusesRead();
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
