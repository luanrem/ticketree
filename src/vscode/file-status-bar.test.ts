import * as vscode from 'vscode';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../../package.json';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { createMemoryGit } from '../../sim/ports/memory-git.ts';
import { host } from '../../sim/vscode/host.ts';
import { StatusBarAlignment } from '../../sim/vscode/types.ts';
import type { BranchReading, DiskPort, GitPort } from '../core/ports.ts';
import { start } from './start.ts';

const ROOT = '/workspace';
const STORIES = `${ROOT}/z-tickets`;
const ACME_101 = `${STORIES}/ACME-100/ACME-101/billing-api`;
const ACME_201 = `${STORIES}/ACME-200/ACME-201/web-app`;

const file = (path: string): vscode.Uri => vscode.Uri.file(path);
const text = (path: string): vscode.TabInputText => new vscode.TabInputText(file(path));

function open(disk: DiskPort = createExampleDisk(ROOT), git: GitPort = createExampleGit(ROOT)): vscode.ExtensionContext {
  host.setWorkspaceFolders([ROOT]);
  const context = host.createContext();
  start(context, { disk, git });
  return context;
}

/** The status bar items the user sees, on the left. */
function shownOnTheLeft(): typeof host.statusBarItems {
  return host.statusBarItems.filter((item) => item.visible && item.alignment === StatusBarAlignment.Left);
}

/** What the Arquivo item shows once the extension has caught up with the tab; undefined when it is hidden. */
async function fileItem(): Promise<{ text: string; color: unknown; tooltip: unknown } | undefined> {
  // The extension reads the Stories folder before it answers, so the item is only settled after a macrotask.
  await new Promise((resolve) => setTimeout(resolve, 0));
  const [item] = shownOnTheLeft();
  return item && { text: item.text, color: item.color, tooltip: item.tooltip };
}

const BLUE_101 = { text: '$(circle-filled) 101 · billing-api', color: new vscode.ThemeColor('ticketree.storyBlue'), tooltip: 'ACME-101 [billing-api] Calculate late fees' };
const PURPLE_201 = { text: '$(circle-filled) 201 · web-app', color: new vscode.ThemeColor('ticketree.storyPurple'), tooltip: 'ACME-201 [web-app] Filter the invoice list' };

describe('the Arquivo item of the status bar', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('shows, with a file of the worktree of ACME-101 active, the short key and the repo in the blue of its Story, with the tooltip of the badge', async () => {
    open();
    host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    expect(await fileItem()).toEqual(BLUE_101);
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

  it('is the only item the extension shows', async () => {
    open();
    host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    await fileItem();
    expect(host.statusBarItems.filter((item) => item.visible)).toHaveLength(1);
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

  it('hides when the file is of the Reference or outside the Stories folder', async () => {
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
      open(disk, createExampleGit(ROOT));
      host.openTab(text(`${ACME_101}/src/late-fee.ts`));
      await vi.advanceTimersByTimeAsync(10);
      expect(shownOnTheLeft()).toEqual([]);

      readable = true;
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

describe('the Arquivo item of the status bar, keeping up with the Stories folder', () => {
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
