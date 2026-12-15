// The three views of Ticketree in a workspace that is not trusted yet (Restricted Mode): each shows `Ticketree is off in Restricted Mode.` and,
// below it, the button `Manage Workspace Trust`. The extension is started as VS Code starts it, and it registers nothing until the trust is granted.

import { start } from '../../src/vscode/start.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';

export const restrictedMode: Scenario = {
  id: 'restricted-mode',
  title: 'Restricted Mode',
  setup() {
    host.setWorkspaceFolders(['/workspace']);
    host.setWorkspaceTrusted(false);
    start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  },
};
