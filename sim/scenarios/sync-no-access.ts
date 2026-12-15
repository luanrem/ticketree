// The Reference view after a Sync of the six repos with the example data: the fetch of legacy-reports failed, because its remote is gone from the sandbox, so the
// summary says `4 up to date, 2 need action` and the alerts at the top are admin-tools (on a Sub-task branch) and legacy-reports (no access). The group up to date is
// drawn open, below them. No message was shown for the failure. The row of legacy-reports is drawn as if the mouse were over it, which shows its button "Diagnose".

import * as vscode from 'vscode';
import { SYNC_ALL } from '../../src/core/sync-repos.ts';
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

export const syncNoAccess: Scenario = {
  id: 'sync-no-access',
  title: 'Sync with no access',
  // The group starts closed, as it does for the user; the capture shows it as the user would after opening it. It comes after the two alerts.
  opened: [{ view: 'ticketree.reference', path: '2' }],
  hover: [{ view: 'ticketree.reference', path: '1' }],
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': EXAMPLE_REFERENCES.map(({ name }) => name) });
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    await api.referencesWritten();
    // The Sync of everything runs to its end: the queue is empty, the bars of progress are gone and the fetch item shows fetched just now.
    await vscode.commands.executeCommand(SYNC_ALL.command);
    await api.referencesWritten();
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
