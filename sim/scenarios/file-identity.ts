// The tabs of three files with the example data: a file of the worktree of ACME-101 (active), one of the worktree of ACME-201
// and the spec of the Story ACME-100. The first two get the badge in the color of their Story; the third gets nothing. The status
// bar tells whose the active file is.

import * as vscode from 'vscode';
import { start } from '../../src/vscode/start.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';

const STORIES = '/workspace/z-tickets';

export const fileIdentity: Scenario = {
  id: 'file-identity',
  title: 'File identity',
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    host.openTab(new vscode.TabInputText(vscode.Uri.file(`${STORIES}/ACME-100/ACME-101/billing-api/src/late-fee.ts`)));
    host.openTab(new vscode.TabInputText(vscode.Uri.file(`${STORIES}/ACME-200/ACME-201/web-app/src/invoices/filters.tsx`)), { active: false });
    host.openTab(new vscode.TabInputText(vscode.Uri.file(`${STORIES}/ACME-100/spec.md`)), { active: false });
    // The item of the status bar follows the tab after the Stories folder is read, and the indicators come after it; the page draws when setup is over.
    await api.statusesRead();
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
