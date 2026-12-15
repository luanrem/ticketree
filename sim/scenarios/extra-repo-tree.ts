// The Stories view with the example data and the extra worktree of web-app in ACME-101, next to the one of billing-api, which the state folder saves as the primary: the Story 100
// has the rows 101 billing-api, 101 web-app and 102 web-app, and the Story 200 is closed. Two tabs: late-fee.ts of the primary, with the label of the Sub-task, and invoice.tsx of the extra, active, with the
// repo after the short key. Both have the badge of the Sub-task in the color of its Story, and the status bar tells the active file is of 101 · web-app.

import * as vscode from 'vscode';
import { start } from '../../src/vscode/start.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { EXAMPLE_WORKTREES, EXTRA_WORKTREE_101 } from '../ports/example-worktrees.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';

const ROOT = '/workspace';
const EXTRA = `${ROOT}/${EXTRA_WORKTREE_101.path}`;

export const extraRepoTree: Scenario = {
  id: 'extra-repo-tree',
  title: 'Extra repo tree',
  // The Story 200 starts open and is drawn closed, so that the views below fit in the page.
  opened: [{ view: 'ticketree.stories', path: '1' }],
  async setup() {
    host.setWorkspaceFolders([ROOT]);
    const disk = createExampleDisk(ROOT, {
      [`${EXTRA}/${EXTRA_WORKTREE_101.file}`]: '',
      [`${ROOT}/z-tickets/.ticketree/primary-repos.json`]: '{"version": 1, "subtasks": {"ACME-101": "billing-api"}}\n',
    });
    const git = createExampleGit(ROOT, [...EXAMPLE_WORKTREES, EXTRA_WORKTREE_101]);
    const api = start(host.createContext(), { disk, git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    host.openTab(new vscode.TabInputText(vscode.Uri.file(`${ROOT}/z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts`)), { active: false });
    host.openTab(new vscode.TabInputText(vscode.Uri.file(`${EXTRA}/${EXTRA_WORKTREE_101.file}`)));
    // The item of the status bar follows the tab after the Stories folder is read, and the indicators come after it; the page draws when setup is over.
    await api.statusesRead();
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
