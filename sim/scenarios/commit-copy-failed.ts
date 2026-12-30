// The error of the Copy command, over the Stories view: ACME-101 has two files staged, and the button Copy command of the row 101 billing-api was clicked with the clipboard refusing the
// text (`The clipboard is locked.`). The error notice says Could not copy the commit command., with the button Show output, and nothing says Commit command copied.; the output channel
// has the first line of the error.

import * as vscode from 'vscode';
import { COPY_COMMIT_COMMAND } from '../../src/core/commit.ts';
import { start } from '../../src/vscode/start.ts';
import { treeRow } from '../host/snapshot.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';

export const commitCopyFailed: Scenario = {
  id: 'commit-copy-failed',
  title: 'Commit: copy failed',
  // The Story 100 is the first row, and 101 billing-api is its third row, after Doc and Notes: 0/2.
  hover: [{ view: 'ticketree.stories', path: '0/2' }],
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    host.failClipboard('The clipboard is locked.');
    await vscode.commands.executeCommand(COPY_COMMIT_COMMAND.command, await treeRow('ticketree.stories', '101 billing-api'));
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
