// The Reference view with the example data, the group up to date open and the mouse over the row of docs-site, the shallow clone: the row says `main · shallow` and shows its one
// button, cloud-download Unshallow.

import { start } from '../../src/vscode/start.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { EXAMPLE_REFERENCES } from '../ports/example-references.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';

export const referenceShallow: Scenario = {
  id: 'reference-shallow',
  title: 'Reference shallow',
  // The group up to date is the second row, after admin-tools, and docs-site is its second row, after billing-api: 1/1. The group starts closed, as it does for the user.
  opened: [{ view: 'ticketree.reference', path: '1' }],
  hover: [{ view: 'ticketree.reference', path: '1/1' }],
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': EXAMPLE_REFERENCES.map(({ name }) => name) });
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    await api.referencesWritten();
    // The page draws when setup is over.
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
