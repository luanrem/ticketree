// The status bar with the example data, out of a round: the fetch item on the right says `fetched 4 min ago`, the last fetch of every repo; and on the left a file of the
// worktree of ACME-101 is open, so that the whole status bar is drawn.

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

const MINUTE = 60 * 1000;

export const statusBarFetched: Scenario = {
  id: 'status-bar-fetched',
  title: 'Status bar, last fetch',
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': EXAMPLE_REFERENCES.map(({ name }) => name) });
    const clock = createManualClock();
    // Every repo was fetched four minutes ago, by whoever: the time is read from the repo, and the clock of the page stands still.
    const git = { ...createExampleGit('/workspace'), readLastFetch: () => Promise.resolve({ kind: 'fetched' as const, time: clock.now() - 4 * MINUTE }) };
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock });
    host.openTab(new vscode.TabInputText(vscode.Uri.file('/workspace/z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts')));
    await api.statusesRead();
    await api.referencesWritten();
    // The first reading of the last fetch; the page draws when setup is over.
    await clock.advance(0);
  },
};
