import * as vscode from 'vscode';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../../package.json';
import { readView } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { createMemoryGit } from '../../sim/ports/memory-git.ts';
import { host } from '../../sim/vscode/host.ts';
import type { BranchReading, DiskPort, GitPort } from '../core/ports.ts';
import { start } from './start.ts';

const ACME_101 = '/workspace/z-tickets/ACME-100/ACME-101/billing-api';
const ACME_201 = '/workspace/z-tickets/ACME-200/ACME-201/web-app';
const ACME_202 = '/workspace/z-tickets/ACME-200/ACME-202/shared-types';
const EXAMPLE_REQUESTS = [ACME_101, ACME_201, ACME_202];

/** Starts the extension on the example workspace and lets its first reading finish, worktrees included. */
async function openExample(): Promise<void> {
  host.setWorkspaceFolders(['/workspace']);
  const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace') });
  await api.statusesRead();
}

/** Acts as the return of the focus of the window, which reads the Stories folder again, and waits for that reading. Needs fake timers. */
async function readAgain(): Promise<void> {
  host.setWindowFocused(true);
  await vi.advanceTimersByTimeAsync(10_000);
}

describe('the requests to the VS Code Git to open the repository of each worktree', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('asks for the folder of each worktree of the example, once, after the first reading of the tree', async () => {
    await openExample();
    expect(host.openRepositoryRequests).toEqual(EXAMPLE_REQUESTS);
  });

  it('asks for no folder of the Reference, no Sub-task without a worktree and no folder of Other folders', async () => {
    await openExample();
    const asked = host.openRepositoryRequests;
    // 102 and 301 have no worktree; the Reference are the repos next to the Stories folder; Other folders hold no worktree.
    expect(asked).not.toContainEqual(expect.stringContaining('ACME-102'));
    expect(asked).not.toContainEqual(expect.stringContaining('ACME-300'));
    expect(asked.filter((path) => !path.startsWith('/workspace/z-tickets/ACME-'))).toEqual([]);
    expect(asked).toHaveLength(3);
  });

  it('does not ask again when the tree is read again with the same worktrees', async () => {
    await openExample();
    await readAgain();
    await readAgain();
    expect(host.openRepositoryRequests).toEqual(EXAMPLE_REQUESTS);
  });

  describe('as the worktrees change', () => {
    const FIRST = '/workspace/z-tickets/ACME-1/ACME-2/web-app';
    const SECOND = '/workspace/z-tickets/ACME-1/ACME-3/web-app';
    const files: Record<string, string> = {};
    const worktrees: Record<string, BranchReading> = {};

    /** A workspace whose worktrees come and go under the extension, as they do when a session or the user works. */
    async function openChanging(): Promise<void> {
      const live = (): DiskPort => createMemoryDisk(files);
      const disk: DiskPort = {
        list: (path) => live().list(path),
        isDirectory: (path) => live().isDirectory(path),
        readText: (path) => live().readText(path),
        tryReadText: (path) => live().tryReadText(path),
        tryReadBytes: (path) => live().tryReadBytes(path),
        writeText: (path, text) => {
          files[path] = text;
          return Promise.resolve();
        },
      };
      const now = (): GitPort => createMemoryGit(worktrees);
      const git: GitPort = {
        isWorktreeRoot: (path) => now().isWorktreeRoot(path),
        currentBranch: (path) => now().currentBranch(path),
        readReference: (path) => now().readReference(path),
        readWorktreeStatus: (path) => now().readWorktreeStatus(path),
        worktreeGitFolders: (path) => now().worktreeGitFolders(path),
        readCommittedFile: (worktree, path) => now().readCommittedFile(worktree, path),
      };
      host.setWorkspaceFolders(['/workspace']);
      await start(host.createContext(), { disk, git }).statusesRead();
    }

    function createWorktree(path: string): void {
      const subtask = path.replace(/\/web-app$/, '');
      files[`${subtask}/tickets/01-first.md`] = '**Repo:** `web-app`\n';
      files[`${path}/.git`] = 'gitdir: /somewhere/.git/worktrees/web-app';
      worktrees[path] = { kind: 'branch', name: 'a-branch' };
    }

    function removeWorktree(path: string): void {
      delete files[`${path}/.git`];
      delete worktrees[path];
    }

    beforeEach(() => {
      for (const key of Object.keys(files)) delete files[key];
      for (const key of Object.keys(worktrees)) delete worktrees[key];
      createWorktree(FIRST);
    });

    it('asks for a worktree that shows up after the first reading at the next reading, and not again for the one it already asked for', async () => {
      await openChanging();
      expect(host.openRepositoryRequests).toEqual([FIRST]);
      createWorktree(SECOND);
      await readAgain();
      expect(host.openRepositoryRequests).toEqual([FIRST, SECOND]);
    });

    it('asks again for a worktree that left the tree and came back in the same folder', async () => {
      await openChanging();
      createWorktree(SECOND);
      await readAgain();
      removeWorktree(SECOND);
      await readAgain();
      expect(host.openRepositoryRequests).toEqual([FIRST, SECOND]);
      createWorktree(SECOND);
      await readAgain();
      expect(host.openRepositoryRequests).toEqual([FIRST, SECOND, SECOND]);
    });
  });
});

describe('the extension without the VS Code Git', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('turns on, shows the same rows and shows no warning when the window has no VS Code Git', async () => {
    await openExample();
    const withGit = (await readView('ticketree.stories', manifest)).rows;
    host.reset();
    host.loadConfigurationDefaults(manifest);
    host.removeGitExtension();
    await openExample();
    expect((await readView('ticketree.stories', manifest)).rows).toEqual(withGit);
    expect(host.openRepositoryRequests).toEqual([]);
    expect(host.messages).toEqual([]);
  });
});

describe('what the extension leaves alone in the VS Code Git', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('writes no setting of the Git, runs no command of it and opens the repositories only through its API', async () => {
    const written: boolean[] = [];
    vscode.workspace.onDidChangeConfiguration((event) => written.push(event.affectsConfiguration('git')));
    await openExample();
    expect(written.length).toBeGreaterThan(0);
    expect(written).not.toContain(true);
    expect(host.executedCommands.filter(({ command }) => command.startsWith('git.'))).toEqual([]);
    expect(host.openRepositoryRequests).toEqual(EXAMPLE_REQUESTS);
  });
});

describe('the requests in Restricted Mode', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('makes no request while the workspace is not trusted, and makes them when the trust is granted', async () => {
    host.setWorkspaceTrusted(false);
    host.setWorkspaceFolders(['/workspace']);
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace') });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(host.openRepositoryRequests).toEqual([]);

    host.grantWorkspaceTrust();
    await api.statusesRead();
    expect(host.openRepositoryRequests).toEqual(EXAMPLE_REQUESTS);
  });
});
