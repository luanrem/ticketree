// The picker of Update… of the Story 100, open over the window and empty: the only worktree behind main, ACME-101, has two files staged, so it stays out of the list and the help text
// counts it, Nothing to update · 1 not available (local changes). The user has not answered it, so the scenario stops there.

import * as vscode from 'vscode';
import { UPDATE_STORY } from '../../src/core/update-picker.ts';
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

export const updatePickerEmpty: Scenario = {
  id: 'update-picker-empty',
  title: 'Update…: nothing to update',
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    void vscode.commands.executeCommand(UPDATE_STORY.command, await treeRow('ticketree.stories', '100 Late fees on invoices'));
    // The help text changes once the picker has read the worktrees again.
    await host.untilQuickPick((picker) => picker.title === 'Update 100 with the default branch' && !picker.busy && picker.placeholder?.startsWith('Nothing to update') === true);
  },
};
