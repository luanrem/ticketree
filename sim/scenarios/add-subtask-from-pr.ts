// A Sub-task just registered by the address of a pull request with the button Add existing Sub-task…: the example workspace without the folder ACME-201, the address of the
// pull request #58 typed in the box, and the example gh, which reads it. The Story 200 is open and its new row 201 web-app, no worktree, with the repo saved from the pull
// request, is selected. The simulator does not draw the box (DESIGN.md C12): the capture shows the tree after it.

import * as vscode from 'vscode';
import { ADD_EXISTING_SUBTASK } from '../../src/core/add-subtask.ts';
import { start } from '../../src/vscode/start.ts';
import { treeRow } from '../host/snapshot.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';

export const addSubtaskFromPr: Scenario = {
  id: 'add-subtask-from-pr',
  title: 'Add Sub-task from PR',
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    const disk = createExampleDisk('/workspace', {}, ['z-tickets/ACME-200/ACME-201']);
    const api = start(host.createContext(), { disk, git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    host.answerInputBoxes('https://github.example/acme/web-app/pull/58');
    await vscode.commands.executeCommand(ADD_EXISTING_SUBTASK.command, await treeRow('ticketree.stories', '200 Invoice list filters'));
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
