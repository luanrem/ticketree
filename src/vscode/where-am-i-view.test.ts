import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import manifest from '../../package.json';
import { buildSandbox, REFERENCE_REPOS, type Sandbox } from '../../scripts/sandbox.ts';
import { readView, type RowSnapshot, type ViewSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { EXAMPLE_FILES } from '../../sim/ports/example-files.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { host } from '../../sim/vscode/host.ts';
import type { Row } from '../core/row.ts';
import type { DiskPort, GitPort, ReferenceReading } from '../core/ports.ts';
import { createNodeDisk } from '../node/disk.ts';
import { createNodeGit } from '../node/git.ts';
import { start } from './start.ts';

const VIEW = 'ticketree.whereAmI';
const ROOT = '/workspace';
const STORIES = `${ROOT}/z-tickets`;
const ACME_101 = `${STORIES}/ACME-100/ACME-101/billing-api`;
const ACME_201 = `${STORIES}/ACME-200/ACME-201/web-app`;

const file = (path: string): vscode.Uri => vscode.Uri.file(path);
const text = (path: string): vscode.TabInputText => new vscode.TabInputText(file(path));

function open(disk: DiskPort = createExampleDisk(ROOT), git: GitPort = createExampleGit(ROOT), list: string[] = REFERENCE_REPOS): vscode.ExtensionContext {
  host.setWorkspaceFolders([ROOT]);
  host.setConfiguration({ 'ticketree.referenceRepos': list });
  const context = host.createContext();
  start(context, { disk, git });
  return context;
}

const whereAmI = (): ViewSnapshot | Promise<ViewSnapshot> => readView(VIEW, manifest);

/** The rows of the active file, below the first level: the copies. */
async function copies(): Promise<[string, string][]> {
  const [active] = (await whereAmI()).rows;
  return (active?.children ?? []).map((row) => [row.label, row.description]);
}

/** The first level of the view as the tree gives it to VS Code, with the ids that VS Code keeps the closed rows by. */
async function firstLevelIds(): Promise<(string | undefined)[]> {
  const provider = host.view(VIEW)?.provider;
  const rows = ((await provider?.getChildren(undefined)) ?? []) as Row[];
  return Promise.all(rows.map(async (row) => (await provider?.getTreeItem(row))?.id));
}

describe('the Where am I view, with the example data', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('registers the Where am I view of the manifest, next to the other two', () => {
    open();
    expect(host.views.map((view) => view.viewId)).toContain(VIEW);
    expect(host.views).toHaveLength(3);
  });

  it('delivers no rows and the text of an empty view while there is no tab', async () => {
    open();
    const view = await whereAmI();
    expect([view.rows, view.message, view.description]).toEqual([[], 'Open a file from a repo to see its copies.', '']);
  });

  it('delivers no rows and the text of an empty view for the spec.md of the Story ACME-100, which is of nobody', async () => {
    host.openTab(text(`${STORIES}/ACME-100/spec.md`));
    open();
    const view = await whereAmI();
    expect([view.rows, view.message, view.description]).toEqual([[], 'Open a file from a repo to see its copies.', '']);
  });

  it('delivers no rows for a tab that shows no file, such as a terminal', async () => {
    host.openTab(new vscode.TabInputTerminal());
    open();
    expect((await whereAmI()).rows).toEqual([]);
  });

  it('delivers, with src/late-fee.ts of the worktree of ACME-101 active, the file as the first row, pointing to the file, with the repo in the description and no tooltip', async () => {
    host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    open();
    const view = await whereAmI();
    expect(view.message).toBe('');
    expect(view.rows).toHaveLength(1);
    expect(view.rows[0]).toMatchObject({
      contextValue: 'activeFile',
      label: 'src/late-fee.ts',
      description: 'in billing-api',
      icon: 'file',
      resource: `file://${ACME_101}/src/late-fee.ts`,
      tooltip: '',
      collapsible: 'expanded',
      command: '',
      actions: [],
    });
  });

  it('gives the file row the badge 01 and the blue of the Story of ACME-101, like the changed files, because it points to the file', async () => {
    host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    open();
    expect((await whereAmI()).rows[0]).toMatchObject({ badge: '01', labelColor: 'ticketree.storyBlue' });
  });

  it('gives the file row no badge and no color for a file of the Reference', async () => {
    host.openTab(text(`${ROOT}/billing-api/src/late-fee.ts`));
    open();
    expect((await whereAmI()).rows[0]).toMatchObject({ badge: '', labelColor: '', resource: `file://${ROOT}/billing-api/src/late-fee.ts` });
  });

  it('delivers two rows in the file, the copy of ACME-101 and then the copy of the Reference, with the text of DESIGN.md C4', async () => {
    host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    open();
    const [subtask, reference] = (await whereAmI()).rows[0]?.children ?? [];
    expect(subtask).toMatchObject({
      contextValue: 'copySubtask',
      label: '101',
      icon: 'circle-filled',
      iconColor: 'ticketree.storyBlue',
      description: 'this tab · differs from REF',
      tooltip: 'ACME-101 [billing-api] Calculate late fees',
      collapsible: 'none',
      command: '',
    });
    expect(reference).toMatchObject({ contextValue: 'copyReference', label: 'REF', icon: 'lock', iconColor: '', description: 'main · up to date', tooltip: '', collapsible: 'none', command: '' });
  });

  it('says this tab on the copy of the Reference, and differs from REF on the one of ACME-101, with the file open from the Reference', async () => {
    host.openTab(text(`${ROOT}/billing-api/src/late-fee.ts`));
    open();
    expect(await copies()).toEqual([
      ['101', 'differs from REF'],
      ['REF', 'this tab · main · up to date'],
    ]);
  });

  it('delivers a single copy, the one of ACME-101 with this tab and not in REF, for src/late-fee.test.ts, which only the worktree has', async () => {
    host.openTab(text(`${ACME_101}/src/late-fee.test.ts`));
    open();
    expect(await copies()).toEqual([['101', 'this tab · not in REF']]);
  });

  it('writes the number of copies beside the name of the view: 2 copies for src/late-fee.ts, 1 copy for src/late-fee.test.ts, and nothing for an empty view', async () => {
    open();
    expect((await whereAmI()).description).toBe('');
    host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    expect((await whereAmI()).description).toBe('2 copies');
    host.openTab(text(`${ACME_101}/src/late-fee.test.ts`));
    expect((await whereAmI()).description).toBe('1 copy');
    host.openTab(text(`${STORIES}/ACME-100/spec.md`));
    expect((await whereAmI()).description).toBe('');
  });

  it('takes the file on the right side of a comparison as the active file', async () => {
    host.openTab(new vscode.TabInputTextDiff(file(`${ROOT}/billing-api/src/late-fee.ts`), file(`${ACME_101}/src/late-fee.ts`)));
    open();
    expect(await copies()).toEqual([
      ['101', 'this tab · differs from REF'],
      ['REF', 'main · up to date'],
    ]);
  });

  it('has the Reference as the active file when it is the right side of a comparison', async () => {
    host.openTab(new vscode.TabInputTextDiff(file(`${ACME_101}/src/late-fee.ts`), file(`${ROOT}/billing-api/src/late-fee.ts`)));
    open();
    expect(await copies()).toEqual([
      ['101', 'differs from REF'],
      ['REF', 'this tab · main · up to date'],
    ]);
  });

  it('shows only the copies of the worktrees, with this tab and nothing after it, for a repo that is not in the list of the Reference', async () => {
    host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    open(createExampleDisk(ROOT), createExampleGit(ROOT), ['web-app']);
    expect(await copies()).toEqual([['101', 'this tab']]);
  });

  it('shows only the copies of the worktrees for a repo whose Reference git could not read', async () => {
    host.openTab(text(`${ACME_101}/src/late-fee.ts`));
    open(createExampleDisk(ROOT), { ...createExampleGit(ROOT), readReference: () => Promise.resolve({ kind: 'failed', detail: 'fatal: bad object HEAD' }) });
    expect(await copies()).toEqual([['101', 'this tab']]);
  });

  describe('when the active tab changes', () => {
    it('announces the change when a tab of another file becomes active, and then delivers the file of the new tab, in web-app', async () => {
      host.openTab(text(`${ACME_101}/src/late-fee.ts`));
      open();
      expect((await whereAmI()).rows[0]).toMatchObject({ label: 'src/late-fee.ts', description: 'in billing-api' });

      const announced = vi.fn();
      host.view(VIEW)?.provider.onDidChangeTreeData?.(announced);
      host.openTab(text(`${ACME_201}/src/invoices/filters.tsx`));
      await vi.waitFor(() => expect(announced).toHaveBeenCalledTimes(1));

      expect((await whereAmI()).rows[0]).toMatchObject({ label: 'src/invoices/filters.tsx', description: 'in web-app' });
    });

    it('does not announce a change for a tab that shows the same file again', async () => {
      host.openTab(text(`${ACME_101}/src/late-fee.ts`));
      open();
      await whereAmI();
      const announced = vi.fn();
      host.view(VIEW)?.provider.onDidChangeTreeData?.(announced);
      host.openTab(text(`${ACME_101}/src/late-fee.ts`));
      await whereAmI();
      expect(announced).not.toHaveBeenCalled();
    });

    it('delivers the file of the tab the user goes back to, and the empty view when the last tab closes', async () => {
      const first = host.openTab(text(`${ACME_101}/src/late-fee.ts`));
      open();
      const second = host.openTab(text(`${ACME_201}/src/invoices/filters.tsx`));
      expect((await whereAmI()).rows[0]?.description).toBe('in web-app');
      host.activateTab(first);
      expect((await whereAmI()).rows[0]?.description).toBe('in billing-api');
      host.closeTab(first);
      host.closeTab(second);
      const view = await whereAmI();
      expect([view.rows, view.message, view.description]).toEqual([[], 'Open a file from a repo to see its copies.', '']);
    });

    it('delivers the file that was active when the extension started, without a change of tab', async () => {
      host.openTab(text(`${ACME_201}/src/invoices/filters.tsx`));
      open();
      expect((await whereAmI()).rows[0]).toMatchObject({ label: 'src/invoices/filters.tsx', description: 'in web-app' });
    });
  });

  describe('the id of the row of the file', () => {
    it('changes when another file becomes active, even one that was active before, so that the row the user closed opens again', async () => {
      const first = host.openTab(text(`${ACME_101}/src/late-fee.ts`));
      open();
      const [before] = await firstLevelIds();
      host.openTab(text(`${ACME_101}/src/late-fee.test.ts`));
      const [other] = await firstLevelIds();
      host.activateTab(first);
      const [back] = await firstLevelIds();
      expect(before).toBeDefined();
      expect(other).not.toBe(before);
      expect(back).not.toBe(before);
      expect(back).not.toBe(other);
    });

    it('does not change when a tab shows the same file again', async () => {
      host.openTab(text(`${ACME_101}/src/late-fee.ts`));
      open();
      const [before] = await firstLevelIds();
      host.openTab(text(`${ACME_101}/src/late-fee.ts`));
      expect(await firstLevelIds()).toEqual([before]);
    });
  });

  describe('when the readings of the extension may change what the copies say', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    const settle = async (): Promise<void> => {
      await vi.advanceTimersByTimeAsync(10_000);
    };

    /** An example disk that tells which files were read. */
    function readingDisk(): { disk: DiskPort; read: string[] } {
      const example = createExampleDisk(ROOT);
      const read: string[] = [];
      return { read, disk: { ...example, tryReadBytes: (path) => (read.push(path), example.tryReadBytes(path)) } };
    }

    it('reads the copies again after a reading of the Stories folder, which the focus of the window asks for', async () => {
      host.openTab(text(`${ACME_101}/src/late-fee.ts`));
      const { disk, read } = readingDisk();
      open(disk);
      await settle();
      read.length = 0;
      host.setWindowFocused(true);
      await settle();
      expect(read).toContain(`${ACME_101}/src/late-fee.ts`);
    });

    it('reads the copies again after a reading of the Reference that a change inside it asked for, and not after anything else', async () => {
      host.openTab(text(`${ACME_101}/src/late-fee.ts`));
      const { disk, read } = readingDisk();
      open(disk);
      await settle();
      read.length = 0;
      expect(host.fireWatchers('changed', `${ROOT}/billing-api/src/late-fee.ts`, 'billing-api')).toBe(1);
      await settle();
      expect(read).toContain(`${ROOT}/billing-api/src/late-fee.ts`);
    });

    it('keeps the id of the row of the file through a reading of the Stories folder and of the Reference, with no change of tab', async () => {
      host.openTab(text(`${ACME_101}/src/late-fee.ts`));
      open();
      await settle();
      const [before] = await firstLevelIds();
      host.setWindowFocused(true);
      await settle();
      expect(await firstLevelIds()).toEqual([before]);
      expect(host.fireWatchers('changed', `${ROOT}/billing-api/src/late-fee.ts`, 'billing-api')).toBe(1);
      await settle();
      expect(await firstLevelIds()).toEqual([before]);
    });

    it('announces the change when the Reference gets a new reading that changes what its row says', async () => {
      host.openTab(text(`${ACME_101}/src/late-fee.ts`));
      let defaultBranch = 'main';
      const example = createExampleGit(ROOT);
      open(createExampleDisk(ROOT), {
        ...example,
        readReference: async (path) => {
          const reading = await example.readReference(path);
          return reading.kind === 'repo' ? { ...reading, defaultBranch } : reading;
        },
      });
      await settle();
      expect(await copies()).toEqual([
        ['101', 'this tab · differs from REF'],
        ['REF', 'main · up to date'],
      ]);
      const announced = vi.fn();
      host.view(VIEW)?.provider.onDidChangeTreeData?.(announced);

      defaultBranch = 'master';
      host.fireWatchers('changed', `${ROOT}/billing-api/src/late-fee.ts`, 'billing-api');
      await settle();

      expect(announced).toHaveBeenCalledTimes(1);
      expect((await copies()).at(-1)).toEqual(['REF', 'master · not on master']);
    });
  });

  describe('when the Reference needs action', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    const settle = async (): Promise<void> => {
      await vi.advanceTimersByTimeAsync(10_000);
    };

    /** The example git, with what the Reference of billing-api says about itself changed by `change`. */
    function referenceSaying(change: (reading: Extract<ReferenceReading, { kind: 'repo' }>) => Extract<ReferenceReading, { kind: 'repo' }>): GitPort {
      const example = createExampleGit(ROOT);
      return {
        ...example,
        readReference: async (path) => {
          const reading = await example.readReference(path);
          return reading.kind === 'repo' ? change(reading) : reading;
        },
      };
    }

    const referenceRow = async (): Promise<RowSnapshot | undefined> => (await whereAmI()).rows[0]?.children.at(-1);

    it('gives the row of the Reference with local changes the reason after the default branch, the lock, the label in the color of an error and the reason as tooltip', async () => {
      host.openTab(text(`${ACME_101}/src/late-fee.ts`));
      open(createExampleDisk(ROOT), referenceSaying((reading) => ({ ...reading, localChanges: true })));
      expect(await referenceRow()).toMatchObject({
        contextValue: 'copyReference',
        label: 'REF',
        description: 'main · local changes',
        icon: 'lock',
        iconColor: '',
        labelColor: 'list.errorForeground',
        tooltip: 'local changes',
      });
    });

    it('gives the row of the Reference on a Sub-task branch with local changes the first reason as description and both as tooltip, one on each line', async () => {
      host.openTab(text(`${ACME_101}/src/late-fee.ts`));
      open(createExampleDisk(ROOT), referenceSaying((reading) => ({ ...reading, branch: { kind: 'branch', name: 'ACME-104-audit-log' }, localChanges: true })));
      expect(await referenceRow()).toMatchObject({ description: 'main · on a Sub-task branch', labelColor: 'list.errorForeground', tooltip: 'on a Sub-task branch\nlocal changes' });
    });

    it('says only default branch unknown for a Reference that does not say its default, and starts with this tab when it is the active tab', async () => {
      host.openTab(text(`${ACME_101}/src/late-fee.ts`));
      open(createExampleDisk(ROOT), referenceSaying((reading) => ({ ...reading, defaultBranch: undefined })));
      expect(await referenceRow()).toMatchObject({ description: 'default branch unknown', labelColor: 'list.errorForeground', tooltip: 'default branch unknown' });
      host.openTab(text(`${ROOT}/billing-api/src/late-fee.ts`));
      expect(await referenceRow()).toMatchObject({ description: 'this tab · default branch unknown' });
    });

    it('gives the row of a Reference that is up to date no color and no tooltip', async () => {
      host.openTab(text(`${ACME_101}/src/late-fee.ts`));
      open();
      expect(await referenceRow()).toMatchObject({ description: 'main · up to date', labelColor: '', tooltip: '' });
    });

    it('colors the label when a new reading of the Reference finds it in alert, and takes the color back when it is up to date again', async () => {
      host.openTab(text(`${ACME_101}/src/late-fee.ts`));
      let localChanges = false;
      open(createExampleDisk(ROOT), referenceSaying((reading) => ({ ...reading, localChanges })));
      await settle();
      expect(await referenceRow()).toMatchObject({ labelColor: '' });

      localChanges = true;
      host.fireWatchers('changed', `${ROOT}/billing-api/src/late-fee.ts`, 'billing-api');
      await settle();
      expect(await referenceRow()).toMatchObject({ description: 'main · local changes', labelColor: 'list.errorForeground' });

      localChanges = false;
      host.fireWatchers('changed', `${ROOT}/billing-api/src/late-fee.ts`, 'billing-api');
      await settle();
      expect(await referenceRow()).toMatchObject({ description: 'main · up to date', labelColor: '' });
    });

    it('announces the change of the color of the label to the decorations, so that VS Code asks for it again', async () => {
      host.openTab(text(`${ACME_101}/src/late-fee.ts`));
      let localChanges = false;
      open(createExampleDisk(ROOT), referenceSaying((reading) => ({ ...reading, localChanges })));
      await settle();
      await whereAmI();
      const changed: unknown[] = [];
      for (const provider of host.decorationProviders) provider.onDidChangeFileDecorations?.((change) => changed.push(change));

      localChanges = true;
      host.fireWatchers('changed', `${ROOT}/billing-api/src/late-fee.ts`, 'billing-api');
      await settle();
      const asked = changed.flat().map((uri) => String(uri));
      expect(asked).toContain(vscode.Uri.from({ scheme: 'ticketree', path: '/copyReference' }).toString());
    });
  });

  describe('a copy that exists and cannot be read', () => {
    const REFERENCE_FILE = `${ROOT}/billing-api/src/late-fee.ts`;
    const WORKTREE_FILE = `${ACME_101}/src/late-fee.ts`;

    // The extension reads the copies more than once while it starts, and each reading writes its line: what counts is which lines there are.
    const outputOf = (): Set<string> => new Set(host.outputLines('Ticketree'));

    /** The example disk, with these files that exist and cannot be read. */
    function unreadable(...paths: string[]): DiskPort {
      const example = createExampleDisk(ROOT);
      return { ...example, tryReadBytes: (path) => (paths.includes(path) ? Promise.resolve({ kind: 'failed', detail: 'EACCES: permission denied' }) : example.tryReadBytes(path)) };
    }

    it('stays a row of the view with no differs or same, and the Reference goes on, with no notice on the screen and the path with the error in the output channel', async () => {
      host.openTab(text(REFERENCE_FILE));
      open(unreadable(WORKTREE_FILE));
      expect(await copies()).toEqual([
        ['101', ''],
        ['REF', 'this tab · main · up to date'],
      ]);
      expect(host.messages).toEqual([]);
      expect(outputOf()).toEqual(new Set([`${WORKTREE_FILE}: EACCES: permission denied`]));
    });

    it('gives no copy of a Sub-task differs or same when it is the copy of the Reference that cannot be read, and keeps the row REF with the state of the Reference', async () => {
      host.openTab(text(WORKTREE_FILE));
      open(unreadable(REFERENCE_FILE));
      expect(await copies()).toEqual([
        ['101', 'this tab'],
        ['REF', 'main · up to date'],
      ]);
      expect(host.messages).toEqual([]);
      expect(outputOf()).toEqual(new Set([`${REFERENCE_FILE}: EACCES: permission denied`]));
    });

    it('writes the line at each reading while the failure lasts, and no more once it ends', async () => {
      vi.useFakeTimers();
      try {
        host.openTab(text(WORKTREE_FILE));
        let failing = true;
        const example = createExampleDisk(ROOT);
        open({ ...example, tryReadBytes: (path) => (failing && path === REFERENCE_FILE ? Promise.resolve({ kind: 'failed', detail: 'EACCES: permission denied' }) : example.tryReadBytes(path)) });
        await vi.advanceTimersByTimeAsync(10_000);
        const first = host.outputLines('Ticketree').length;
        expect(first).toBeGreaterThan(0);
        host.fireWatchers('changed', REFERENCE_FILE, 'billing-api');
        await vi.advanceTimersByTimeAsync(10_000);
        const second = host.outputLines('Ticketree').length;
        expect(second).toBeGreaterThan(first);
        expect(outputOf()).toEqual(new Set([`${REFERENCE_FILE}: EACCES: permission denied`]));

        failing = false;
        host.fireWatchers('changed', REFERENCE_FILE, 'billing-api');
        await vi.advanceTimersByTimeAsync(10_000);
        expect(host.outputLines('Ticketree')).toHaveLength(second);
        expect(await copies()).toEqual([
          ['101', 'this tab · differs from REF'],
          ['REF', 'main · up to date'],
        ]);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('when a file changes on the disk', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    const settle = async (): Promise<void> => {
      await vi.advanceTimersByTimeAsync(10_000);
    };

    const WORKTREE_FILE = `${ACME_101}/src/late-fee.ts`;
    const REFERENCE_FILE = `${ROOT}/billing-api/src/late-fee.ts`;
    const SAVED = 'export function lateFee(): number {\n  return 1;\n}\n';

    /** The example disk where the file of ACME-101 starts the same as the one of the Reference. */
    const sameAsReference = (): DiskPort => createExampleDisk(ROOT, { [WORKTREE_FILE]: EXAMPLE_FILES['billing-api/src/late-fee.ts'] ?? '' });

    it('starts with the copy of ACME-101 the same as the Reference, for the tests below', async () => {
      host.openTab(text(WORKTREE_FILE));
      open(sameAsReference());
      expect((await copies())[0]).toEqual(['101', 'this tab · same as REF']);
    });

    it('takes the copy of ACME-101 to differs from REF after the file is saved with another content and the watcher says so, with no change of tab and no command', async () => {
      host.openTab(text(WORKTREE_FILE));
      const disk = sameAsReference();
      open(disk);
      await settle();
      await disk.writeText(WORKTREE_FILE, SAVED);
      expect(host.fireWatchers('changed', WORKTREE_FILE)).toBeGreaterThan(0);
      await settle();
      expect((await copies())[0]).toEqual(['101', 'this tab · differs from REF']);
    });

    it('does it as well when the file was already changed, so that the number of changed files of the worktree stays what it was', async () => {
      host.openTab(text(WORKTREE_FILE));
      const disk = createExampleDisk(ROOT);
      open(disk);
      await settle();
      const [before] = await copies();
      expect(before).toEqual(['101', 'this tab · differs from REF']);
      // The saved file now has the content of the Reference: the worktree status the example git gives is the same, yet the copies are not.
      await disk.writeText(WORKTREE_FILE, EXAMPLE_FILES['billing-api/src/late-fee.ts'] ?? '');
      host.fireWatchers('changed', WORKTREE_FILE);
      await settle();
      expect((await copies())[0]).toEqual(['101', 'this tab · same as REF']);
    });

    it('reads after a second of silence of the worktree, not at each notice of a burst', async () => {
      host.openTab(text(WORKTREE_FILE));
      const disk = sameAsReference();
      open(disk);
      await settle();
      await disk.writeText(WORKTREE_FILE, SAVED);
      host.fireWatchers('changed', WORKTREE_FILE);
      await vi.advanceTimersByTimeAsync(900);
      expect((await copies())[0]).toEqual(['101', 'this tab · same as REF']);
      host.fireWatchers('changed', WORKTREE_FILE);
      await vi.advanceTimersByTimeAsync(900);
      expect((await copies())[0]).toEqual(['101', 'this tab · same as REF']);
      await vi.advanceTimersByTimeAsync(200);
      expect((await copies())[0]).toEqual(['101', 'this tab · differs from REF']);
    });

    it('takes the copies of the Sub-tasks to differs from REF when a change inside the folder of the Reference says so', async () => {
      host.openTab(text(WORKTREE_FILE));
      const disk = sameAsReference();
      open(disk);
      await settle();
      await disk.writeText(REFERENCE_FILE, SAVED);
      expect(host.fireWatchers('changed', REFERENCE_FILE, 'billing-api')).toBe(1);
      await settle();
      expect((await copies())[0]).toEqual(['101', 'this tab · differs from REF']);
    });

    it('keeps the id of the row of the file when the disk is read again', async () => {
      host.openTab(text(WORKTREE_FILE));
      const disk = sameAsReference();
      open(disk);
      await settle();
      const [before] = await firstLevelIds();
      await disk.writeText(WORKTREE_FILE, SAVED);
      host.fireWatchers('changed', WORKTREE_FILE);
      await settle();
      expect((await copies())[0]).toEqual(['101', 'this tab · differs from REF']);
      expect(await firstLevelIds()).toEqual([before]);
    });
  });

  it('stops following the tabs once the extension is disposed', () => {
    const context = open();
    const announced = vi.fn();
    host.view(VIEW)?.provider.onDidChangeTreeData?.(announced);
    for (const subscription of context.subscriptions) subscription.dispose();
    expect(() => host.openTab(text(`${ACME_101}/src/late-fee.ts`))).not.toThrow();
    expect(announced).not.toHaveBeenCalled();
  });
});

describe('the Where am I view, read from the sandbox', () => {
  let folder: string;
  let sandbox: Sandbox;
  // The machine's git configuration never counts (CODING_STANDARDS.md 15).
  const git = createNodeGit({ env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' } });

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-where-am-i-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  const acme101 = (): string => sandbox.worktree('ACME-100', 'ACME-101', 'billing-api');

  async function opened(path: string): Promise<RowSnapshot | undefined> {
    host.openTab(text(path));
    host.setWorkspaceFolders([sandbox.workspace]);
    host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
    start(host.createContext(), { disk: createNodeDisk(), git });
    return (await whereAmI()).rows[0];
  }

  it('gives src/late-fee.ts of the worktree of ACME-101 as the file in billing-api, with the copy of ACME-101 and then the Reference, as DESIGN.md draws them', async () => {
    const active = await opened(`${acme101()}/src/late-fee.ts`);
    expect(active).toMatchObject({ contextValue: 'activeFile', label: 'src/late-fee.ts', description: 'in billing-api' });
    expect(active?.children.map((row) => [row.contextValue, row.label, row.icon, row.iconColor, row.description])).toEqual([
      ['copySubtask', '101', 'circle-filled', 'ticketree.storyBlue', 'this tab · differs from REF'],
      ['copyReference', 'REF', 'lock', '', 'main · up to date'],
    ]);
  });

  it('gives the file open from the Reference this tab on the Reference and differs from REF on ACME-101', async () => {
    const active = await opened(`${sandbox.reference('billing-api')}/src/late-fee.ts`);
    expect(active?.children.map((row) => [row.label, row.description])).toEqual([
      ['101', 'differs from REF'],
      ['REF', 'this tab · main · up to date'],
    ]);
  });

  it('gives src/late-fee.test.ts, which only the worktree has, one row, this tab and not in REF, and no row of the Reference', async () => {
    const active = await opened(`${acme101()}/src/late-fee.test.ts`);
    expect(active?.children.map((row) => [row.contextValue, row.label, row.description])).toEqual([['copySubtask', '101', 'this tab · not in REF']]);
  });

  it('gives the spec.md of the Story ACME-100 no rows and the text of an empty view', async () => {
    host.openTab(text(`${sandbox.storiesRoot}/ACME-100/spec.md`));
    host.setWorkspaceFolders([sandbox.workspace]);
    host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
    start(host.createContext(), { disk: createNodeDisk(), git });
    const view = await whereAmI();
    expect([view.rows, view.message]).toEqual([[], 'Open a file from a repo to see its copies.']);
  });
});
