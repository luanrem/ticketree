// The step of the repo of the Start, open over the window: the button Start of the row 102 web-app, no worktree, was clicked, and the picker `Start 102` lists the six repos of the
// sandbox, in order, with `shallow` next to docs-site and web-app, the repo of the row, marked. The user has not answered it, so the scenario stops there and nothing is created.

import * as vscode from 'vscode';
import { START } from '../../src/core/start-subtask.ts';
import { start } from '../../src/vscode/start.ts';
import { treeRow } from '../host/snapshot.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { EXAMPLE_REFERENCES } from '../ports/example-references.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';

export const startPickRepo: Scenario = {
  id: 'start-pick-repo',
  title: 'Start: pick the repo',
  // The Story 100 is the first row, and 102 web-app is its fifth row, after Doc, Notes and 101 billing-api: 0/3.
  hover: [{ view: 'ticketree.stories', path: '0/3' }],
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': EXAMPLE_REFERENCES.map(({ name }) => name) });
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    await api.referencesWritten();
    void vscode.commands.executeCommand(START.command, await treeRow('ticketree.stories', '102 web-app'));
    // The step of the repo opens once the Reference is read.
    await host.untilQuickPick((picker) => picker.items.length > 0);
  },
};
