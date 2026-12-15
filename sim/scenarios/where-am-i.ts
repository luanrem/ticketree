// The Where am I view with the example data and src/late-fee.ts of the worktree of ACME-101 in the active tab, with the Reference of the sandbox:
// the file as the first row, `src/late-fee.ts  in billing-api`, and inside it the copy of ACME-101 (`this tab · differs from REF`) and the Reference
// (`main · up to date`). The row of the file has the badge 01 and the blue of its Story, as the page draws the decoration of a row that points to a file.
// The mouse is over the copy of 101, which shows its buttons, `[Open] [Compare]`, as the sketch of the sidebar draws them.

import * as vscode from 'vscode';
import { start } from '../../src/vscode/start.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { EXAMPLE_REFERENCES } from '../ports/example-references.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';

export const whereAmI: Scenario = {
  id: 'where-am-i',
  title: 'Where am I',
  hover: [{ view: 'ticketree.whereAmI', path: '0/0' }],
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': EXAMPLE_REFERENCES.map(({ name }) => name) });
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    host.openTab(new vscode.TabInputText(vscode.Uri.file('/workspace/z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts')));
    // The copies come after the Stories folder and the Reference are read; the page draws when setup is over.
    await api.statusesRead();
    await api.referencesWritten();
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
