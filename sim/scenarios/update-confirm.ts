// The confirmation of the Update, open over the window: the two files of ACME-101 are committed, so that it is clean and 3 commits behind main with no conflict expected, and the
// button Update of the row 101 billing-api was clicked. The modal asks Update 101 with main?, with Merges 3 commits from origin/main into ACME-101-late-fee. and No conflicts
// expected. on the lines of its detail, and the button Update. The user has not answered it, so the scenario stops there and nothing is merged.

import * as vscode from 'vscode';
import { UPDATE } from '../../src/core/update.ts';
import { start } from '../../src/vscode/start.ts';
import { treeRow } from '../host/snapshot.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { afterCommit, EXAMPLE_WORKTREES } from '../ports/example-worktrees.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';

/** The example worktrees with the two files of ACME-101 committed, as the conflict-preview scenario has them. */
const WORKTREES = EXAMPLE_WORKTREES.map((worktree) => (worktree.path.endsWith('/ACME-101/billing-api') && worktree.status.kind === 'read' ? { ...worktree, status: afterCommit(worktree.status) } : worktree));

export const updateConfirm: Scenario = {
  id: 'update-confirm',
  title: 'Update: confirm',
  // The Story 100 is the first row, and 101 billing-api is its third row, after Doc and Notes: 0/2.
  hover: [{ view: 'ticketree.stories', path: '0/2' }],
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace', WORKTREES), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    void vscode.commands.executeCommand(UPDATE.command, await treeRow('ticketree.stories', '101 billing-api'));
    // The modal opens once the click has read the worktree again.
    for (let tries = 0; tries < 200 && !host.openMessages.some((message) => message.modal); tries++) await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
