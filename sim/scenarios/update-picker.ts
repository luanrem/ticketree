// The picker of Update… of the Story 200, open over the window: the worktree of ACME-202 is put 2 commits behind main, only here, with no conflict, so that the list has the two kinds
// of item. 201 web-app is ↓5 · conflict in 2 files and not checked, and 202 shared-types is ↓2 · no conflicts and checked. The user has not answered it, so the scenario stops there and
// nothing is merged.

import * as vscode from 'vscode';
import { UPDATE_STORY } from '../../src/core/update-picker.ts';
import { start } from '../../src/vscode/start.ts';
import { treeRow } from '../host/snapshot.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { EXAMPLE_WORKTREES } from '../ports/example-worktrees.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';

/** The example worktrees with the one of ACME-202 2 commits behind main: its preview is clean in the example. */
const WORKTREES = EXAMPLE_WORKTREES.map((worktree) => (worktree.path.endsWith('/ACME-202/shared-types') && worktree.status.kind === 'read' ? { ...worktree, status: { ...worktree.status, behindDefault: 2 } } : worktree));

export const updatePicker: Scenario = {
  id: 'update-picker',
  title: 'Update…: pick the worktrees',
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace', WORKTREES), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    void vscode.commands.executeCommand(UPDATE_STORY.command, await treeRow('ticketree.stories', '200 Invoice list filters'));
    // The items come once the picker has read the worktrees again.
    await host.untilQuickPick((picker) => picker.title === 'Update 200 with the default branch' && !picker.busy && picker.items.length > 0);
  },
};
