// The Stories view with the example data right after the Start of 102 web-app: web-app was picked and the new branch ACME-102-show-late-fee confirmed, git created the worktree,
// and the row turned from starting… straight to installing…, with the icon loading~spin, which the capture shows still, and no button. The install of npm ci, from the
// package-lock.json of web-app, does not end, so that the row stays in installing…. The row is open, as the Start leaves it, with the new branch below it, and the mouse is over it.

import * as vscode from 'vscode';
import type { GitPort } from '../../src/core/ports.ts';
import { START } from '../../src/core/start-subtask.ts';
import { start } from '../../src/vscode/start.ts';
import { treeRow } from '../host/snapshot.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { EXAMPLE_REFERENCES } from '../ports/example-references.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';

export const subtaskInstalling: Scenario = {
  id: 'subtask-installing',
  title: 'Installing after Start',
  // The Story 100 is the first row, and 102 web-app is its fourth row, after Doc, Notes and 101 billing-api: 0/3.
  hover: [{ view: 'ticketree.stories', path: '0/3' }],
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': EXAMPLE_REFERENCES.map(({ name }) => name) });
    const disk = createExampleDisk('/workspace');
    const example = createExampleGit('/workspace');
    // The disk gets the folder of the new worktree, as git makes it, so that the reading of the Stories folder finds it.
    const git: GitPort = {
      ...example,
      async addWorktreeOnNewBranch(clone, folder, branch, defaultBranch) {
        const result = await example.addWorktreeOnNewBranch(clone, folder, branch, defaultBranch);
        if (result.kind === 'added') await disk.writeText(`${folder}/package.json`, '');
        return result;
      },
    };
    const install = createMemoryInstall(example);
    install.hold();
    const api = start(host.createContext(), { disk, git, gh: createExampleGh(), install, claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    await api.referencesWritten();
    host.answerQuickPicks('web-app');
    host.answerInputBoxes('ACME-102-show-late-fee');
    void vscode.commands.executeCommand(START.command, await treeRow('ticketree.stories', '102 web-app'));
    // The install runs once the Stories folder is read again with the new worktree in it.
    for (let tries = 0; tries < 200 && install.runs.length === 0; tries++) await new Promise((resolve) => setTimeout(resolve, 0));
    // The row is made again after the reading, and the page draws when setup is over.
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
