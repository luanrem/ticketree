// The Stories view and the Reference view with the example data: the six Reference of the sandbox, with admin-tools in alert at the
// top and the group up to date, open, below it. Two tabs of src/late-fee.ts side by side: the one of the Reference billing-api,
// which is locked and has no color and no badge, and the one of the worktree of ACME-101, with its badge in the color of its Story.
// The tab of the Reference is the active one, so the file item of the status bar says `$(lock) REF · billing-api · main · read-only`.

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

export const referenceBasic: Scenario = {
  id: 'reference-basic',
  title: 'Reference',
  // The group starts closed, as it does for the user; the capture shows it as the user would after opening it.
  opened: [{ view: 'ticketree.reference', path: '1' }],
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': EXAMPLE_REFERENCES.map(({ name }) => name) });
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    host.openTab(new vscode.TabInputText(vscode.Uri.file('/workspace/billing-api/src/late-fee.ts')));
    host.openTab(new vscode.TabInputText(vscode.Uri.file('/workspace/z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts')), { active: false });
    // The tab labels and the locks come from the entries the extension writes after its first readings, and the status bar item from the
    // reading of the Reference: wait for them. The page draws when setup is over.
    await api.statusesRead();
    await api.referencesWritten();
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
