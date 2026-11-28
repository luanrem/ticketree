// The tabs of three files with the example data: a file of the worktree of ACME-101 (active), one of the worktree of ACME-201
// and the spec of the Story ACME-100. The first two get the badge in the color of their Story; the third gets nothing.

import { start } from '../../src/vscode/start.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';

const STORIES = '/workspace/z-tickets';

export const fileIdentity: Scenario = {
  id: 'file-identity',
  title: 'File identity',
  setup() {
    host.setWorkspaceFolders(['/workspace']);
    start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace') });
    host.setOpenEditors([
      { path: `${STORIES}/ACME-100/ACME-101/billing-api/src/late-fee.ts`, active: true },
      { path: `${STORIES}/ACME-200/ACME-201/web-app/src/invoices/filters.tsx`, active: false },
      { path: `${STORIES}/ACME-100/spec.md`, active: false },
    ]);
  },
};
