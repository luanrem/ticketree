// The Stories view with the example data: three Stories with their Sub-tasks, the indicators of their worktrees and their branches and, at the end, Other folders, closed.
// The mouse is over the Sub-task 101, which shows its button Sync this repo.

import { start } from '../../src/vscode/start.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';

export const storiesBasic: Scenario = {
  id: 'stories-basic',
  title: 'Stories',
  // The button of a Sub-task with a worktree shows with the mouse over the row.
  hover: [{ view: 'ticketree.stories', path: '0/0' }],
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace') });
    // The indicators of the worktrees come after the Stories folder is read; the page draws when setup is over.
    await api.statusesRead();
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
