// The box of the name of the Start of the Sub-task 303, registered by its key, in billing-api, open over the window: the remote of billing-api, to which someone pushed
// export-totals after the sandbox was made (a branch with no key in its name, only in this scenario), has the branch the user typed in the box, and the box says under it,
// as information, that the Enter starts on it. The user has not pressed Enter, so the scenario stops there and nothing is created. The Story 300 is drawn open, to show the row.

import * as vscode from 'vscode';
import { START } from '../../src/core/start-subtask.ts';
import { start } from '../../src/vscode/start.ts';
import { treeRow } from '../host/snapshot.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { EXAMPLE_REFERENCES } from '../ports/example-references.ts';
import { EXAMPLE_WORKTREES } from '../ports/example-worktrees.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';

export const startNameRemoteBranch: Scenario = {
  id: 'start-name-remote-branch',
  title: 'Start: name of a branch of the remote',
  // The Story 300 is the third row, and it starts closed: no Sub-task of it has a worktree.
  opened: [{ view: 'ticketree.stories', path: '2' }],
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': EXAMPLE_REFERENCES.map(({ name }) => name) });
    // The Sub-task 303 is not in the example workspace: its folder, with its issue file, is what registering it by its key makes.
    const disk = createExampleDisk('/workspace', { '/workspace/z-tickets/ACME-300/ACME-303/ACME-303.md': '# [billing-api] Export totals\n' });
    const git = createExampleGit('/workspace', EXAMPLE_WORKTREES, { 'billing-api': ['export-totals'] });
    const api = start(host.createContext(), { disk, git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    await api.referencesWritten();
    host.answerQuickPicks('billing-api');
    void vscode.commands.executeCommand(START.command, await treeRow('ticketree.stories', '303'));
    // No branch of the remote has the key ACME-303, so the step of the branch closes and the box of the name opens.
    const box = await host.untilInputBox((candidate) => candidate.title === 'Start 303');
    await host.typeInInputBox(box, 'export-totals');
  },
};
