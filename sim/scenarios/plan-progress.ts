// The row Plan in its three states: 101 under way (0 of 4 done · next 01), 102 open, with its plan ticket 01 done and its 02 waiting
// for the 02 of 101 (1 of 2 done · blocked), and 201 with its three plan tickets done (3 of 3 done).

import files from 'virtual:example-workspace';
import { start } from '../../src/vscode/start.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';

/** The plan tickets of the example that this scenario marks done, with the done line the skills write at the end. */
const DONE: [path: string, message: string][] = [
  ['z-tickets/ACME-100/ACME-102/tickets/01-late-fee-row.md', 'ACME-102: add the late fee row to the invoice summary'],
  ['z-tickets/ACME-200/ACME-201/tickets/02-keep-filter-in-url.md', 'ACME-201: keep the chosen filter in the URL'],
  ['z-tickets/ACME-200/ACME-201/tickets/03-empty-state.md', 'ACME-201: show an empty state when no invoice matches'],
];

function doneFiles(root: string): Record<string, string> {
  return Object.fromEntries(DONE.map(([path, message]) => [`${root}/${path}`, `${files[path]}\n**Done:** 2026-11-24, ${message}\n`]));
}

export const planProgress: Scenario = {
  id: 'plan-progress',
  title: 'Plan progress',
  // In the Story 100: Doc, Notes, 101 billing-api, then 102 web-app, which has no worktree and starts closed.
  opened: [{ view: 'ticketree.stories', path: '0/3' }],
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    const disk = createExampleDisk('/workspace', doneFiles('/workspace'));
    const api = start(host.createContext(), { disk, git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
