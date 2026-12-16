// The Stories view with the example data after the two files of ACME-101 are committed, so that the preview of a conflict shows on the rows of the Sub-tasks that are behind
// main: 101 billing-api ↓3 · no conflicts ↑1, in the attention color, and 201 web-app ↓5 · conflict in 2 files ↑2, in the color of error. Stories 100 and 200 are open.

import { afterCommit } from '../ports/example-worktrees.ts';
import type { GitPort } from '../../src/core/ports.ts';
import { start, type TestApi } from '../../src/vscode/start.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';

export const ACME_101 = '/workspace/z-tickets/ACME-100/ACME-101/billing-api';

/** The example git with the two files of ACME-101 committed: nothing local and one commit that origin does not have, which is when the preview is calculated for it. */
export function conflictPreviewGit(): GitPort {
  const example = createExampleGit('/workspace');
  return {
    ...example,
    async readWorktreeStatus(path: string) {
      const status = await example.readWorktreeStatus(path);
      return path === ACME_101 && status.kind === 'read' ? afterCommit(status) : status;
    },
  };
}

/** Starts the extension on the stage of the scenario, with the git given; a test gives one that changes between two captures. */
export async function startConflictPreview(git: GitPort): Promise<TestApi> {
  host.setWorkspaceFolders(['/workspace']);
  const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  // The rows get their indicators after the Stories folder is read, and the page draws when setup is over.
  await api.statusesRead();
  await new Promise((resolve) => setTimeout(resolve, 0));
  return api;
}

export const conflictPreview: Scenario = {
  id: 'conflict-preview',
  title: 'Conflict preview',
  async setup() {
    await startConflictPreview(conflictPreviewGit());
  },
};
