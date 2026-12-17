// The confirmation of the Commit, open over the window: ACME-101 has two files staged, and the button Commit of the row 101 billing-api was clicked and the message
// ACME-101: calculate the late fee typed in its box. The modal asks Commit 2 files in billing-api?, with the message and the two staged files, src/late-fee.test.ts and
// src/late-fee.ts, on the lines of its detail, and the button Commit. The user has not answered it, so the scenario stops there and nothing is committed. The box of the message is not drawn:
// the simulator does not draw window.showInputBox.

import * as vscode from 'vscode';
import { COMMIT } from '../../src/core/commit.ts';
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

export const commitConfirm: Scenario = {
  id: 'commit-confirm',
  title: 'Commit: confirm',
  // The Story 100 is the first row, and 101 billing-api is its third row, after Doc and Notes: 0/2.
  hover: [{ view: 'ticketree.stories', path: '0/2' }],
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    host.answerInputBoxes('ACME-101: calculate the late fee');
    void vscode.commands.executeCommand(COMMIT.command, await treeRow('ticketree.stories', '101 billing-api'));
    // The modal opens once the click has read the worktree again and the message was typed.
    for (let tries = 0; tries < 200 && !host.openMessages.some((message) => message.modal); tries++) await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
