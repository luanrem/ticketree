// The Stories view and the Reference view with the example data: the six Reference of the sandbox, with admin-tools in alert at the
// top and the group up to date, open, below it.

import { start } from '../../src/vscode/start.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { EXAMPLE_REFERENCES } from '../ports/example-references.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';

export const referenceBasic: Scenario = {
  id: 'reference-basic',
  title: 'Reference',
  // The group starts closed, as it does for the user; the capture shows it as the user would after opening it.
  opened: [{ view: 'ticketree.reference', path: '1' }],
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': EXAMPLE_REFERENCES.map(({ name }) => name) });
    start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace') });
    // The Reference are read when the extension starts; the page draws when setup is over.
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
