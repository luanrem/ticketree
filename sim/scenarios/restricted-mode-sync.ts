// The Ticketree in a workspace that is not trusted yet (Restricted Mode), just after a click on the button sync, Sync all repos, of the title of the Stories view:
// the three views keep the text of Restricted Mode, the title of the Stories shows only the sync, and the blue notice `Ticketree is off in Restricted Mode.`
// with the button `Manage Workspace Trust` is open. Nothing is read, run or written.

import * as vscode from 'vscode';
import { SYNC_ALL } from '../../src/core/sync-repos.ts';
import { start } from '../../src/vscode/start.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';

export const restrictedModeSync: Scenario = {
  id: 'restricted-mode-sync',
  title: 'Restricted Mode, Sync clicked',
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    host.setWorkspaceTrusted(false);
    start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    // Not awaited: the command ends only when the notice is answered, and the capture shows it open.
    void vscode.commands.executeCommand(SYNC_ALL.command);
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
