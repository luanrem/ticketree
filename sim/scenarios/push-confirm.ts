// The confirmation of the Push, open over the window: ACME-201 has 2 commits the remote does not have, and the button Push of the row 201 web-app was clicked. The modal asks
// Push ACME-201-invoice-filters to origin?, with 2 commits not on the remote yet. on the line of its detail, and the button Push. The user has not answered it, so the scenario stops
// there and nothing is pushed.

import * as vscode from 'vscode';
import { PUSH } from '../../src/core/push.ts';
import { start } from '../../src/vscode/start.ts';
import { treeRow } from '../host/snapshot.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';

export const pushConfirm: Scenario = {
  id: 'push-confirm',
  title: 'Push: confirm',
  // The Story 200 is the second row, and 201 web-app is its third row, after Doc and Notes: 1/2.
  hover: [{ view: 'ticketree.stories', path: '1/2' }],
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    void vscode.commands.executeCommand(PUSH.command, await treeRow('ticketree.stories', '201 web-app'));
    // The modal opens once the click has read the worktree again.
    for (let tries = 0; tries < 200 && !host.openMessages.some((message) => message.modal); tries++) await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
