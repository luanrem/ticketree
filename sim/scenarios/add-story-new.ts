// A Story just added with the button Add a Story…: the empty folder ACME-400 in the Stories folder, with no issue file yet. Its row 400 has no title and the
// next free color, pink, and comes between the Story 300 and Other folders.

import { start } from '../../src/vscode/start.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';

export const addStoryNew: Scenario = {
  id: 'add-story-new',
  title: 'Add a Story',
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    // A path that ends with `/` is an empty folder.
    const disk = createExampleDisk('/workspace', { '/workspace/z-tickets/ACME-400/': '' });
    const api = start(host.createContext(), { disk, git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
