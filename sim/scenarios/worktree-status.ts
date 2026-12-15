// The Stories view with the example data and what git says about each worktree: 101 billing-api ↓3 ●2, 201 web-app ↓5 · conflict in 2 files ↑2 and
// 202 shared-types ⇣4 from remote, the labels of 101 and 202 in the attention color, the one of 201 in the color of error, and 102 web-app with no worktree. A file of the
// worktree of ACME-101 is open, so that the status bar shows its indicators too.

import * as vscode from 'vscode';
import { start } from '../../src/vscode/start.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';

export const worktreeStatus: Scenario = {
  id: 'worktree-status',
  title: 'Worktree status',
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    host.openTab(new vscode.TabInputText(vscode.Uri.file('/workspace/z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts')));
    // The indicators come after the Stories folder is read, and the page draws when setup is over.
    await api.statusesRead();
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
