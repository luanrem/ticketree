// The Stories view with the example data, the Story 200 open and the mouse over the row 202 shared-types while its Pull runs: the row says `pulling…`, with the icon loading~spin, which the
// capture shows still, and has no button, neither Pull nor Sync this repo. The git of the scenario does not end the Pull, as the one of `sync-progress` does not end the fetch.

import * as vscode from 'vscode';
import type { GitPort } from '../../src/core/ports.ts';
import { PULL } from '../../src/core/pull.ts';
import { start } from '../../src/vscode/start.ts';
import { treeRow } from '../host/snapshot.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';

export const pullRunning: Scenario = {
  id: 'pull-running',
  title: 'Pull running',
  // The Story 200 is the second row, and 202 shared-types is its fourth row, after Doc, Notes and 201 web-app: 1/3.
  hover: [{ view: 'ticketree.stories', path: '1/3' }],
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    const example = createExampleGit('/workspace');
    let started!: () => void;
    const reached = new Promise<void>((resolve) => (started = resolve));
    // The Pull never ends, so that the row stays in `pulling…`.
    const git: GitPort = {
      ...example,
      pull() {
        started();
        return new Promise(() => undefined);
      },
    };
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    const row = await treeRow('ticketree.stories', '202 shared-types');
    void vscode.commands.executeCommand(PULL.command, row);
    await reached;
    // The row is made again after the click, and the page draws when setup is over.
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
