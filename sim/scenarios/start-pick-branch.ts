// The step of the branch of the Start, open over the window: the button Start of the row 301, no worktree and no plan, was clicked, billing-api was picked in the step of the repo,
// where nothing was marked, and the remote of billing-api, to which someone pushed ACME-301-export-csv after the sandbox was made, answered. The picker `Start 301` offers that
// branch and `Create a new branch`. The user has not answered it, so the scenario stops there and nothing is created. The Story 300 is drawn open, to show the row.

import * as vscode from 'vscode';
import { START } from '../../src/core/start-subtask.ts';
import { start } from '../../src/vscode/start.ts';
import { treeRow } from '../host/snapshot.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { EXAMPLE_REFERENCES } from '../ports/example-references.ts';
import { EXAMPLE_WORKTREES } from '../ports/example-worktrees.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';

export const startPickBranch: Scenario = {
  id: 'start-pick-branch',
  title: 'Start: pick the branch',
  // The Story 300 is the third row, and it starts closed: no Sub-task of it has a worktree.
  opened: [{ view: 'ticketree.stories', path: '2' }],
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': EXAMPLE_REFERENCES.map(({ name }) => name) });
    const git = createExampleGit('/workspace', EXAMPLE_WORKTREES, { 'billing-api': ['ACME-301-export-csv'] });
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    await api.referencesWritten();
    host.answerQuickPicks('billing-api');
    void vscode.commands.executeCommand(START.command, await treeRow('ticketree.stories', '301'));
    // The step of the branch shows the branches once the remote answers.
    await host.untilQuickPick((picker) => picker.placeholder === 'Pick the branch');
  },
};
