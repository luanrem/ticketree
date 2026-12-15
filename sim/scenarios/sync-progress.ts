// The Sync of the six repos with the example data, stopped in the middle: the first repo was fetched and the second is being fetched, with no end.
// The views Stories and Reference have the bar of progress, which the capture shows still, and the fetch item of the status bar says `$(sync~spin) Syncing 2 of 6`.

import * as vscode from 'vscode';
import type { GitPort } from '../../src/core/ports.ts';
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

export const syncProgress: Scenario = {
  id: 'sync-progress',
  title: 'Sync progress',
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': EXAMPLE_REFERENCES.map(({ name }) => name) });
    const example = createExampleGit('/workspace');
    let fetches = 0;
    let secondStarted!: () => void;
    const reached = new Promise<void>((resolve) => (secondStarted = resolve));
    // The second fetch never ends, so that the round stays at 2 of 6.
    const git: GitPort = {
      ...example,
      fetch(folder) {
        if (++fetches < 2) return example.fetch(folder);
        secondStarted();
        return new Promise(() => undefined);
      },
    };
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    await api.referencesWritten();
    void vscode.commands.executeCommand(SYNC_ALL.command);
    await reached;
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
