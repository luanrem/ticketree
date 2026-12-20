import * as vscode from 'vscode';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../../package.json';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { EXAMPLE_WORKTREES, EXTRA_WORKTREE_101 } from '../../sim/ports/example-worktrees.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { createMemoryGit } from '../../sim/ports/memory-git.ts';
import { askDecorations } from '../../sim/vscode/decorations.ts';
import { host } from '../../sim/vscode/host.ts';
import { StatusBarAlignment } from '../../sim/vscode/types.ts';
import type { Clock } from '../core/clock.ts';
import type { BranchReading, DiskPort, GhPort, GitPort, PrListReading, ReferenceReading, WorktreeStatus } from '../core/ports.ts';
import { PR_REREAD_INTERVAL_MS } from '../core/pr-watch.ts';
import { changedFiles } from '../../sim/ports/changed-files.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { start } from './start.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';

const ROOT = '/workspace';
const STORIES = `${ROOT}/z-tickets`;
const ACME_101 = `${STORIES}/ACME-100/ACME-101/billing-api`;
const ACME_201 = `${STORIES}/ACME-200/ACME-201/web-app`;

const file = (path: string): vscode.Uri => vscode.Uri.file(path);
const text = (path: string): vscode.TabInputText => new vscode.TabInputText(file(path));

/**
 * The git of the example, but with every worktree level with everything, so that the text of the item is the one of the identity, whenever the readings of the worktrees come.
 * The tests of the indicators ask for the real example.
 */
function levelGit(): GitPort {
  const example = createExampleGit(ROOT);
  return {
    ...example,
    readWorktreeStatus: () =>
      Promise.resolve({ kind: 'read', branch: { kind: 'branch', name: 'work' }, defaultBranch: 'main', commit: '5e1a9c3b7d2f4a6c8e0b1d3f5a7c9e2b4d6f8a01', defaultCommit: '6f2b0d4c8e3a5b7d9f1c2e4a6b8d0f3c5e7a9b12', behindDefault: 0, behindRemote: 0, unpushed: 0, localOnly: false, localChanges: [], shallow: false, merging: false, huskyCommitted: false, huskyGenerated: false, hooksPath: undefined, lockfiles: [], dependenciesCommitted: false }),
  };
}

/** A gh that says no branch has a pull request, so that the text of the item is the one of the identity, whenever its answers come. The tests of the pull request ask for the example. */
const noPrGh: GhPort = { ...createExampleGh(), listBranchPrs: () => Promise.resolve({ kind: 'list', prs: [] }) };

function open(disk: DiskPort = createExampleDisk(ROOT), git: GitPort = levelGit(), gh: GhPort = noPrGh, clock: Clock = createManualClock()): vscode.ExtensionContext {
  host.setWorkspaceFolders([ROOT]);
  const context = host.createContext();
  start(context, { disk, git, gh, install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock });
  return context;
}

/** The status bar items the user sees, on the left. */
function shownOnTheLeft(): typeof host.statusBarItems {
  return host.statusBarItems.filter((item) => item.visible && item.alignment === StatusBarAlignment.Left);
}

/** What the file item shows once the extension has caught up with the tab; undefined when it is hidden. */
async function fileItem(): Promise<{ text: string; color: unknown; tooltip: unknown } | undefined> {
  // The extension reads the Stories folder before it answers, so the item is only settled after a macrotask.
  await new Promise((resolve) => setTimeout(resolve, 0));
  const [item] = shownOnTheLeft();
  return item && { text: item.text, color: item.color, tooltip: item.tooltip };
}

const BLUE_101 = { text: '$(circle-filled) 101 · billing-api', color: new vscode.ThemeColor('ticketree.storyBlue'), tooltip: 'ACME-101 [billing-api] Calculate late fees' };
const PURPLE_201 = { text: '$(circle-filled) 201 · web-app', color: new vscode.ThemeColor('ticketree.storyPurple'), tooltip: 'ACME-201 [web-app] Filter the invoice list' };

describe('the file item of the status bar', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('shows, with a file of the worktree of ACME-101 active, the short key and the repo in the blue of its Story, with the tooltip of the badge', async () => {
    open();
    host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    expect(await fileItem()).toEqual(BLUE_101);
  });

  it('writes one line with no user and no password, and no second line, when the item cannot be shown, with an error of two lines', async () => {
    host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    host.failStatusBarItems("fatal: unable to access 'https://user:token@example.test/web-app.git/'\nhint: check the address");
    open();
    await fileItem();
    // Each reading the tree tells, the answers of gh included, tries the item again and writes the line again.
    const lines = new Set(host.outputLines('Ticketree').filter((line) => line.startsWith('Could not show the file item')));
    expect([...lines]).toEqual(["Could not show the file item: fatal: unable to access 'https://example.test/web-app.git/'"]);
    expect(host.outputLines('Ticketree').join('\n')).not.toContain('token');
    expect(host.outputLines('Ticketree').join('\n')).not.toContain('hint:');
  });

  it('puts the item on the left, after the items of VS Code, with no name of its own and no command', async () => {
    open();
    host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    await fileItem();
    const [item] = shownOnTheLeft();
    expect(item?.alignment).toBe(vscode.StatusBarAlignment.Left);
    // The items of VS Code have a priority of 0 or more; the lower the priority, the further to the right.
    expect(item?.priority).toBeLessThan(0);
    expect(item?.name).toBeUndefined();
    expect(item?.command).toBeUndefined();
  });

  it('is the only item the extension shows on the left', async () => {
    open();
    host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    await fileItem();
    expect(host.statusBarItems.filter((item) => item.visible && Number(item.alignment) === Number(vscode.StatusBarAlignment.Left))).toHaveLength(1);
  });

  it('shows the item for the file that is active when the extension starts', async () => {
    host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    open();
    expect(await fileItem()).toEqual(BLUE_101);
  });

  it('shows nothing while there is no tab', async () => {
    open();
    expect(await fileItem()).toBeUndefined();
  });

  it('changes to the Sub-task and the color of the Story of the file that becomes active, and hides for a file that is not of a worktree', async () => {
    open();
    const first = host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    expect(await fileItem()).toEqual(BLUE_101);

    host.openTab(text(`${ACME_201}/src/invoices/filters.tsx`));
    expect(await fileItem()).toEqual(PURPLE_201);

    host.openTab(text(`${STORIES}/ACME-100/spec.md`));
    expect(await fileItem()).toBeUndefined();

    host.activateTab(first);
    expect(await fileItem()).toEqual(BLUE_101);
  });

  it('hides when the file is outside the Stories folder, and of the Reference when the list of Reference is empty', async () => {
    open();
    host.openTab(text(`${ROOT}/billing-api/src/late-fee.ts`));
    expect(await fileItem()).toBeUndefined();
    host.openTab(text(`${ROOT}/other/index.ts`));
    expect(await fileItem()).toBeUndefined();
  });

  it('hides when the active tab closes and no tab is left, and follows the tab that becomes active when others are left', async () => {
    open();
    const first = host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    const second = host.openTab(text(`${ACME_201}/src/invoices/filters.tsx`));
    expect(await fileItem()).toEqual(PURPLE_201);

    host.closeTab(second);
    expect(await fileItem()).toEqual(BLUE_101);

    host.closeTab(first);
    expect(await fileItem()).toBeUndefined();
  });

  it('keeps the item when a tab opens in the background', async () => {
    open();
    host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    host.openTab(text(`${ACME_201}/src/invoices/filters.tsx`), { active: false });
    expect(await fileItem()).toEqual(BLUE_101);
  });

  it('follows the active group: the active tab of the group that gets the focus', async () => {
    open();
    const left = host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    host.openTab(text(`${ACME_201}/src/invoices/filters.tsx`), { group: 1 });
    expect(await fileItem()).toEqual(PURPLE_201);

    host.activateTab(left);
    expect(await fileItem()).toEqual(BLUE_101);
  });

  it('shows, for a comparison, the file of the right side: the worktree of ACME-101 against the Reference', async () => {
    open();
    host.openTab(new vscode.TabInputTextDiff(file(`${ROOT}/billing-api/src/late-fee.ts`), file(`${ACME_101}/src/late-fee.ts`)));
    expect(await fileItem()).toEqual(BLUE_101);
  });

  it('hides for a comparison whose right side is the Reference, even when the left side is a file of a worktree', async () => {
    open();
    host.openTab(new vscode.TabInputTextDiff(file(`${ACME_101}/src/late-fee.ts`), file(`${ROOT}/billing-api/src/late-fee.ts`)));
    expect(await fileItem()).toBeUndefined();
  });

  it('shows, for an image of the worktree of ACME-201 that opens in an editor of its own, the Sub-task of the file', async () => {
    open();
    host.openTab(new vscode.TabInputCustom(file(`${ACME_201}/src/logo.png`), 'imagePreview.previewEditor'));
    expect(await fileItem()).toEqual(PURPLE_201);
  });

  it('shows the Sub-task for a notebook, and for a comparison of notebooks the right side', async () => {
    open();
    host.openTab(new vscode.TabInputNotebook(file(`${ACME_101}/analysis.ipynb`), 'jupyter-notebook'));
    expect(await fileItem()).toEqual(BLUE_101);
    host.openTab(new vscode.TabInputNotebookDiff(file(`${ROOT}/billing-api/analysis.ipynb`), file(`${ACME_201}/analysis.ipynb`), 'jupyter-notebook'));
    expect(await fileItem()).toEqual(PURPLE_201);
  });

  it('hides when the active tab is a terminal or a web page, and comes back with the next file', async () => {
    open();
    host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    expect(await fileItem()).toEqual(BLUE_101);

    host.openTab(new vscode.TabInputTerminal(), { label: 'bash' });
    expect(await fileItem()).toBeUndefined();

    host.openTab(text(`${ACME_201}/src/invoices/filters.tsx`));
    expect(await fileItem()).toEqual(PURPLE_201);

    host.openTab(new vscode.TabInputWebview('docs.view'), { label: 'Docs' });
    expect(await fileItem()).toBeUndefined();
  });

  it('hides for a file that is not on the disk of the machine, such as one of a remote or a git: address', async () => {
    open();
    host.openTab(new vscode.TabInputText(vscode.Uri.parse(`git:${ACME_101}/src/late-fee.ts`)));
    expect(await fileItem()).toBeUndefined();
  });

  it('hides when the Stories folder cannot be read, and shows again with a reading that can', async () => {
    vi.useFakeTimers();
    try {
      let readable = false;
      const readableDisk = createExampleDisk(ROOT);
      const disk: DiskPort = { ...readableDisk, list: (path) => (readable ? readableDisk.list(path) : Promise.reject(new Error('EACCES: permission denied'))) };
      open(disk, levelGit());
      host.openTab(text(`${ACME_101}/src/late-fee.ts`));
      await vi.advanceTimersByTimeAsync(10);
      expect(shownOnTheLeft()).toEqual([]);

      readable = true;
      host.setWindowFocused(false);
      host.setWindowFocused(true);
      await vi.advanceTimersByTimeAsync(10_000);
      expect(shownOnTheLeft().map((item) => item.text)).toEqual([BLUE_101.text]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('is disposed with the extension', () => {
    const context = open();
    for (const subscription of context.subscriptions) subscription.dispose();
    expect(host.statusBarItems).toEqual([]);
  });

  it('stops following the tabs once the extension is disposed', async () => {
    const context = open();
    for (const subscription of context.subscriptions) subscription.dispose();
    expect(() => host.openTab(text(`${ACME_101}/src/late-fee.ts`))).not.toThrow();
    expect(await fileItem()).toBeUndefined();
  });
});

const SIX = ['admin-tools', 'billing-api', 'docs-site', 'legacy-reports', 'shared-types', 'web-app'];

describe('the file item of the status bar, for the Reference', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  function openWithList(list: unknown, git: GitPort = levelGit()): void {
    host.setConfiguration({ 'ticketree.referenceRepos': list });
    open(createExampleDisk(ROOT), git);
  }

  it('shows, with a file of the Reference billing-api active, that it is the Reference, the repo, the branch and that it is read-only, with no color and no tooltip', async () => {
    openWithList(SIX);
    host.openTab(text(`${ROOT}/billing-api/src/late-fee.ts`));
    expect(await fileItem()).toEqual({ text: '$(lock) REF · billing-api · main · read-only', color: undefined, tooltip: undefined });
  });

  it('shows the branch admin-tools is on, not its default, and the reason of its alert as the tooltip', async () => {
    openWithList(SIX);
    host.openTab(text(`${ROOT}/admin-tools/src/audit.ts`));
    expect(await fileItem()).toEqual({ text: '$(lock) REF · admin-tools · ACME-104-audit-log · read-only', color: undefined, tooltip: 'on a Sub-task branch' });
  });

  it('shows detached HEAD in the place of the branch for a Reference on no branch', async () => {
    const detached: ReferenceReading = { kind: 'repo', branch: { kind: 'detachedHead' }, defaultBranch: 'main', localChanges: false, localCommits: 0, shallow: false };
    openWithList(SIX, { ...createExampleGit(ROOT), readReference: () => Promise.resolve(detached) });
    host.openTab(text(`${ROOT}/billing-api/src/late-fee.ts`));
    expect(await fileItem()).toMatchObject({ text: '$(lock) REF · billing-api · detached HEAD · read-only', tooltip: 'not on main' });
  });

  it('shows the item for a file of the Reference that is active when the extension starts', async () => {
    host.openTab(text(`${ROOT}/billing-api/src/late-fee.ts`));
    openWithList(SIX);
    expect(await fileItem()).toMatchObject({ text: '$(lock) REF · billing-api · main · read-only' });
  });

  it('hides for a file of billing-api-old, beside billing-api, and for a folder that is not in the list', async () => {
    openWithList(SIX);
    host.openTab(text(`${ROOT}/billing-api-old/src/late-fee.ts`));
    expect(await fileItem()).toBeUndefined();
    host.openTab(text(`${ROOT}/other/index.ts`));
    expect(await fileItem()).toBeUndefined();
  });

  it('hides for a file of a name of the list that is not a repo', async () => {
    openWithList(['z-tickets', 'billing-api']);
    host.openTab(text(`${STORIES}/ACME-100/spec.md`));
    expect(await fileItem()).toBeUndefined();
    host.openTab(text(`${ROOT}/billing-api/src/late-fee.ts`));
    expect(await fileItem()).toMatchObject({ text: '$(lock) REF · billing-api · main · read-only' });
  });

  it('hides for a file of a Reference whose reading failed', async () => {
    openWithList(SIX, { ...createExampleGit(ROOT), readReference: () => Promise.resolve({ kind: 'failed', detail: 'fatal: bad object HEAD' }) });
    host.openTab(text(`${ROOT}/billing-api/src/late-fee.ts`));
    expect(await fileItem()).toBeUndefined();
  });

  it('keeps the Sub-task for a file of a worktree and shows the Reference for the other side of a comparison of the Reference against it', async () => {
    openWithList(SIX);
    host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    expect(await fileItem()).toEqual(BLUE_101);
    host.openTab(new vscode.TabInputTextDiff(file(`${ACME_101}/src/late-fee.ts`), file(`${ROOT}/billing-api/src/late-fee.ts`)));
    expect(await fileItem()).toMatchObject({ text: '$(lock) REF · billing-api · main · read-only' });
  });

  it('gives a file of the Reference no badge and no color of the extension', async () => {
    openWithList(SIX);
    host.openTab(text(`${ROOT}/billing-api/src/late-fee.ts`));
    await fileItem();
    for (const decoration of await askDecorations(file(`${ROOT}/billing-api/src/late-fee.ts`))) expect(decoration).toBeUndefined();
  });

  it('is the only item the extension shows on the left', async () => {
    openWithList(SIX);
    host.openTab(text(`${ROOT}/billing-api/src/late-fee.ts`));
    await fileItem();
    expect(host.statusBarItems.filter((item) => item.visible && Number(item.alignment) === Number(vscode.StatusBarAlignment.Left))).toHaveLength(1);
  });

  describe('keeping up with the Reference', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    const readAgain = async (): Promise<void> => {
      await vi.advanceTimersByTimeAsync(10_000);
    };

    it('shows the new branch of billing-api after a reading of the Reference that changes it, with no change of tab', async () => {
      const readings: Record<string, ReferenceReading> = {};
      const base = createExampleGit(ROOT);
      const git: GitPort = { ...base, readReference: (path) => Promise.resolve(readings[path] ?? { kind: 'notARepo' }) };
      for (const name of SIX) readings[`${ROOT}/${name}`] = await base.readReference(`${ROOT}/${name}`);
      openWithList(SIX, git);
      host.openTab(text(`${ROOT}/billing-api/src/late-fee.ts`));
      await readAgain();
      expect(shownOnTheLeft().map((item) => [item.text, item.tooltip])).toEqual([['$(lock) REF · billing-api · main · read-only', undefined]]);

      readings[`${ROOT}/billing-api`] = { kind: 'repo', branch: { kind: 'branch', name: 'ACME-101-late-fee' }, defaultBranch: 'main', localChanges: false, localCommits: 0, shallow: false };
      host.fireWatchers('changed', `${ROOT}/billing-api/.git/HEAD`);
      await readAgain();
      expect(shownOnTheLeft().map((item) => [item.text, item.tooltip])).toEqual([['$(lock) REF · billing-api · ACME-101-late-fee · read-only', 'on a Sub-task branch']]);
    });

    it('hides the item when the reading of the Reference starts to fail, and shows it again with a reading that works', async () => {
      let failing = false;
      const base = createExampleGit(ROOT);
      const git: GitPort = { ...base, readReference: (path) => (failing ? Promise.resolve({ kind: 'failed', detail: 'fatal: x' }) : base.readReference(path)) };
      openWithList(SIX, git);
      host.openTab(text(`${ROOT}/billing-api/src/late-fee.ts`));
      await readAgain();
      expect(shownOnTheLeft()).toHaveLength(1);

      failing = true;
      host.fireWatchers('changed', `${ROOT}/billing-api/.git/HEAD`);
      await readAgain();
      expect(shownOnTheLeft()).toEqual([]);

      failing = false;
      host.fireWatchers('changed', `${ROOT}/billing-api/.git/HEAD`);
      await readAgain();
      expect(shownOnTheLeft()).toHaveLength(1);
    });

    it('hides the item of a repo that leaves the list', async () => {
      openWithList(SIX);
      host.openTab(text(`${ROOT}/billing-api/src/late-fee.ts`));
      await readAgain();
      expect(shownOnTheLeft()).toHaveLength(1);

      await vscode.workspace.getConfiguration('ticketree').update('referenceRepos', SIX.filter((name) => name !== 'billing-api'));
      await readAgain();
      expect(shownOnTheLeft()).toEqual([]);
    });
  });
});

describe('the file item of the status bar, keeping up with the Stories folder', () => {
  const SUBTASK = `${STORIES}/ACME-1/ACME-2`;

  /** A disk and a git that change under the extension, as the Stories folder does when a Sub-task starts. */
  function changing(files: Record<string, string>, worktrees: Record<string, BranchReading>): { disk: DiskPort; git: GitPort } {
    const now = (): DiskPort => createMemoryDisk(files);
    return {
      disk: { ...now(), list: (path) => now().list(path), isDirectory: (path) => now().isDirectory(path), readText: (path) => now().readText(path), tryReadText: (path) => now().tryReadText(path) },
      git: {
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
      },
    };
  }

  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function readAgain(): Promise<void> {
    await vi.advanceTimersByTimeAsync(10_000);
  }

  it('shows the item for the active file once the watcher reports its worktree, and hides it once the worktree is gone', async () => {
    const files: Record<string, string> = { [`${SUBTASK}/`]: '' };
    const worktrees: Record<string, BranchReading> = {};
    const { disk, git } = changing(files, worktrees);
    open(disk, git);
    host.openTab(text(`${SUBTASK}/web-app/a.ts`));
    await readAgain();
    expect(shownOnTheLeft()).toEqual([]);

    files[`${SUBTASK}/web-app/a.ts`] = '';
    files[`${SUBTASK}/web-app/.git`] = 'gitdir: /somewhere/.git/worktrees/web-app';
    worktrees[`${SUBTASK}/web-app`] = { kind: 'branch', name: 'work' };
    host.fireWatchers('created', `${SUBTASK}/web-app/.git`);
    await readAgain();
    expect(shownOnTheLeft().map((item) => item.text)).toEqual(['$(circle-filled) 2 · web-app']);

    delete worktrees[`${SUBTASK}/web-app`];
    host.fireWatchers('deleted', `${SUBTASK}/web-app/.git`);
    await readAgain();
    expect(shownOnTheLeft()).toEqual([]);
  });

  it('changes the tooltip when the Summary of the Sub-task changes in the issue file', async () => {
    const worktree = `${SUBTASK}/web-app`;
    const files: Record<string, string> = {
      [`${SUBTASK}/ticket.md`]: '**Type:** Sub-task\n**Summary:** [web-app] First title\n',
      [`${worktree}/a.ts`]: '',
    };
    const { disk, git } = changing(files, { [worktree]: { kind: 'branch', name: 'work' } });
    open(disk, git);
    host.openTab(text(`${worktree}/a.ts`));
    await readAgain();
    expect(shownOnTheLeft().map((item) => item.tooltip)).toEqual(['ACME-2 [web-app] First title']);

    files[`${SUBTASK}/ticket.md`] = '**Type:** Sub-task\n**Summary:** [web-app] Second title\n';
    host.fireWatchers('changed', `${SUBTASK}/ticket.md`);
    await readAgain();
    expect(shownOnTheLeft().map((item) => item.tooltip)).toEqual(['ACME-2 [web-app] Second title']);
  });
});

describe('the file item of the status bar, with the indicators of the worktree', () => {
  type Read = Extract<WorktreeStatus, { kind: 'read' }>;
  const read = (changes: Partial<Read> = {}): WorktreeStatus => ({
    kind: 'read',
    branch: { kind: 'branch', name: 'ACME-101-late-fee' },
    defaultBranch: 'main',
    commit: '5e1a9c3b7d2f4a6c8e0b1d3f5a7c9e2b4d6f8a01',
    defaultCommit: '6f2b0d4c8e3a5b7d9f1c2e4a6b8d0f3c5e7a9b12',
    behindDefault: 0,
    behindRemote: 0,
    unpushed: 0,
    localOnly: false,
    localChanges: [],
    shallow: false,
    merging: false,
    huskyCommitted: false,
    huskyGenerated: false,
    hooksPath: undefined,
    lockfiles: [],
    dependenciesCommitted: false,
    ...changes,
  });
  /** The git of the example, with what it says about the worktree of ACME-101 given by the test, read again at each question. */
  const gitSaying = (answer: () => Promise<WorktreeStatus>): GitPort => ({
    ...createExampleGit(ROOT),
    readWorktreeStatus: (path) => (path === ACME_101 ? answer() : createExampleGit(ROOT).readWorktreeStatus(path)),
  });
  const settle = async (): Promise<void> => {
    await vi.advanceTimersByTimeAsync(10_000);
  };
  const shownText = (): string[] => shownOnTheLeft().map((item) => item.text);

  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows ↓3 ●2 after the repo with a file of ACME-101 active, in the blue of its Story and with the tooltip of the key and the Summary only, even with ↓', async () => {
    open(createExampleDisk(ROOT), createExampleGit(ROOT));
    host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    await settle();
    expect(shownOnTheLeft().map((item) => [item.text, item.color, item.tooltip])).toEqual([[`${BLUE_101.text} · ↓3 ●2`, BLUE_101.color, BLUE_101.tooltip]]);
  });

  it('shows ↓5 · conflict in 2 files ↑2 for a file of ACME-201, which is behind and has commits not pushed', async () => {
    open(createExampleDisk(ROOT), createExampleGit(ROOT));
    host.openTab(text(`${ACME_201}/src/invoices/filters.tsx`));
    await settle();
    expect(shownText()).toEqual(['$(circle-filled) 201 · web-app · ↓5 · conflict in 2 files ↑2']);
  });

  it('shows ↓3 ●2 hooks missing for a file of ACME-101 when the hooks are not installed, in the same sequence as the row', async () => {
    open(createExampleDisk(ROOT), gitSaying(() => Promise.resolve(read({ behindDefault: 3, localChanges: changedFiles(2), huskyCommitted: true, huskyGenerated: false, hooksPath: '.husky/_' }))));
    host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    await settle();
    expect(shownText()).toEqual([`${BLUE_101.text} · ↓3 ●2 hooks missing`]);
  });

  it('ends the text at the repo for a file of a worktree that is level with everything', async () => {
    open(createExampleDisk(ROOT), gitSaying(() => Promise.resolve(read())));
    host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    await settle();
    expect(shownText()).toEqual([BLUE_101.text]);
  });

  it('ends the text at the repo when the reading of the worktree fails', async () => {
    open(createExampleDisk(ROOT), gitSaying(() => Promise.reject(new Error('fatal: not a git repository'))));
    host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    await settle();
    expect(shownText()).toEqual([BLUE_101.text]);
  });

  it('ends the text at the repo until the first reading of the worktree arrives, and then shows the indicators', async () => {
    let arrive: (status: WorktreeStatus) => void = () => undefined;
    const first = new Promise<WorktreeStatus>((resolve) => {
      arrive = resolve;
    });
    open(createExampleDisk(ROOT), gitSaying(() => first));
    host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    await settle();
    expect(shownText()).toEqual([BLUE_101.text]);

    arrive(read({ behindDefault: 3, localChanges: changedFiles(2) }));
    await settle();
    expect(shownText()).toEqual([`${BLUE_101.text} · ↓3 ●2`]);
  });

  it('changes the text from ↓3 ●2 to ↓3 ●3 when the state of the worktree changes, with no change of tab', async () => {
    let status = read({ behindDefault: 3, localChanges: changedFiles(2) });
    open(createExampleDisk(ROOT), gitSaying(() => Promise.resolve(status)));
    host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    await settle();
    expect(shownText()).toEqual([`${BLUE_101.text} · ↓3 ●2`]);

    status = read({ behindDefault: 3, localChanges: changedFiles(3) });
    host.setWindowFocused(false);
    host.setWindowFocused(true);
    await settle();
    expect(shownText()).toEqual([`${BLUE_101.text} · ↓3 ●3`]);
  });

  it('takes the indicators off when the worktree gets level, and keeps the color of the Story', async () => {
    let status = read({ behindDefault: 3, localChanges: changedFiles(2) });
    open(createExampleDisk(ROOT), gitSaying(() => Promise.resolve(status)));
    host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    await settle();

    status = read();
    host.setWindowFocused(false);
    host.setWindowFocused(true);
    await settle();
    expect(shownOnTheLeft().map((item) => [item.text, item.color])).toEqual([[BLUE_101.text, BLUE_101.color]]);
  });

  it('shows no indicators for a file of the Reference', async () => {
    host.setConfiguration({ 'ticketree.referenceRepos': SIX });
    open(createExampleDisk(ROOT), createExampleGit(ROOT));
    host.openTab(text(`${ROOT}/billing-api/src/late-fee.ts`));
    await settle();
    expect(shownText()).toEqual(['$(lock) REF · billing-api · main · read-only']);
  });
});

describe('the file item of the status bar, with the pull request of the branch', () => {
  const ACME_202 = `${STORIES}/ACME-200/ACME-202/shared-types`;
  const settle = async (): Promise<void> => {
    await vi.advanceTimersByTimeAsync(10_000);
  };
  const shownText = (): string[] => shownOnTheLeft().map((item) => item.text);
  /** The gh of the example, with what it says about the branch of ACME-101 given by the test, asked again at each question. */
  const ghSaying = (answer: () => PrListReading): GhPort => ({
    ...createExampleGh(),
    listBranchPrs: (worktree, branch) => (worktree === ACME_101 ? Promise.resolve(answer()) : createExampleGh().listBranchPrs(worktree, branch)),
  });
  const failed: PrListReading = { kind: 'failed', detail: 'HTTP 404: Not Found' };

  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('ends the text with PR #220 open after the indicators, with a file of ACME-101 active', async () => {
    open(createExampleDisk(ROOT), createExampleGit(ROOT), createExampleGh());
    host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    await settle();
    expect(shownText()).toEqual([`${BLUE_101.text} · ↓3 ●2 · PR #220 open`]);
  });

  it('shows no piece of the pull request with a file of ACME-202, whose branch has no PR', async () => {
    open(createExampleDisk(ROOT), levelGit(), createExampleGh());
    host.openTab(text(`${ACME_202}/src/types.ts`));
    await settle();
    expect(shownText()).toEqual(['$(circle-filled) 202 · shared-types']);
  });

  it('shows no piece of the pull request with a file of ACME-101 whose row of the pull request says no access', async () => {
    open(createExampleDisk(ROOT), levelGit(), ghSaying(() => failed));
    host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    await settle();
    expect(shownText()).toEqual([BLUE_101.text]);
  });

  // Two cycles only: at minute 15 the fetch in the background would start, and the example git does not move the time of its last fetch.
  it('changes the piece when the row changes, at each answer of gh, with no change of tab', async () => {
    const recorded = await createExampleGh().listBranchPrs(ACME_101, 'ACME-101-late-fee');
    if (recorded.kind !== 'list') throw new Error('no recorded list for ACME-101');
    let answer: PrListReading = recorded;
    const clock = createManualClock();
    open(createExampleDisk(ROOT), createExampleGit(ROOT), ghSaying(() => answer), clock);
    host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    await settle();
    expect(shownText()).toEqual([`${BLUE_101.text} · ↓3 ●2 · PR #220 open`]);

    answer = { kind: 'list', prs: recorded.prs.map((pr) => ({ ...pr, isDraft: true })) };
    await clock.advance(PR_REREAD_INTERVAL_MS);
    await settle();
    expect(shownText()).toEqual([`${BLUE_101.text} · ↓3 ●2 · PR #220 draft`]);

    // The row was a draft, so the cycle asks again after the failure, and the piece goes as the row turns to no access.
    answer = failed;
    await clock.advance(PR_REREAD_INTERVAL_MS);
    await settle();
    expect(shownText()).toEqual([`${BLUE_101.text} · ↓3 ●2`]);
  });
});

describe('the file item of the status bar, with a file of the extra worktree of ACME-101 active', () => {
  const EXTRA = `${ROOT}/${EXTRA_WORKTREE_101.path}`;
  const extraPr: PrListReading = {
    kind: 'list',
    prs: [{ number: 230, title: 'ACME-101: show the late fee on the invoice', state: 'OPEN', isDraft: false, url: 'https://github.example/acme/web-app/pull/230', isCrossRepository: false, checks: [] }],
  };
  /** The gh of the example, which says the branch of the extra has the pull request #230. */
  const gh: GhPort = { ...createExampleGh(), listBranchPrs: (worktree, branch) => (worktree === EXTRA ? Promise.resolve(extraPr) : createExampleGh().listBranchPrs(worktree, branch)) };

  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts with 101 · web-app, in the blue of its Story, and shows the indicators and the pull request of the worktree of web-app, not of billing-api', async () => {
    const extra = { ...EXTRA_WORKTREE_101, status: { ...EXTRA_WORKTREE_101.status, behindDefault: 2 } as WorktreeStatus };
    open(createExampleDisk(ROOT, { [`${EXTRA}/${EXTRA_WORKTREE_101.file}`]: '' }), createExampleGit(ROOT, [...EXAMPLE_WORKTREES, extra]), gh);
    host.openTab(text(`${EXTRA}/src/invoice.tsx`));
    await vi.advanceTimersByTimeAsync(10_000);
    const [item] = shownOnTheLeft();
    expect(item && { text: item.text, color: item.color, tooltip: item.tooltip }).toEqual({
      text: '$(circle-filled) 101 · web-app · ↓2 · no conflicts · PR #230 open',
      color: new vscode.ThemeColor('ticketree.storyBlue'),
      tooltip: 'ACME-101 [billing-api] Calculate late fees',
    });
  });
});
