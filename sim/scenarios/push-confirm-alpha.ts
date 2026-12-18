// The confirmation of the Push with the alpha warning, open over the window: ACME-201 has 2 commits the remote does not have, and the last commit of its worktree holds a package.json
// whose version is 1.4.0-alpha.2, which only this scenario puts there. The button Push of the row 201 web-app was clicked. The modal asks Push ACME-201-invoice-filters to origin?, with
// 2 commits not on the remote yet. and Version 1.4.0-alpha.2 contains "alpha": this push may publish a package. on the lines of its detail, and the button Push. The user has not
// answered it, so the scenario stops there and nothing is pushed.

import * as vscode from 'vscode';
import { PUSH } from '../../src/core/push.ts';
import { start } from '../../src/vscode/start.ts';
import { treeRow } from '../host/snapshot.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { EXAMPLE_WORKTREES } from '../ports/example-worktrees.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';

/** The example worktrees, with a package.json at version 1.4.0-alpha.2 in the last commit of the worktree of ACME-201. */
const WITH_ALPHA = EXAMPLE_WORKTREES.map((worktree) =>
  worktree.path.endsWith('ACME-201/web-app') ? { ...worktree, committed: { ...worktree.committed, 'package.json': '{\n  "name": "web-app",\n  "version": "1.4.0-alpha.2",\n  "private": true\n}\n' } } : worktree,
);

export const pushConfirmAlpha: Scenario = {
  id: 'push-confirm-alpha',
  title: 'Push: alpha warning',
  // The Story 200 is the second row, and 201 web-app is its third row, after Doc and Notes: 1/2.
  hover: [{ view: 'ticketree.stories', path: '1/2' }],
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace', WITH_ALPHA), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    void vscode.commands.executeCommand(PUSH.command, await treeRow('ticketree.stories', '201 web-app'));
    // The modal opens once the click has read the worktree again.
    for (let tries = 0; tries < 200 && !host.openMessages.some((message) => message.modal); tries++) await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
