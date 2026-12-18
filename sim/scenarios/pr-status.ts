// The row PR in its four states, side by side: 101 with its pull request #220 open and its checks passing, 201 with its draft #58 and a check failing, 102 with a
// worktree of web-app on a branch with no pull request (no PR), mounted only here, and 202 with no access, because gh fails for shared-types. The row of #220 and the row no PR
// are drawn as if the mouse were over them, which shows their buttons "Open" and "Create PR".

import { start } from '../../src/vscode/start.ts';
import { createExampleDisk } from '../ports/example-disk.ts';
import { createExampleGh } from '../ports/example-gh.ts';
import { createExampleGit } from '../ports/example-git.ts';
import { EXAMPLE_WORKTREES, type ExampleWorktree, status } from '../ports/example-worktrees.ts';
import { createManualClock } from '../ports/manual-clock.ts';
import { host } from '../vscode/host.ts';
import type { Scenario } from './types.ts';
import { createMemoryInstall } from '../ports/memory-install.ts';
import { createMemoryClaudeCli } from '../ports/memory-claude-cli.ts';

/** A worktree of ACME-102 in web-app, on a new branch from `main`, level with it and with nothing to commit: the branch the sandbox tests give it, which has no pull request. */
const ACME_102: ExampleWorktree = {
  path: 'z-tickets/ACME-100/ACME-102/web-app',
  branch: { kind: 'branch', name: 'ACME-102-late-fee-row' },
  status: status('ACME-102-late-fee-row', { commit: '8d2e4f6a1b3c5d7e9f0a2b4c6d8e1f3a5b7c9d91', defaultCommit: '8d2e4f6a1b3c5d7e9f0a2b4c6d8e1f3a5b7c9d91' }, {}),
  file: 'src/index.ts',
  gitFolders: { gitDir: 'web-app/.git/worktrees/web-app1', commonDir: 'web-app/.git' },
  committed: {},
  preview: { kind: 'clean' },
};

/** The error the gh of the scenario writes for shared-types. Made up: the real one, when the token does not reach a repo, is only seen by the owner (docs/reference/manual-checks.md). */
const NO_ACCESS = 'HTTP 404: Not Found';

export const prStatus: Scenario = {
  id: 'pr-status',
  title: 'PR status',
  // In the Story 100: Doc, Notes, 101 billing-api, and inside it Branch, then PR; then 102 web-app, and inside it Branch, then no PR.
  hover: [
    { view: 'ticketree.stories', path: '0/2/1' },
    { view: 'ticketree.stories', path: '0/3/1' },
  ],
  async setup() {
    host.setWorkspaceFolders(['/workspace']);
    const disk = createExampleDisk('/workspace', { [`/workspace/${ACME_102.path}/${ACME_102.file}`]: '' });
    const git = createExampleGit('/workspace', [...EXAMPLE_WORKTREES, ACME_102]);
    const api = start(host.createContext(), { disk, git, gh: createExampleGh({ 'shared-types': NO_ACCESS }), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    // The questions to gh go one at a time after the first reading of the Stories; the rows of PR appear when the last answer arrives.
    await api.workFinished();
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
};
