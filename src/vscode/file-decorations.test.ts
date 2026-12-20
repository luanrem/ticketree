import * as vscode from 'vscode';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import manifest from '../../package.json';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { collectWorkbench } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { EXAMPLE_WORKTREES, EXTRA_WORKTREE_101 } from '../../sim/ports/example-worktrees.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { createMemoryGit } from '../../sim/ports/memory-git.ts';
import { fetchedAt } from '../../sim/ports/fetched-at.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createTurnedOn } from '../../sim/turned-on.ts';
import { askDecorations } from '../../sim/vscode/decorations.ts';
import { host } from '../../sim/vscode/host.ts';
import { createNodeDisk } from '../node/disk.ts';
import { createNodeGit } from '../node/git.ts';
import type { BranchReading, DiskPort, GitPort } from '../core/ports.ts';
import { start } from './start.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';

const STORIES = '/workspace/z-tickets';
const ACME_101 = `${STORIES}/ACME-100/ACME-101/billing-api`;
const ACME_201 = `${STORIES}/ACME-200/ACME-201/web-app`;

/** What the Explorer and the tabs get for the file: the answer of the first provider that has one. */
async function decorationOf(path: string, uri: vscode.Uri = vscode.Uri.file(path)): Promise<vscode.FileDecoration | undefined> {
  return (await askDecorations(uri)).find((decoration) => decoration) ?? undefined;
}

function open(disk: DiskPort = createExampleDisk('/workspace'), git: GitPort = createExampleGit('/workspace'), folders = ['/workspace'], turnOn = start): vscode.ExtensionContext {
  host.setWorkspaceFolders(folders);
  const context = host.createContext();
  turnOn(context, { disk, git: fetchedAt(git), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  return context;
}

/** How many times the decorations were announced as changed. */
function countDecorationChanges(): { readonly count: number } {
  const counter = { count: 0 };
  const [provider] = host.decorationProviders;
  provider?.onDidChangeFileDecorations?.(() => counter.count++);
  return counter;
}

/** A disk and a git that change under the extension, as the Stories folder does when a Sub-task starts. */
function changing(files: Record<string, string>, worktrees: Record<string, BranchReading>): { disk: DiskPort; git: GitPort } {
  const now = (): DiskPort => createMemoryDisk(files);
  const disk: DiskPort = {
    list: (path) => now().list(path),
    isDirectory: (path) => now().isDirectory(path),
    readText: (path) => now().readText(path),
    tryReadText: (path) => now().tryReadText(path),
    tryReadBytes: (path) => now().tryReadBytes(path),
    writeText: (path, text) => {
      files[path] = text;
      return Promise.resolve();
    },
    // A path that ends with `/` is an empty folder.
    createFolder: (path) => now().createFolder(path).then(() => {
      files[`${path}/`] = '';
    }),
  };
  const git: GitPort = {
    isWorktreeRoot: (path) => createMemoryGit(worktrees).isWorktreeRoot(path),
    currentBranch: (path) => createMemoryGit(worktrees).currentBranch(path),
    readReference: (path) => createMemoryGit(worktrees).readReference(path),
    readWorktreeStatus: (path) => createMemoryGit(worktrees).readWorktreeStatus(path),
    worktreeGitFolders: (path) => createMemoryGit(worktrees).worktreeGitFolders(path),
    readCommittedFile: (worktree, path) => createMemoryGit(worktrees).readCommittedFile(worktree, path),
    fetch: (folder) => createMemoryGit(worktrees).fetch(folder),
    advanceReference: (folder, defaultBranch) => createMemoryGit(worktrees).advanceReference(folder, defaultBranch),
    pull: (folder) => createMemoryGit(worktrees).pull(folder),
    push: (folder, branch) => createMemoryGit(worktrees).push(folder, branch),
    abortMerge: (folder) => createMemoryGit(worktrees).abortMerge(folder),
    finishMerge: (folder) => createMemoryGit(worktrees).finishMerge(folder),
    commit: (folder, message) => createMemoryGit(worktrees).commit(folder, message),
    readBranchMessages: (folder, defaultBranch) => createMemoryGit(worktrees).readBranchMessages(folder, defaultBranch),
    undoMerge: (folder, point) => createMemoryGit(worktrees).undoMerge(folder, point),
    mergeDefault: (folder, defaultBranch) => createMemoryGit(worktrees).mergeDefault(folder, defaultBranch),
    unshallow: (folder) => createMemoryGit(worktrees).unshallow(folder),
    previewConflicts: (folder, pair) => createMemoryGit(worktrees).previewConflicts(folder, pair),
    readLastFetch: (folder) => createMemoryGit(worktrees).readLastFetch(folder),
    listLocalBranches: (clone) => createMemoryGit(worktrees).listLocalBranches(clone),
    addWorktreeOnNewBranch: (clone, folder, branch, defaultBranch) => createMemoryGit(worktrees).addWorktreeOnNewBranch(clone, folder, branch, defaultBranch),
    removeWorktree: (clone, folder) => createMemoryGit(worktrees).removeWorktree(clone, folder),
    deleteBranch: (clone, branch) => createMemoryGit(worktrees).deleteBranch(clone, branch),
    removeFetchLine: (clone, branch) => createMemoryGit(worktrees).removeFetchLine(clone, branch),
    listRemoteBranches: (clone) => createMemoryGit(worktrees).listRemoteBranches(clone),
    prepareExistingBranch: (clone, branch) => createMemoryGit(worktrees).prepareExistingBranch(clone, branch),
    addWorktreeOnExistingBranch: (clone, folder, branch) => createMemoryGit(worktrees).addWorktreeOnExistingBranch(clone, folder, branch),
  };
  return { disk, git };
}

describe('the decoration of the files of a worktree', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('registers four providers of decorations: one for the files of the worktrees, one for the labels of the Sub-task rows, one for the labels of the Reference rows and one for the label of the Reference copy in the Where am I view', () => {
    open();
    expect(host.decorationProviders).toHaveLength(4);
  });

  it('gives a file of the worktree of ACME-101 the badge 01 in the blue of its Story, with the tooltip, and does not carry it up to the folders', async () => {
    open();
    const decoration = await decorationOf(`${ACME_101}/src/late-fee.ts`);
    expect(decoration?.badge).toBe('01');
    expect(decoration?.color).toEqual(new vscode.ThemeColor('ticketree.storyBlue'));
    expect(decoration?.tooltip).toBe('ACME-101 [billing-api] Calculate late fees');
    expect(decoration?.propagate).toBeFalsy();
  });

  it('gives a file of the extra worktree of ACME-101 and a file of its primary the same badge 01, the same blue of the Story and the same tooltip', async () => {
    const extra = `/workspace/${EXTRA_WORKTREE_101.path}`;
    open(createExampleDisk('/workspace', { [`${extra}/${EXTRA_WORKTREE_101.file}`]: '' }), createExampleGit('/workspace', [...EXAMPLE_WORKTREES, EXTRA_WORKTREE_101]));
    const decorations = [await decorationOf(`${extra}/src/invoice.tsx`), await decorationOf(`${ACME_101}/src/late-fee.ts`)];
    for (const decoration of decorations) {
      expect([decoration?.badge, decoration?.color, decoration?.tooltip]).toEqual(['01', new vscode.ThemeColor('ticketree.storyBlue'), 'ACME-101 [billing-api] Calculate late fees']);
    }
  });

  it('gives a file of the worktree of ACME-201 the badge 01 in the purple of its Story', async () => {
    open();
    const decoration = await decorationOf(`${ACME_201}/src/invoices/filters.tsx`);
    expect(decoration?.badge).toBe('01');
    expect(decoration?.color).toEqual(new vscode.ThemeColor('ticketree.storyPurple'));
  });

  it('gives a Sub-task with the short key 7 the badge 07', async () => {
    const worktree = `${STORIES}/ACME-1/ACME-7/web-app`;
    open(createMemoryDisk({ [`${worktree}/src/index.ts`]: '' }), createMemoryGit({ [worktree]: { kind: 'branch', name: 'work' } }));
    expect((await decorationOf(`${worktree}/src/index.ts`))?.badge).toBe('07');
  });

  it('gives a Sub-task with no issue file only its whole key as the tooltip', async () => {
    const worktree = `${STORIES}/ACME-1/ACME-7/web-app`;
    open(createMemoryDisk({ [`${worktree}/src/index.ts`]: '' }), createMemoryGit({ [worktree]: { kind: 'branch', name: 'work' } }));
    expect((await decorationOf(`${worktree}/src/index.ts`))?.tooltip).toBe('ACME-7');
  });

  it.each([
    ['the spec of a Story', `${STORIES}/ACME-100/spec.md`],
    ['the issue file of a Sub-task', `${STORIES}/ACME-100/ACME-101/ticket.md`],
    ['a plan ticket', `${STORIES}/ACME-100/ACME-101/tickets/01-calculate-late-fee.md`],
    ['a file of the Reference', '/workspace/billing-api/src/late-fee.ts'],
    ['a file outside the Stories folder', '/workspace/other/index.ts'],
  ])('gives %s no decoration of the extension', async (_what, path) => {
    open();
    expect(await decorationOf(path)).toBeUndefined();
  });

  it('gives no decoration to the folder of the worktree nor to a folder inside it', async () => {
    open();
    expect(await decorationOf(ACME_101)).toBeUndefined();
    expect(await decorationOf(`${ACME_101}/src`)).toBeUndefined();
    expect(await decorationOf(`${ACME_201}/src/invoices`)).toBeUndefined();
  });

  it('gives no decoration to an address with a scheme other than file', async () => {
    open();
    const uri = vscode.Uri.parse(`git:${ACME_101}/src/late-fee.ts`);
    expect(await decorationOf(uri.path, uri)).toBeUndefined();
  });

  it('shows the badge and the color on the tabs of the files of the worktrees, and on the other tabs nothing', async () => {
    open();
    host.openTab(new vscode.TabInputText(vscode.Uri.file(`${ACME_101}/src/late-fee.ts`)));
    host.openTab(new vscode.TabInputText(vscode.Uri.file(`${ACME_201}/src/invoices/filters.tsx`)), { active: false });
    host.openTab(new vscode.TabInputText(vscode.Uri.file(`${STORIES}/ACME-100/spec.md`)), { active: false });
    const { tabs } = await collectWorkbench(manifest);
    expect(tabs.map((tab) => [tab.label, tab.badge, tab.labelColor])).toEqual([
      ['late-fee.ts · 101', '01', 'ticketree.storyBlue'],
      ['filters.tsx · 201', '01', 'ticketree.storyPurple'],
      ['spec.md', '', ''],
    ]);
  });

  it('gives no decoration, and says why in the output channel, when the disk cannot tell whether the path is a folder', async () => {
    // Only the path of the file fails: the sync of the settings asks the disk for the Stories folder too.
    const base = createExampleDisk('/workspace');
    const disk: DiskPort = { ...base, isDirectory: (path) => (path === STORIES ? base.isDirectory(path) : Promise.reject(new Error('EACCES: permission denied'))) };
    open(disk);
    expect(await decorationOf(`${ACME_101}/src/late-fee.ts`)).toBeUndefined();
    expect(host.outputLines('Ticketree')).toEqual([`Could not decorate ${ACME_101}/src/late-fee.ts: EACCES: permission denied`]);
  });

  it('writes one line with no user and no password, and no second line, when the disk fails with an error of two lines', async () => {
    const base = createExampleDisk('/workspace');
    const disk: DiskPort = { ...base, isDirectory: (path) => (path === STORIES ? base.isDirectory(path) : Promise.reject(new Error("fatal: unable to access 'https://user:token@example.test/web-app.git/'\nhint: check the address"))) };
    open(disk);
    expect(await decorationOf(`${ACME_101}/src/late-fee.ts`)).toBeUndefined();
    expect(host.outputLines('Ticketree')).toEqual([`Could not decorate ${ACME_101}/src/late-fee.ts: fatal: unable to access 'https://example.test/web-app.git/'`]);
  });

  it('gives no decoration when the Stories folder cannot be read, and the decoration comes back with a reading that can', async () => {
    let broken = true;
    const base = createExampleDisk('/workspace');
    open({ ...base, list: (path) => (broken ? Promise.reject(new Error('EIO')) : base.list(path)) });
    expect(await decorationOf(`${ACME_101}/src/late-fee.ts`)).toBeUndefined();
    broken = false;
    host.setWindowFocused(false);
    host.setWindowFocused(true);
    await vi.waitFor(async () => expect((await decorationOf(`${ACME_101}/src/late-fee.ts`))?.badge).toBe('01'));
  });

  it('gives the decoration with no folder open in the window to nobody', async () => {
    open(createExampleDisk('/workspace'), createExampleGit('/workspace'), []);
    expect(await decorationOf(`${ACME_101}/src/late-fee.ts`)).toBeUndefined();
  });

  it('takes the Stories folder of the settings', async () => {
    host.setConfiguration({ 'ticketree.storiesFolder': 'work' });
    const worktree = '/workspace/work/ACME-1/ACME-2/web-app';
    open(createMemoryDisk({ [`${worktree}/a.ts`]: '' }), createMemoryGit({ [worktree]: { kind: 'branch', name: 'work' } }));
    expect((await decorationOf(`${worktree}/a.ts`))?.badge).toBe('02');
  });
});

describe('the decoration of the files of a worktree, keeping up with the Stories folder', () => {
  const SUBTASK = `${STORIES}/ACME-1/ACME-2`;
  const NEW_SUBTASK = `${STORIES}/ACME-1/ACME-3`;

  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('decorates the files of a new worktree after the watcher reports it, without the Stories view asking for its rows again', async () => {
    const files: Record<string, string> = { [`${SUBTASK}/web-app/a.ts`]: '' };
    const worktrees: Record<string, BranchReading> = { [`${SUBTASK}/web-app`]: { kind: 'branch', name: 'work' } };
    const { disk, git } = changing(files, worktrees);
    open(disk, git);
    const asked = vi.spyOn(host.views[0]?.provider ?? { getChildren: () => [] }, 'getChildren');
    expect(await decorationOf(`${NEW_SUBTASK}/web-app/b.ts`)).toBeUndefined();
    const changes = countDecorationChanges();

    files[`${NEW_SUBTASK}/web-app/b.ts`] = '';
    files[`${NEW_SUBTASK}/web-app/.git`] = 'gitdir: /somewhere/.git/worktrees/web-app';
    worktrees[`${NEW_SUBTASK}/web-app`] = { kind: 'branch', name: 'ACME-3-work' };
    expect(host.fireWatchers('created', `${NEW_SUBTASK}/web-app/.git`)).toBe(1);
    await vi.advanceTimersByTimeAsync(10_000);

    expect(changes.count).toBe(1);
    expect((await decorationOf(`${NEW_SUBTASK}/web-app/b.ts`))?.badge).toBe('03');
    expect(asked).not.toHaveBeenCalled();
  });

  it('stops decorating the files of a worktree that is gone, once the watcher reports it', async () => {
    const files: Record<string, string> = { [`${SUBTASK}/web-app/a.ts`]: '' };
    const worktrees: Record<string, BranchReading> = { [`${SUBTASK}/web-app`]: { kind: 'branch', name: 'work' } };
    const { disk, git } = changing(files, worktrees);
    open(disk, git);
    expect((await decorationOf(`${SUBTASK}/web-app/a.ts`))?.badge).toBe('02');
    const changes = countDecorationChanges();

    delete worktrees[`${SUBTASK}/web-app`];
    host.fireWatchers('deleted', `${SUBTASK}/web-app/.git`);
    await vi.advanceTimersByTimeAsync(10_000);

    expect(changes.count).toBe(1);
    expect(await decorationOf(`${SUBTASK}/web-app/a.ts`)).toBeUndefined();
  });

  it('decorates the files of a worktree that appeared while the window had no focus, when the focus comes back', async () => {
    const files: Record<string, string> = { [`${SUBTASK}/`]: '' };
    const worktrees: Record<string, BranchReading> = {};
    const { disk, git } = changing(files, worktrees);
    open(disk, git);
    expect(await decorationOf(`${SUBTASK}/web-app/a.ts`)).toBeUndefined();
    host.setWindowFocused(false);
    files[`${SUBTASK}/web-app/a.ts`] = '';
    worktrees[`${SUBTASK}/web-app`] = { kind: 'branch', name: 'work' };
    const changes = countDecorationChanges();

    host.setWindowFocused(true);
    await vi.advanceTimersByTimeAsync(10_000);

    expect(changes.count).toBe(1);
    expect((await decorationOf(`${SUBTASK}/web-app/a.ts`))?.badge).toBe('02');
  });

  it('does not announce a change of the decorations when a notice from the watcher leaves every decoration as it was', async () => {
    open();
    await decorationOf(`${ACME_101}/src/late-fee.ts`);
    const changes = countDecorationChanges();
    host.fireWatchers('changed', `${STORIES}/ACME-100/ticket.md`);
    host.setWindowFocused(false);
    host.setWindowFocused(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(changes.count).toBe(0);
  });

  it('does not announce a change of the decorations for the first reading, which happens when the extension starts', async () => {
    open();
    const changes = countDecorationChanges();
    await vi.advanceTimersByTimeAsync(10_000);
    await decorationOf(`${ACME_101}/src/late-fee.ts`);
    expect(changes.count).toBe(0);
  });

  it('decorates from the first reading, with no one asking for the rows of the Stories view', async () => {
    open();
    expect(host.views[0]).toBeDefined();
    expect((await decorationOf(`${ACME_101}/src/late-fee.ts`))?.badge).toBe('01');
  });

  it('does not announce a change of the decorations when the extension was turned off', async () => {
    const files: Record<string, string> = { [`${SUBTASK}/`]: '' };
    const worktrees: Record<string, BranchReading> = {};
    const { disk, git } = changing(files, worktrees);
    const context = open(disk, git);
    const changes = countDecorationChanges();
    for (const subscription of context.subscriptions) subscription.dispose();
    worktrees[`${SUBTASK}/web-app`] = { kind: 'branch', name: 'work' };
    host.fireWatchers('created', `${SUBTASK}/web-app/.git`);
    host.setWindowFocused(false);
    host.setWindowFocused(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(changes.count).toBe(0);
  });
});

describe('the decoration of the files of a worktree, with the real adapters and the sandbox', () => {
  const turnedOn = createTurnedOn();
  let folder: string;
  let sandbox: Sandbox;

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-decor-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await turnedOn.turnOff();
    await rm(folder, { recursive: true, force: true });
  });

  // The window of each test is off, with its work ended, before the next test cleans the imitation and opens its own.
  afterEach(async () => {
    await turnedOn.turnOff();
  });

  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('decorates a file of the worktree of ACME-101, and neither its folder nor the Reference', async () => {
    // The machine's git configuration never counts (CODING_STANDARDS.md 15).
    const git = createNodeGit({ env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } });
    open(createNodeDisk(), git, [sandbox.workspace], turnedOn.start);
    const worktree = join(sandbox.storiesRoot, 'ACME-100', 'ACME-101', 'billing-api');
    expect(await decorationOf(join(worktree, 'src', 'late-fee.ts'))).toMatchObject({ badge: '01', tooltip: 'ACME-101 [billing-api] Calculate late fees' });
    expect(await decorationOf(join(worktree, 'src'))).toBeUndefined();
    expect(await decorationOf(join(sandbox.workspace, 'billing-api', 'src', 'late-fee.ts'))).toBeUndefined();
  });
});
