// The Reference view with the example data, the group up to date open and the Unshallow of docs-site running: its row says `unshallowing…`, with the icon loading~spin, which the
// capture shows still, and has no button. The git of the scenario does not end the Unshallow, as the one of `pull-running` does not end the Pull.

import * as vscode from 'vscode';
import type { GitPort } from '../../src/core/ports.ts';
import { UNSHALLOW } from '../../src/core/unshallow.ts';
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

export const unshallowRunning: Scenario = {
  id: 'unshallow-running',
  title: 'Unshallow running',
  // The group up to date is the second row, after admin-tools; it starts closed, as it does for the user.
  opened: [{ view: 'ticketree.reference', path: '1' }],
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': EXAMPLE_REFERENCES.map(({ name }) => name) });
    const example = createExampleGit('/workspace');
    let started!: () => void;
    const reached = new Promise<void>((resolve) => (started = resolve));
    // The Unshallow never ends, so that the row stays in `unshallowing…`.
    const git: GitPort = {
      ...example,
      unshallow() {
        started();
        return new Promise(() => undefined);
      },
    };
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    await api.referencesWritten();
    void vscode.commands.executeCommand(UNSHALLOW.command, await treeRow('ticketree.reference', 'docs-site'));
    await reached;
    // The row is made again after the click, and the page draws when setup is over.
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
