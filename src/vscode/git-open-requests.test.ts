import * as vscode from 'vscode';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../../package.json';
import { readView } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { EXAMPLE_REFERENCES } from '../../sim/ports/example-references.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { createMemoryGit } from '../../sim/ports/memory-git.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { host } from '../../sim/vscode/host.ts';
import type { BranchReading, DiskPort, GitPort } from '../core/ports.ts';
import { start } from './start.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';

const ACME_101 = '/workspace/z-tickets/ACME-100/ACME-101/billing-api';
const ACME_201 = '/workspace/z-tickets/ACME-200/ACME-201/web-app';
const ACME_202 = '/workspace/z-tickets/ACME-200/ACME-202/shared-types';
const EXAMPLE_REQUESTS = [ACME_101, ACME_201, ACME_202];

/** Starts the extension on the example workspace and lets its first reading finish, worktrees included. */
async function openExample(): Promise<void> {
  host.setWorkspaceFolders(['/workspace']);
  const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  await api.statusesRead();
}

/**
 * Starts the extension on the example workspace as the scenario `where-am-i` does: the Reference of the example configured, a tab open on
 * a file of ACME-101, and the reading of the Stories folder and of the Reference finished.
 */
async function openExampleWithReference(): Promise<void> {
  host.setWorkspaceFolders(['/workspace']);
  host.setConfiguration({ 'ticketree.referenceRepos': EXAMPLE_REFERENCES.map(({ name }) => name) });
  const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  host.openTab(new vscode.TabInputText(vscode.Uri.file(`${ACME_101}/src/late-fee.ts`)));
  await api.statusesRead();
  await api.referencesWritten();
}

/** Acts as the return of the focus of the window, which reads the Stories folder again, and waits for that reading. Needs fake timers. */
async function readAgain(): Promise<void> {
  host.setWindowFocused(false);
  host.setWindowFocused(true);
  await vi.advanceTimersByTimeAsync(10_000);
}

const FIRST = '/workspace/z-tickets/ACME-1/ACME-2/web-app';
const SECOND = '/workspace/z-tickets/ACME-1/ACME-3/web-app';
const THIRD = '/workspace/z-tickets/ACME-1/ACME-4/web-app';
const files: Record<string, string> = {};
const worktrees: Record<string, BranchReading> = {};

/** A workspace whose worktrees come and go under the extension, as they do when a session or the user works. */
async function openChanging(): Promise<ReturnType<typeof start>> {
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
    // A path that ends with `/` is an empty folder.
    createFolder: (path) => live().createFolder(path).then(() => {
      files[`${path}/`] = '';
    }),
  };
  const now = (): GitPort => createMemoryGit(worktrees);
  const git: GitPort = {
    isWorktreeRoot: (path) => now().isWorktreeRoot(path),
    currentBranch: (path) => now().currentBranch(path),
    readReference: (path) => now().readReference(path),
    readWorktreeStatus: (path) => now().readWorktreeStatus(path),
    worktreeGitFolders: (path) => now().worktreeGitFolders(path),
    readCommittedFile: (worktree, path) => now().readCommittedFile(worktree, path),
    fetch: (folder) => now().fetch(folder),
    advanceReference: (folder, defaultBranch) => now().advanceReference(folder, defaultBranch),
    pull: (folder) => now().pull(folder),
    push: (folder, branch) => now().push(folder, branch),
    abortMerge: (folder) => now().abortMerge(folder),
    finishMerge: (folder) => now().finishMerge(folder),
    commit: (folder, message) => now().commit(folder, message),
    readBranchMessages: (folder, defaultBranch) => now().readBranchMessages(folder, defaultBranch),
    undoMerge: (folder, point) => now().undoMerge(folder, point),
    mergeDefault: (folder, defaultBranch) => now().mergeDefault(folder, defaultBranch),
    unshallow: (folder) => now().unshallow(folder),
    previewConflicts: (folder, pair) => now().previewConflicts(folder, pair),
    readLastFetch: (folder) => now().readLastFetch(folder),
    listLocalBranches: (clone) => now().listLocalBranches(clone),
    addWorktreeOnNewBranch: (clone, folder, branch, defaultBranch) => now().addWorktreeOnNewBranch(clone, folder, branch, defaultBranch),
    removeWorktree: (clone, folder) => now().removeWorktree(clone, folder),
    deleteBranch: (clone, branch) => now().deleteBranch(clone, branch),
    removeFetchLine: (clone, branch) => now().removeFetchLine(clone, branch),
    listRemoteBranches: (clone) => now().listRemoteBranches(clone),
    prepareExistingBranch: (clone, branch) => now().prepareExistingBranch(clone, branch),
    addWorktreeOnExistingBranch: (clone, folder, branch) => now().addWorktreeOnExistingBranch(clone, folder, branch),
  };
  host.setWorkspaceFolders(['/workspace']);
  const api = start(host.createContext(), { disk, git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  await api.statusesRead();
  return api;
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

/** Starts from a workspace with one worktree, `FIRST`. */
function resetChanging(): void {
  for (const key of Object.keys(files)) delete files[key];
  for (const key of Object.keys(worktrees)) delete worktrees[key];
  createWorktree(FIRST);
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

  it('asks for no Sub-task without a worktree and no folder of Other folders', async () => {
    await openExample();
    const asked = host.openRepositoryRequests;
    // 102 and 301 have no worktree; Other folders hold no worktree. The Reference is proved by the test below, which configures the Reference of the example.
    expect(asked).not.toContainEqual(expect.stringContaining('ACME-102'));
    expect(asked).not.toContainEqual(expect.stringContaining('ACME-300'));
    expect(asked.filter((path) => !path.startsWith('/workspace/z-tickets/ACME-'))).toEqual([]);
    expect(asked).toHaveLength(3);
  });

  it('asks for no folder of the Reference when the Reference of the example are configured and read, only for the worktrees', async () => {
    await openExampleWithReference();
    // The Reference was read: the view has the repos of the example, and they live in the folders next to the Stories folder.
    expect((await readView('ticketree.reference', manifest)).rows).not.toHaveLength(0);
    const referenceFolders = EXAMPLE_REFERENCES.map(({ name }) => `/workspace/${name}`);
    expect(host.openRepositoryRequests).toEqual(EXAMPLE_REQUESTS);
    for (const folder of referenceFolders) expect(host.openRepositoryRequests).not.toContain(folder);
  });

  it('does not ask again when the tree is read again with the same worktrees', async () => {
    await openExample();
    await readAgain();
    await readAgain();
    expect(host.openRepositoryRequests).toEqual(EXAMPLE_REQUESTS);
  });

  describe('as the worktrees change', () => {
    beforeEach(resetChanging);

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

const GIT_OUTPUT = (): string[] => host.outputLines('Ticketree').filter((line) => line.includes('in the Git of VS Code'));
const FAILED_LINES = (reason: string): string[] => EXAMPLE_REQUESTS.map((path) => `Could not open ${path} in the Git of VS Code: ${reason}`);

/** Starts the extension on the example workspace without waiting for anything, and gives what the test inside VS Code waits on. */
function startExample(): ReturnType<typeof start> {
  host.setWorkspaceFolders(['/workspace']);
  return start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
}

/** Lets what is queued run, as far as the fake timers go, including the answers of the VS Code Git. */
async function settle(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
}

/** What the Stories view has, row by row, with no worktree left out. */
async function storiesRows(): Promise<unknown> {
  return (await readView('ticketree.stories', manifest)).rows;
}

const THREE_VIEWS = ['ticketree.stories', 'ticketree.reference', 'ticketree.whereAmI'];

/** What each of the three views has, row by row, with the Reference of the example configured and a tab open on a file of ACME-101. */
async function threeViewsRows(): Promise<unknown[]> {
  return Promise.all(THREE_VIEWS.map(async (id) => (await readView(id, manifest)).rows));
}

describe('the requests that fail', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** The rows of the example with the VS Code Git working, which is what a window that fails has to show too. */
  async function rowsWithTheGit(): Promise<unknown> {
    await openExample();
    const rows = await storiesRows();
    host.reset();
    host.loadConfigurationDefaults(manifest);
    return rows;
  }

  describe('the three views, with the Reference of the example and a tab open on a file of ACME-101', () => {
    /** The rows of the three views with the VS Code Git working, which is what a window that fails has to show too. */
    async function threeViewsWithTheGit(): Promise<unknown[]> {
      await openExampleWithReference();
      const rows = await threeViewsRows();
      host.reset();
      host.loadConfigurationDefaults(manifest);
      return rows;
    }

    const withoutTheGit: [string, () => void][] = [
      ['has no VS Code Git', () => host.removeGitExtension()],
      ['has the VS Code Git off', () => host.disableGitExtension()],
      ['has a VS Code Git that answers null', () => EXAMPLE_REQUESTS.forEach((path) => host.refuseToOpenRepository(path))],
      ['has a VS Code Git that throws', () => EXAMPLE_REQUESTS.forEach((path) => host.failToOpenRepository(path, 'Cannot open the repository.'))],
    ];

    it('have rows, each one, with the VS Code Git working', async () => {
      const rows = await threeViewsWithTheGit();
      expect(rows).toHaveLength(THREE_VIEWS.length);
      for (const viewRows of rows) expect(viewRows as unknown[]).not.toHaveLength(0);
    });

    it.each(withoutTheGit)('have the same rows as with the VS Code Git when the window %s', async (_name, stage) => {
      const withGit = await threeViewsWithTheGit();
      stage();
      await openExampleWithReference();
      const without = await threeViewsRows();
      expect(without).toEqual(withGit);
      for (const viewRows of without) expect(viewRows as unknown[]).not.toHaveLength(0);
    });
  });

  it('turns on, shows the same rows and shows no warning when the window has no VS Code Git, with one line for each worktree in the output channel', async () => {
    const withGit = await rowsWithTheGit();
    host.removeGitExtension();
    await openExample();
    expect(await storiesRows()).toEqual(withGit);
    expect(host.openRepositoryRequests).toEqual([]);
    expect(host.messages).toEqual([]);
    expect(GIT_OUTPUT()).toEqual(FAILED_LINES('the Git extension is off'));
  });

  it('writes the line of the Git extension being off when its exports say it is not enabled, and asks for no repository', async () => {
    const withGit = await rowsWithTheGit();
    host.disableGitExtension();
    await openExample();
    expect(await storiesRows()).toEqual(withGit);
    expect(host.openRepositoryRequests).toEqual([]);
    expect(host.messages).toEqual([]);
    expect(GIT_OUTPUT()).toEqual(FAILED_LINES('the Git extension is off'));
  });

  it('writes the line of the repository not opening when the VS Code Git answers null, with the same rows and no warning', async () => {
    const withGit = await rowsWithTheGit();
    for (const path of EXAMPLE_REQUESTS) host.refuseToOpenRepository(path);
    await openExample();
    expect(await storiesRows()).toEqual(withGit);
    expect(host.openRepositoryRequests).toEqual(EXAMPLE_REQUESTS);
    expect(host.messages).toEqual([]);
    expect(GIT_OUTPUT()).toEqual(FAILED_LINES('it did not open the repository'));
  });

  it('writes the first line of the error when the VS Code Git throws, with the same rows and no warning', async () => {
    const withGit = await rowsWithTheGit();
    for (const path of EXAMPLE_REQUESTS) host.failToOpenRepository(path, 'Cannot open the repository.\nSomething else happened.');
    await openExample();
    expect(await storiesRows()).toEqual(withGit);
    expect(host.messages).toEqual([]);
    expect(GIT_OUTPUT()).toEqual(FAILED_LINES('Cannot open the repository.'));
  });

  it('writes the line only for the worktree that failed and asks for the others as usual', async () => {
    host.refuseToOpenRepository(ACME_201);
    await openExample();
    expect(host.openRepositoryRequests).toEqual(EXAMPLE_REQUESTS);
    expect(GIT_OUTPUT()).toEqual([`Could not open ${ACME_201} in the Git of VS Code: it did not open the repository`]);
  });

  it('writes the line once, and asks again for no worktree that failed, in the readings that come after', async () => {
    host.removeGitExtension();
    await openExample();
    await readAgain();
    await readAgain();
    expect(GIT_OUTPUT()).toEqual(FAILED_LINES('the Git extension is off'));
    expect(host.openRepositoryRequests).toEqual([]);
  });

  it('does not ask again for a worktree whose request failed, even when it leaves the tree and comes back, and writes no second line', async () => {
    resetChanging();
    host.refuseToOpenRepository(FIRST);
    await openChanging();
    const line = `Could not open ${FIRST} in the Git of VS Code: it did not open the repository`;
    expect(GIT_OUTPUT()).toEqual([line]);

    removeWorktree(FIRST);
    await readAgain();
    createWorktree(FIRST);
    await readAgain();

    expect(host.openRepositoryRequests).toEqual([FIRST]);
    expect(GIT_OUTPUT()).toEqual([line]);
  });

  it('asks for a worktree that shows up after the Git came back on, and not again for the one that failed while it was off', async () => {
    resetChanging();
    host.disableGitExtension();
    await openChanging();
    const line = `Could not open ${FIRST} in the Git of VS Code: the Git extension is off`;
    expect(GIT_OUTPUT()).toEqual([line]);

    host.enableGitExtension();
    createWorktree(SECOND);
    await readAgain();

    expect(host.openRepositoryRequests).toEqual([SECOND]);
    expect(GIT_OUTPUT()).toEqual([line]);
  });
});

describe('the search for the VS Code Git extension', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
    resetChanging();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('happens at each request: not kept from the first, nor from the one made with the extension out', async () => {
    // The first search finds the extension.
    await openChanging();
    expect(host.openRepositoryRequests).toEqual([FIRST]);
    expect(GIT_OUTPUT()).toEqual([]);

    // The extension goes out: a new worktree finds none, and its request is not made.
    host.removeGitExtension();
    createWorktree(SECOND);
    await readAgain();
    const line = `Could not open ${SECOND} in the Git of VS Code: the Git extension is off`;
    expect(host.openRepositoryRequests).toEqual([FIRST]);
    expect(GIT_OUTPUT()).toEqual([line]);

    // The extension comes back as another one: a new worktree is asked of it and opens, and the one that failed is not asked again.
    host.returnGitExtension();
    createWorktree(THIRD);
    await readAgain();
    expect(host.openRepositoryRequests).toEqual([FIRST, THIRD]);
    expect(GIT_OUTPUT()).toEqual([line]);
  });
});

describe('the wait for the VS Code Git', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('asks for nothing while the extension is not active, shows the rows of the tree anyway, and asks when it is active, with no other reading', async () => {
    host.holdGitExtensionActivation();
    const api = startExample();
    await api.statusesRead();
    await settle();
    expect(host.openRepositoryRequests).toEqual([]);
    expect((await storiesRows()) as unknown[]).not.toHaveLength(0);
    expect(GIT_OUTPUT()).toEqual([]);

    host.finishGitExtensionActivation();
    await settle();
    expect(host.openRepositoryRequests).toEqual(EXAMPLE_REQUESTS);
    expect(GIT_OUTPUT()).toEqual([]);
  });

  it('asks for nothing while the API is uninitialized, shows the rows of the tree anyway, and asks when it is initialized, with no other reading', async () => {
    host.holdGitInitialization();
    const api = startExample();
    await api.statusesRead();
    await settle();
    expect(host.openRepositoryRequests).toEqual([]);
    expect((await storiesRows()) as unknown[]).not.toHaveLength(0);

    host.finishGitInitialization();
    await settle();
    expect(host.openRepositoryRequests).toEqual(EXAMPLE_REQUESTS);
  });

  it('waits as long as it takes, with no time limit', async () => {
    host.holdGitExtensionActivation();
    host.holdGitInitialization();
    await startExample().statusesRead();
    await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);
    expect(host.openRepositoryRequests).toEqual([]);
    expect(GIT_OUTPUT()).toEqual([]);
    host.finishGitExtensionActivation();
    await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);
    expect(host.openRepositoryRequests).toEqual([]);
    host.finishGitInitialization();
    await settle();
    expect(host.openRepositoryRequests).toEqual(EXAMPLE_REQUESTS);
  });

  it('asks once for each worktree when the tree is read again while it waits', async () => {
    host.holdGitExtensionActivation();
    await startExample().statusesRead();
    await readAgain();
    await readAgain();
    host.finishGitExtensionActivation();
    await settle();
    expect(host.openRepositoryRequests).toEqual(EXAMPLE_REQUESTS);
  });

  it('writes the line of the Git extension being off, once for each worktree, when it finishes starting with its exports not enabled', async () => {
    host.holdGitExtensionActivation();
    host.disableGitExtension();
    await startExample().statusesRead();
    host.finishGitExtensionActivation();
    await settle();
    expect(host.openRepositoryRequests).toEqual([]);
    expect(GIT_OUTPUT()).toEqual(FAILED_LINES('the Git extension is off'));
  });

  it('writes one line for a worktree that left the tree and came back while its request waited, when both requests fail', async () => {
    resetChanging();
    host.holdGitExtensionActivation();
    host.disableGitExtension();
    await openChanging();

    removeWorktree(FIRST);
    await readAgain();
    createWorktree(FIRST);
    await readAgain();
    expect(GIT_OUTPUT()).toEqual([]);

    host.finishGitExtensionActivation();
    await settle();
    expect(GIT_OUTPUT()).toEqual([`Could not open ${FIRST} in the Git of VS Code: the Git extension is off`]);
  });

  it('asks for nothing, and writes nothing, when the extension is turned off before the wait ends', async () => {
    host.holdGitExtensionActivation();
    const context = host.createContext();
    host.setWorkspaceFolders(['/workspace']);
    await start(context, { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() }).statusesRead();
    for (const subscription of context.subscriptions) subscription.dispose();
    host.finishGitExtensionActivation();
    await settle();
    expect(host.openRepositoryRequests).toEqual([]);
  });

  it('asks for nothing when the extension is turned off before the API is initialized', async () => {
    host.holdGitInitialization();
    const context = host.createContext();
    host.setWorkspaceFolders(['/workspace']);
    await start(context, { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() }).statusesRead();
    for (const subscription of context.subscriptions) subscription.dispose();
    host.finishGitInitialization();
    await settle();
    expect(host.openRepositoryRequests).toEqual([]);
  });
});

describe('the wait for the requests to be answered, for the test inside VS Code', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** Whether the promise has resolved by now, after letting what is queued run. */
  async function resolvedAfterSettling(promise: Promise<void>): Promise<boolean> {
    let resolved = false;
    void promise.then(() => (resolved = true));
    await settle();
    return resolved;
  }

  it('resolves with the repositories of the example open, after the first reading of the tree', async () => {
    const api = startExample();
    await api.storyKeys();
    await api.gitRequestsAnswered();
    expect(host.openRepositoryRequests).toEqual(EXAMPLE_REQUESTS);
  });

  it('resolves at once when no request was made', async () => {
    host.setWorkspaceFolders(['/empty']);
    const api = start(host.createContext(), { disk: createMemoryDisk({}), git: createMemoryGit({}), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.storyKeys();
    await expect(api.gitRequestsAnswered()).resolves.toBeUndefined();
  });

  it('does not resolve while the VS Code Git has not answered the requests, and resolves when it has', async () => {
    host.holdGitInitialization();
    const api = startExample();
    await api.storyKeys();
    const answered = api.gitRequestsAnswered();
    expect(await resolvedAfterSettling(answered)).toBe(false);
    host.finishGitInitialization();
    expect(await resolvedAfterSettling(answered)).toBe(true);
    expect(host.openRepositoryRequests).toEqual(EXAMPLE_REQUESTS);
  });

  it('does not resolve while the Git extension is still starting, and resolves when it has answered', async () => {
    host.holdGitExtensionActivation();
    const api = startExample();
    await api.storyKeys();
    const answered = api.gitRequestsAnswered();
    expect(await resolvedAfterSettling(answered)).toBe(false);
    host.finishGitExtensionActivation();
    expect(await resolvedAfterSettling(answered)).toBe(true);
  });

  it('resolves, and does not reject, when the requests failed', async () => {
    host.refuseToOpenRepository(ACME_101);
    host.failToOpenRepository(ACME_201, 'Cannot open the repository.');
    host.disableGitExtension();
    const api = startExample();
    await api.storyKeys();
    await expect(api.gitRequestsAnswered()).resolves.toBeUndefined();
  });

  it('resolves, and does not reject, when a request is refused or throws and the Git is on', async () => {
    host.refuseToOpenRepository(ACME_101);
    host.failToOpenRepository(ACME_201, 'Cannot open the repository.');
    const api = startExample();
    await api.storyKeys();
    await expect(api.gitRequestsAnswered()).resolves.toBeUndefined();
    expect(host.openRepositoryRequests).toEqual(EXAMPLE_REQUESTS);
  });

  it('resolves when the Git extension is not there at all', async () => {
    host.removeGitExtension();
    const api = startExample();
    await api.storyKeys();
    await expect(api.gitRequestsAnswered()).resolves.toBeUndefined();
    expect(GIT_OUTPUT()).toEqual(FAILED_LINES('the Git extension is off'));
  });

  it('waits for the requests made until the call, one request per worktree, and for those of a later reading in a later call', async () => {
    resetChanging();
    host.holdGitInitialization();
    const api = await openChanging();
    const first = api.gitRequestsAnswered();
    createWorktree(SECOND);
    await readAgain();
    const second = api.gitRequestsAnswered();
    expect(await resolvedAfterSettling(first)).toBe(false);
    expect(await resolvedAfterSettling(second)).toBe(false);
    host.finishGitInitialization();
    expect(await resolvedAfterSettling(first)).toBe(true);
    expect(await resolvedAfterSettling(second)).toBe(true);
    expect(host.openRepositoryRequests).toEqual([FIRST, SECOND]);
  });

  it('does not wait, in a call, for a request made after the call', async () => {
    resetChanging();
    host.holdGitInitialization();
    const api = await openChanging();
    const first = api.gitRequestsAnswered();
    // The request of the later worktree stops at the start of the extension, which the first request is already past.
    host.holdGitExtensionActivation();
    createWorktree(SECOND);
    await readAgain();
    const second = api.gitRequestsAnswered();
    expect(await resolvedAfterSettling(first)).toBe(false);
    expect(await resolvedAfterSettling(second)).toBe(false);

    host.finishGitInitialization();
    expect(await resolvedAfterSettling(first)).toBe(true);
    expect(await resolvedAfterSettling(second)).toBe(false);
    expect(host.openRepositoryRequests).toEqual([FIRST]);

    host.finishGitExtensionActivation();
    expect(await resolvedAfterSettling(second)).toBe(true);
    expect(host.openRepositoryRequests).toEqual([FIRST, SECOND]);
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

describe('what the extension reads from the VS Code Git', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // The members of the extension, of its exports and of its API that are used. The `then` is what waiting for a promise reads from what it settles with.
  const USED = ['isActive', 'exports', 'activate', 'enabled', 'getAPI', 'state', 'onDidChangeState', 'openRepository'];
  const membersRead = (): string[] => host.gitMembersRead.filter((member) => member !== 'then');

  it('is only the members it uses, and no other, when the VS Code Git works', async () => {
    await openExample();
    expect(membersRead()).toEqual(expect.arrayContaining(['isActive', 'exports', 'enabled', 'getAPI', 'state', 'openRepository']));
    expect(membersRead().filter((member) => !USED.includes(member))).toEqual([]);
  });

  it('is only the members it uses while the extension starts and its API is initialized', async () => {
    host.holdGitExtensionActivation();
    host.holdGitInitialization();
    const api = startExample();
    await api.statusesRead();
    host.finishGitExtensionActivation();
    await settle();
    host.finishGitInitialization();
    await settle();
    expect(host.openRepositoryRequests).toEqual(EXAMPLE_REQUESTS);
    expect(membersRead()).toEqual(expect.arrayContaining(['activate', 'onDidChangeState']));
    expect(membersRead().filter((member) => !USED.includes(member))).toEqual([]);
  });

  it.each<[string, () => void]>([
    ['is off', () => host.disableGitExtension()],
    ['is not in the window', () => host.removeGitExtension()],
    ['refuses', () => host.refuseToOpenRepository(ACME_101)],
    ['throws', () => host.failToOpenRepository(ACME_201, 'Cannot open the repository.')],
  ])('is only the members it uses when the VS Code Git %s', async (_name, stage) => {
    stage();
    await openExample();
    expect(membersRead().filter((member) => !USED.includes(member))).toEqual([]);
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
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(host.openRepositoryRequests).toEqual([]);

    host.grantWorkspaceTrust();
    await api.statusesRead();
    expect(host.openRepositoryRequests).toEqual(EXAMPLE_REQUESTS);
  });
});
