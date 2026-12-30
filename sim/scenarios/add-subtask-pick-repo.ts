// The picker of the repo of `Add existing Sub-task…` open over the window: the name of a branch, `export-totals`, was typed in the box of the Story 300, and the picker
// `Add existing Sub-task to 300` lists the six repos of the Reference list, in order, with none marked. The user has not answered it, so the scenario stops there and nothing is
// created. The simulator does not draw the box (DESIGN.md C12), so the capture shows the picker over the tree as it was.

import * as vscode from 'vscode';
import { ADD_EXISTING_SUBTASK } from '../../src/core/add-subtask.ts';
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

export const addSubtaskPickRepo: Scenario = {
  id: 'add-subtask-pick-repo',
  title: 'Add Sub-task: pick the repo of a branch',
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': EXAMPLE_REFERENCES.map(({ name }) => name) });
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    host.answerInputBoxes('export-totals');
    void vscode.commands.executeCommand(ADD_EXISTING_SUBTASK.command, await treeRow('ticketree.stories', '300 Export invoices to CSV'));
    await host.untilQuickPick((picker) => picker.items.length > 0);
  },
};
