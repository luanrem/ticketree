// The Stories view with the example data and what git says about each worktree: 101 billing-api ↓3 ●2, 201 web-app ↓5 ↑2 and
// 202 shared-types ⇣4 from remote, the labels of 101 and 202 in the attention color, and 102 web-app with no worktree.

import { start } from '../../src/vscode/start.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';

export const worktreeStatus: Scenario = {
  id: 'worktree-status',
  title: 'Worktree status',
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace') });
    // The indicators come after the Stories folder is read, and the page draws when setup is over.
    await api.statusesRead();
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
