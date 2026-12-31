// A Story with a typed title, which no issue file gives it: the empty folder ACME-400 in the Stories folder, and `titles.json` in the state folder with `Late fee rules` for its key.
// Its row reads `400 Late fee rules`, in pink, between the Story 300 and Other folders, and its tooltip is only `ACME-400 Late fee rules`.

import { start } from '../../src/vscode/start.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';

export const setTitleStory: Scenario = {
  id: 'set-title-story',
  title: 'Set title: the Story with a typed title',
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    // A path that ends with `/` is an empty folder.
    const disk = createExampleDisk('/workspace', {
      '/workspace/z-tickets/ACME-400/': '',
      '/workspace/z-tickets/.ticketree/titles.json': `${JSON.stringify({ version: 1, titles: { 'ACME-400': 'Late fee rules' } }, null, 2)}\n`,
    });
    const api = start(host.createContext(), { disk, git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
