// The picker of the First run, open over the window: the sandbox with the Reference list empty, the bar of Ticketree just opened on the Reference view, and the picker
// `Choose Reference repos` with the six clones of the workspace root, in order, all checked. The user has not answered it, so the scenario stops there and nothing is saved.

import { start } from '../../src/vscode/start.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';

export const firstRunReferencePick: Scenario = {
  id: 'first-run-reference-pick',
  title: 'First run: choose the Reference repos',
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': [] });
    // The First run starts when a view of Ticketree is visible.
    host.setViewVisible('ticketree.reference', true);
    start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await host.untilQuickPick((picker) => picker.title === 'Choose Reference repos' && picker.items.length > 0);
  },
};
