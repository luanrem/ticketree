// The Stories view with the example data: three Stories with their Sub-tasks and branches and, at the end, Other folders, closed.

import { start } from '../../src/vscode/start.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';

export const storiesBasic: Scenario = {
  id: 'stories-basic',
  title: 'Stories',
  setup() {
    host.setWorkspaceFolders(['/workspace']);
    start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace') });
  },
};
