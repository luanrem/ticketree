import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import manifest from '../../package.json';
import { buildSandbox, REFERENCE_REPOS, type Sandbox } from '../../scripts/sandbox.ts';
import { editorTitleActions, paletteCommands } from '../../sim/host/manifest.ts';
import { findRow, readView, treeRow, type RowSnapshot, type ViewSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { EXAMPLE_FILES } from '../../sim/ports/example-files.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { fetchedAt } from '../../sim/ports/fetched-at.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createTurnedOn } from '../../sim/turned-on.ts';
import { host } from '../../sim/vscode/host.ts';
import { COMPARE_COPY, COMPARE_WITH_REFERENCE, OPEN_COPY, OPEN_IN_REFERENCE, REFERENCE_COPY_KEY } from '../core/copy-target.ts';
import type { DiskPort, GitPort, ReferenceReading } from '../core/ports.ts';
import type { Row } from '../core/row.ts';
import { createNodeDisk } from '../node/disk.ts';
import { createNodeGit } from '../node/git.ts';
import { start } from './start.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';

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
  start(context, { disk, git: fetchedAt(git), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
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
      command: 'ticketree.openCopy',
    });
    expect(reference).toMatchObject({ contextValue: 'copyReference', label: 'REF', icon: 'lock', iconColor: '', description: 'main · up to date', tooltip: '', collapsible: 'none', command: 'ticketree.openCopy' });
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
      host.setWindowFocused(false);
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
      host.setWindowFocused(false);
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

    it('gives the row of the Reference with local commits the reason after the default branch, as the tooltip, with the label in the color of an error', async () => {
      host.openTab(text(`${ACME_101}/src/late-fee.ts`));
      open(createExampleDisk(ROOT), referenceSaying((reading) => ({ ...reading, localCommits: 2 })));
      expect(await referenceRow()).toMatchObject({ contextValue: 'copyReference', description: 'main · local commits', labelColor: 'list.errorForeground', tooltip: 'local commits' });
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

  describe('when the extension is turned off with a reading under way', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    /** Turns the extension on with a reading of a tab that waits for the disk, and one more asked after it, for a tab that flips the context key; turns it off and lets the disk answer. What reached the disk and `setContext` after the turning off, and what the window and the tree were told. */
    async function readingsWaitingWhenTurnedOff(queueSecond: boolean): Promise<{ read: number; keys: number; changes: number; treeChanges: number }> {
      const disk = createExampleDisk(ROOT);
      let read = 0;
      let release: () => void = () => undefined;
      const held = new Promise<void>((resolve) => (release = resolve));
      let holding = false;
      const counting = async <T>(answer: () => Promise<T>): Promise<T> => {
        read++;
        if (holding) await held;
        return answer();
      };
      host.openTab(text(`${ACME_101}/src/late-fee.ts`));
      const context = open({
        ...disk,
        readText: (path) => counting(() => disk.readText(path)),
        tryReadText: (path) => counting(() => disk.tryReadText(path)),
        tryReadBytes: (path) => counting(() => disk.tryReadBytes(path)),
      });
      await vi.advanceTimersByTimeAsync(10_000);
      expect(host.contextKeys[REFERENCE_COPY_KEY]).toBe(true);
      read = 0;

      // The first reading gets to the disk with a tab that has no copy in the Reference, so its key is false and it waits there.
      holding = true;
      host.openTab(text(`${ACME_101}/src/late-fee.test.ts`));
      await vi.advanceTimersByTimeAsync(1000);
      expect(read).toBeGreaterThan(0);
      if (queueSecond) {
        // The one after it asks for the key to be true again: a reading that came to be read would set it.
        host.openTab(text(`${ACME_101}/src/late-fee.ts`));
        await vi.advanceTimersByTimeAsync(1000);
      }
      const changes = { count: 0 };
      host.onDidChange(() => changes.count++);
      const treeChanges = { count: 0 };
      host.view(VIEW)?.provider.onDidChangeTreeData?.(() => treeChanges.count++);
      const keysBefore = host.executedCommands.filter((asked) => asked.command === 'setContext').length;
      // Without the first one, which stops the ports: it is the reader itself that must not read, not the ports that do not answer.
      for (const subscription of context.subscriptions.slice(1)) subscription.dispose();
      const readBefore = read;
      release();
      await vi.advanceTimersByTimeAsync(10_000);
      return { read: read - readBefore, keys: host.executedCommands.filter((asked) => asked.command === 'setContext').length - keysBefore, changes: changes.count, treeChanges: treeChanges.count };
    }

    it('does not read the disk, nor set the key of the buttons, nor tell the tree, for a reading that comes to its turn after the extension was turned off', async () => {
      const alone = await readingsWaitingWhenTurnedOff(false);
      host.reset();
      host.loadConfigurationDefaults(manifest);
      const withQueued = await readingsWaitingWhenTurnedOff(true);

      expect(withQueued.read).toBe(alone.read);
      expect(withQueued.keys).toBe(alone.keys);
      expect(withQueued.treeChanges).toBe(0);
      expect(withQueued.changes).toBe(alone.changes);
    });
  });
});

describe('the buttons and the click of the copies', () => {
  const WORKTREE_FILE = `${ACME_101}/src/late-fee.ts`;
  const REFERENCE_FILE = `${ROOT}/billing-api/src/late-fee.ts`;
  const OPEN = { command: 'ticketree.openCopy', title: 'Open', icon: 'go-to-file' };
  const COMPARE = { command: 'ticketree.compareCopy', title: 'Compare with Reference', icon: 'diff' };

  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  async function snapshot(label: string): Promise<RowSnapshot> {
    const found = findRow((await whereAmI()).rows, label);
    if (!found) throw new Error(`no row ${label}`);
    return found;
  }

  /** Acts as the user pressing a button of the row: its command, with the row as the only argument. */
  async function press(button: { command: string }, label: string): Promise<void> {
    await vscode.commands.executeCommand(button.command, await treeRow(VIEW, label));
  }

  /** Acts as the user clicking the row. */
  async function click(label: string): Promise<void> {
    const row = await snapshot(label);
    if (!row.command) throw new Error(`the row ${label} has no command`);
    await vscode.commands.executeCommand(row.command, ...row.commandArguments);
  }

  const opensAsked = (): { target: vscode.Uri; options: { viewColumn?: number; preview?: boolean; selection?: vscode.Range } }[] =>
    host.executedCommands.filter((asked) => asked.command === 'vscode.open').map(({ args }) => ({ target: args[0] as vscode.Uri, options: args[1] as never }));

  const diffsAsked = (): { left: vscode.Uri; right: vscode.Uri; title: unknown; options: { preview?: boolean; selection?: vscode.Range } }[] =>
    host.executedCommands.filter((asked) => asked.command === 'vscode.diff').map(({ args }) => ({ left: args[0] as vscode.Uri, right: args[1] as vscode.Uri, title: args[2], options: args[3] as never }));

  /** The start of a line, as the selection of an editor that has the cursor there. */
  const startOf = (line: number): { start: [number, number]; end: [number, number] } => ({ start: [line, 0], end: [line, 0] });
  const asLine = (range: vscode.Range | undefined): { start: [number, number]; end: [number, number] } | undefined =>
    range && { start: [range.start.line, range.start.character], end: [range.end.line, range.end.character] };

  describe('the buttons', () => {
    it('gives the copy of a Sub-task the buttons Open and Compare with Reference, in that order, with the icons go-to-file and diff', async () => {
      host.openTab(text(WORKTREE_FILE));
      open();
      expect((await snapshot('101')).actions).toEqual([OPEN, COMPARE]);
    });

    it('gives the copy of the Reference only the button Open', async () => {
      host.openTab(text(WORKTREE_FILE));
      open();
      expect((await snapshot('REF')).actions).toEqual([OPEN]);
    });

    it('gives the row of the file no button', async () => {
      host.openTab(text(WORKTREE_FILE));
      open();
      expect((await snapshot('src/late-fee.ts')).actions).toEqual([]);
    });

    it('gives the buttons the id and the tooltip the core names, so that the row, the manifest and the command are the same', async () => {
      host.openTab(text(WORKTREE_FILE));
      open();
      expect((await snapshot('101')).actions.map(({ command, title }) => [command, title])).toEqual([OPEN_COPY, COMPARE_COPY].map(({ command, title }) => [command, title]));
    });

    it('gives the buttons to the copy of the active tab as well, and to the one that is the same as REF', async () => {
      host.openTab(text(WORKTREE_FILE));
      open(createExampleDisk(ROOT, { [WORKTREE_FILE]: EXAMPLE_FILES['billing-api/src/late-fee.ts'] ?? '' }));
      const row = await snapshot('101');
      expect([row.description, row.actions]).toEqual(['this tab · same as REF', [OPEN, COMPARE]]);
    });

    it('gives the copy of a Sub-task that is not the active tab the buttons too', async () => {
      host.openTab(text(REFERENCE_FILE));
      open();
      const row = await snapshot('101');
      expect([row.description, row.actions]).toEqual(['differs from REF', [OPEN, COMPARE]]);
    });

    it('gives the buttons to a copy that cannot be read', async () => {
      host.openTab(text(WORKTREE_FILE));
      const example = createExampleDisk(ROOT);
      open({ ...example, tryReadBytes: (path) => (path === WORKTREE_FILE ? Promise.resolve({ kind: 'failed', detail: 'EACCES: permission denied' }) : example.tryReadBytes(path)) });
      expect((await snapshot('101')).actions).toEqual([OPEN, COMPARE]);
    });

    it('gives the copy of a repo with no Reference only the button Open', async () => {
      host.openTab(text(WORKTREE_FILE));
      open(createExampleDisk(ROOT), createExampleGit(ROOT), []);
      expect((await snapshot('101')).actions).toEqual([OPEN]);
    });

    it('gives the copy of a file that the Reference does not have, src/late-fee.test.ts, only the button Open, and the type stays copySubtask', async () => {
      host.openTab(text(`${ACME_101}/src/late-fee.test.ts`));
      open();
      const row = await snapshot('101');
      expect([row.contextValue.split('.')[0], row.actions]).toEqual(['copySubtask', [OPEN]]);
    });
  });

  describe('the click', () => {
    it('makes the click on the copy of a Sub-task and on the copy of the Reference run the command Open with the row, the one of the button', async () => {
      host.openTab(text(WORKTREE_FILE));
      open();
      for (const label of ['101', 'REF']) {
        const row = await snapshot(label);
        expect([row.command, row.commandArguments]).toEqual([OPEN_COPY.command, [await treeRow(VIEW, label)]]);
      }
    });

    it('gives the row of the file no command: the click does nothing', async () => {
      host.openTab(text(WORKTREE_FILE));
      open();
      expect(await snapshot('src/late-fee.ts')).toMatchObject({ command: '', commandArguments: [] });
    });

    it('opens the copy of the row when the row is clicked', async () => {
      host.openTab(text(WORKTREE_FILE));
      open();
      await click('REF');
      expect(opensAsked().map((asked) => asked.target.toString())).toEqual([`file://${REFERENCE_FILE}`]);
    });
  });

  describe('Open', () => {
    it('asks VS Code to open the file of the Reference, in the active column, as a preview, with the selection at the start of line 2, with the cursor on line 2 of the file of ACME-101', async () => {
      host.openTab(text(WORKTREE_FILE));
      host.setActiveTextEditor(WORKTREE_FILE, { line: 1, character: 7 });
      open();
      await press(OPEN, 'REF');
      const [asked, ...more] = opensAsked();
      expect(more).toEqual([]);
      expect(asked?.target.toString()).toBe(`file://${REFERENCE_FILE}`);
      expect([asked?.options.viewColumn, asked?.options.preview, asLine(asked?.options.selection)]).toEqual([vscode.ViewColumn.Active, true, startOf(1)]);
    });

    it('asks VS Code to open the file of the worktree when the button is the one of the copy of ACME-101', async () => {
      host.openTab(text(REFERENCE_FILE));
      host.setActiveTextEditor(REFERENCE_FILE, { line: 2 });
      open();
      await press(OPEN, '101');
      expect(opensAsked().map(({ target, options }) => [target.toString(), asLine(options.selection)])).toEqual([[`file://${WORKTREE_FILE}`, startOf(2)]]);
    });

    it('goes to the last line of the copy when the cursor is on a line after the end of it: the Reference has 4 lines, and the cursor is on the line 9', async () => {
      host.openTab(text(WORKTREE_FILE));
      host.setActiveTextEditor(WORKTREE_FILE, { line: 9 });
      open();
      await press(OPEN, 'REF');
      expect(asLine(opensAsked()[0]?.options.selection)).toEqual(startOf(3));
    });

    it('goes to the first line when there is no text editor active, even with the tab of a file open', async () => {
      host.openTab(text(WORKTREE_FILE));
      open();
      await press(OPEN, 'REF');
      expect(asLine(opensAsked()[0]?.options.selection)).toEqual(startOf(0));
    });

    it('goes to the line of the cursor when the copy could not be read', async () => {
      host.openTab(text(WORKTREE_FILE));
      host.setActiveTextEditor(WORKTREE_FILE, { line: 40 });
      const example = createExampleDisk(ROOT);
      open({ ...example, tryReadBytes: (path) => (path === REFERENCE_FILE ? Promise.resolve({ kind: 'failed', detail: 'EACCES: permission denied' }) : example.tryReadBytes(path)) });
      await press(OPEN, 'REF');
      expect(asLine(opensAsked()[0]?.options.selection)).toEqual(startOf(40));
    });

    it('writes nothing: no file and no notice, from the buttons and from the click', async () => {
      host.openTab(text(WORKTREE_FILE));
      const writes: string[] = [];
      const example = createExampleDisk(ROOT);
      open({ ...example, writeText: (path) => (writes.push(path), Promise.resolve()) });
      // The extension writes its own files while it starts; what counts is what the commands add.
      await whereAmI();
      const before = [...writes];
      await press(OPEN, 'REF');
      await press(COMPARE, '101');
      await click('101');
      expect([writes, host.messages]).toEqual([before, []]);
    });
  });

  describe('Compare with Reference', () => {
    it('asks VS Code for a diff of the file of the Reference on the left and the file of the worktree on the right, with the title late-fee.ts (REF ↔ 101), as a preview, with the selection on the line of the cursor', async () => {
      host.openTab(text(REFERENCE_FILE));
      host.setActiveTextEditor(REFERENCE_FILE, { line: 1 });
      open();
      await press(COMPARE, '101');
      const [asked, ...more] = diffsAsked();
      expect(more).toEqual([]);
      expect([asked?.left.toString(), asked?.right.toString(), asked?.title]).toEqual([`file://${REFERENCE_FILE}`, `file://${WORKTREE_FILE}`, 'late-fee.ts (REF ↔ 101)']);
      expect([asked?.options.preview, asLine(asked?.options.selection)]).toEqual([true, startOf(1)]);
    });

    it('takes the file of the Reference as it is on the disk, not an address of the extension, so that the lock of the setting holds it', async () => {
      host.openTab(text(WORKTREE_FILE));
      open();
      await press(COMPARE, '101');
      expect(diffsAsked()[0]?.left.scheme).toBe('file');
    });

    it('goes to the last line of the copy of the worktree, which has 6 lines, when the cursor is on a line after the end of it', async () => {
      host.openTab(text(WORKTREE_FILE));
      host.setActiveTextEditor(WORKTREE_FILE, { line: 30 });
      open();
      await press(COMPARE, '101');
      expect(asLine(diffsAsked()[0]?.options.selection)).toEqual(startOf(5));
    });

    it('goes to the first line when there is no text editor active', async () => {
      host.openTab(text(WORKTREE_FILE));
      open();
      await press(COMPARE, '101');
      expect(asLine(diffsAsked()[0]?.options.selection)).toEqual(startOf(0));
    });
  });

  it('registers the commands of the buttons of the rows, of the top of the editor, of the title of the Stories view and of the First run, and no other', async () => {
    host.openTab(text(WORKTREE_FILE));
    open();
    expect((await vscode.commands.getCommands()).filter((command) => command.startsWith('ticketree.')).sort()).toEqual([
      'ticketree.abortUpdate',
      'ticketree.addExistingSubtask',
      'ticketree.addExtraRepo',
      'ticketree.addStory',
      'ticketree.chooseReferenceRepos',
      'ticketree.commit',
      'ticketree.compareCopy',
      'ticketree.compareWithReference',
      'ticketree.copyCommitCommand',
      'ticketree.createPr',
      'ticketree.diagnose',
      'ticketree.finishUpdate',
      'ticketree.install',
      'ticketree.openCopy',
      'ticketree.openDiff',
      'ticketree.openInJira',
      'ticketree.openInReference',
      'ticketree.openLink',
      'ticketree.pull',
      'ticketree.push',
      'ticketree.runSetupAgain',
      'ticketree.setDocLink',
      'ticketree.setTitle',
      'ticketree.startSubtask',
      'ticketree.storyMore',
      'ticketree.syncAll',
      'ticketree.syncStory',
      'ticketree.syncSubtask',
      'ticketree.undoUpdate',
      'ticketree.unshallow',
      'ticketree.update',
      'ticketree.updateStory',
    ]);
  });

  it('does nothing for a row that has no copy to open', async () => {
    host.openTab(text(WORKTREE_FILE));
    open();
    await press(OPEN, 'src/late-fee.ts');
    await press(COMPARE, 'src/late-fee.ts');
    expect([opensAsked(), diffsAsked()]).toEqual([[], []]);
  });
});

describe('the buttons at the top of the editor', () => {
  const WORKTREE_FILE = `${ACME_101}/src/late-fee.ts`;
  const REFERENCE_FILE = `${ROOT}/billing-api/src/late-fee.ts`;
  const OPEN_BUTTON = { command: 'ticketree.openInReference', title: 'Open in Reference', icon: 'go-to-file' };
  const COMPARE_BUTTON = { command: 'ticketree.compareWithReference', title: 'Compare with Reference', icon: 'diff' };

  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  /** The value of the context key once the view has read the active tab. */
  async function key(): Promise<unknown> {
    await whereAmI();
    return host.contextKeys[REFERENCE_COPY_KEY];
  }

  /** What the manifest shows at the top of the editor, and what the palette offers of the extension, with the context keys as they are. */
  const atTheTop = (): unknown[] => editorTitleActions(manifest, host.contextKeys);
  // Sync all repos is always in the palette; these tests are about the two commands of the top of the editor, which come and go.
  const inThePalette = (): string[] =>
    paletteCommands(manifest, host.contextKeys)
      .map((action) => action.command)
      .filter((command) => command.startsWith('ticketree.') && command !== 'ticketree.syncAll')
      .sort();

  const opensAsked = (): { target: vscode.Uri; options: { viewColumn?: number; preview?: boolean; selection?: vscode.Range } }[] =>
    host.executedCommands.filter((asked) => asked.command === 'vscode.open').map(({ args }) => ({ target: args[0] as vscode.Uri, options: args[1] as never }));

  const diffsAsked = (): { left: vscode.Uri; right: vscode.Uri; title: unknown; options: { preview?: boolean; selection?: vscode.Range } }[] =>
    host.executedCommands.filter((asked) => asked.command === 'vscode.diff').map(({ args }) => ({ left: args[0] as vscode.Uri, right: args[1] as vscode.Uri, title: args[2], options: args[3] as never }));

  const startOf = (line: number): { start: [number, number]; end: [number, number] } => ({ start: [line, 0], end: [line, 0] });
  const asLine = (range: vscode.Range | undefined): { start: [number, number]; end: [number, number] } | undefined =>
    range && { start: [range.start.line, range.start.character], end: [range.end.line, range.end.character] };

  describe('the context key', () => {
    it('is true with src/late-fee.ts of ACME-101 active, which the Reference has', async () => {
      host.openTab(text(WORKTREE_FILE));
      open();
      expect(await key()).toBe(true);
    });

    it('is false with src/late-fee.test.ts of ACME-101 active, which the Reference does not have', async () => {
      host.openTab(text(`${ACME_101}/src/late-fee.test.ts`));
      open();
      expect(await key()).toBe(false);
    });

    it('is false with a file of a repo that has no Reference', async () => {
      host.openTab(text(WORKTREE_FILE));
      open(createExampleDisk(ROOT), createExampleGit(ROOT), ['web-app']);
      expect(await key()).toBe(false);
    });

    it('is false with a file of the Reference active', async () => {
      host.openTab(text(REFERENCE_FILE));
      open();
      expect(await key()).toBe(false);
    });

    it('is false with the spec.md of the Story ACME-100, which is of nobody', async () => {
      host.openTab(text(`${STORIES}/ACME-100/spec.md`));
      open();
      expect(await key()).toBe(false);
    });

    it('is false with no tab, and is set at the start, not left out', async () => {
      open();
      expect(await key()).toBe(false);
    });

    it('is true with the file of ACME-101 on the right side of a comparison, and false with the one of the Reference on the right side', async () => {
      host.openTab(new vscode.TabInputTextDiff(file(REFERENCE_FILE), file(WORKTREE_FILE)));
      open();
      expect(await key()).toBe(true);
      host.openTab(new vscode.TabInputTextDiff(file(WORKTREE_FILE), file(REFERENCE_FILE)));
      await vi.waitFor(async () => expect(await key()).toBe(false));
    });

    it('follows the active tab: it changes with each change of tab and when the last tab closes', async () => {
      const first = host.openTab(text(WORKTREE_FILE));
      open();
      expect(await key()).toBe(true);
      const second = host.openTab(text(`${ACME_101}/src/late-fee.test.ts`));
      await vi.waitFor(async () => expect(await key()).toBe(false));
      host.activateTab(first);
      await vi.waitFor(async () => expect(await key()).toBe(true));
      host.closeTab(first);
      host.closeTab(second);
      await vi.waitFor(async () => expect(await key()).toBe(false));
    });

    it('writes a line of the output channel and keeps the rows when VS Code refuses the context key, and sets it at the next reading', async () => {
      host.openTab(text(WORKTREE_FILE));
      host.failContextKeys('no context');
      open();
      expect((await copies()).map(([label]) => label)).toEqual(['101', 'REF']);
      expect(host.outputLines('Ticketree')).toContain('Could not set the context of the buttons at the top of the editor: no context');
      host.failContextKeys(undefined);
      host.openTab(text(`${ACME_101}/src/late-fee.test.ts`));
      host.openTab(text(WORKTREE_FILE));
      await vi.waitFor(async () => expect(await key()).toBe(true));
    });

    describe('with the address of a remote in the error', () => {
      const TWO_LINES = "fatal: unable to access 'https://user:token@example.test/web-app.git/'\nhint: check the address";
      const CLEAN = "fatal: unable to access 'https://example.test/web-app.git/'";

      it('writes one line with no user and no password when VS Code refuses the context key with an error of two lines', async () => {
        host.openTab(text(WORKTREE_FILE));
        host.failContextKeys(TWO_LINES);
        open();
        await copies();
        const lines = host.outputLines('Ticketree').filter((line) => line.startsWith('Could not set the context of the buttons'));
        // The key is tried again at each reading, so the same line may come more than once.
        expect([...new Set(lines)]).toEqual([`Could not set the context of the buttons at the top of the editor: ${CLEAN}`]);
      });

      it('writes one line with no user and no password when the copies of the active file cannot be read, with an error of two lines', async () => {
        host.openTab(text(WORKTREE_FILE));
        open({ ...createExampleDisk(ROOT), tryReadBytes: () => Promise.reject(new Error(TWO_LINES)) });
        await key();
        const lines = host.outputLines('Ticketree').filter((line) => line.startsWith('Could not read the copies'));
        expect(lines).toEqual([`Could not read the copies of the active file: ${CLEAN}`]);
      });
    });

    it('is false when the copies could not be read at all', async () => {
      host.openTab(text(WORKTREE_FILE));
      const disk = createExampleDisk(ROOT);
      open({ ...disk, tryReadBytes: () => Promise.reject(new Error('EIO')) });
      expect(await key()).toBe(false);
    });
  });

  describe('which buttons show and which commands the palette offers', () => {
    const ROW_COMMANDS = ['ticketree.compareCopy', 'ticketree.openCopy', 'ticketree.openDiff'];

    it('shows both buttons and offers both commands with src/late-fee.ts of ACME-101 active', async () => {
      host.openTab(text(WORKTREE_FILE));
      open();
      await key();
      expect(atTheTop()).toEqual([OPEN_BUTTON, COMPARE_BUTTON]);
      expect(inThePalette()).toEqual(['ticketree.compareWithReference', 'ticketree.openInReference']);
      expect(inThePalette()).not.toEqual(expect.arrayContaining(ROW_COMMANDS));
    });

    it('offers the two commands in the palette with the prefix Ticketree: and shows the buttons at the top of the editor with the title alone', async () => {
      host.openTab(text(WORKTREE_FILE));
      open();
      await key();
      const titles = paletteCommands(manifest, host.contextKeys)
        .filter((action) => action.command.startsWith('ticketree.') && action.command !== 'ticketree.syncAll')
        .map((action) => action.title)
        .sort();
      expect(titles).toEqual(['Ticketree: Compare with Reference', 'Ticketree: Open in Reference']);
      expect(atTheTop().map((button) => (button as { title: string }).title)).toEqual(['Open in Reference', 'Compare with Reference']);
    });

    it.each<[string, string]>([
      ['src/late-fee.test.ts of ACME-101', `${ACME_101}/src/late-fee.test.ts`],
      ['a file of the Reference', REFERENCE_FILE],
      ['the spec.md of the Story', `${STORIES}/ACME-100/spec.md`],
    ])('shows no button and offers neither command with %s active', async (_name, path) => {
      host.openTab(text(path));
      open();
      await key();
      expect(atTheTop()).toEqual([]);
      expect(inThePalette()).toEqual([]);
    });

    it('shows no button and offers neither command with no tab', async () => {
      open();
      await key();
      expect(atTheTop()).toEqual([]);
      expect(inThePalette()).toEqual([]);
    });

    it('shows no button with a file of a repo that has no Reference', async () => {
      host.openTab(text(WORKTREE_FILE));
      open(createExampleDisk(ROOT), createExampleGit(ROOT), ['web-app']);
      await key();
      expect(atTheTop()).toEqual([]);
    });

    it('offers no command of the buttons of the rows in the palette, and no other command of the extension', async () => {
      host.openTab(text(WORKTREE_FILE));
      open();
      await key();
      expect(paletteCommands(manifest, host.contextKeys).map((action) => action.command).filter((command) => ROW_COMMANDS.includes(command))).toEqual([]);
    });
  });

  describe('Open in Reference', () => {
    it('asks VS Code to open the file of the Reference, in the active column, as a preview, at the start of line 2, with the cursor on line 2 of the file of ACME-101', async () => {
      host.openTab(text(WORKTREE_FILE));
      host.setActiveTextEditor(WORKTREE_FILE, { line: 1, character: 7 });
      open();
      await key();
      await vscode.commands.executeCommand(OPEN_IN_REFERENCE.command);
      const [asked, ...more] = opensAsked();
      expect(more).toEqual([]);
      expect(asked?.target.toString()).toBe(`file://${REFERENCE_FILE}`);
      expect([asked?.options.viewColumn, asked?.options.preview, asLine(asked?.options.selection)]).toEqual([vscode.ViewColumn.Active, true, startOf(1)]);
    });

    it('goes to the last line of the Reference, which has 4 lines, when the cursor is on a line after the end of it', async () => {
      host.openTab(text(WORKTREE_FILE));
      host.setActiveTextEditor(WORKTREE_FILE, { line: 9 });
      open();
      await key();
      await vscode.commands.executeCommand(OPEN_IN_REFERENCE.command);
      expect(asLine(opensAsked()[0]?.options.selection)).toEqual(startOf(3));
    });

    it('goes to the first line when there is no text editor active', async () => {
      host.openTab(text(WORKTREE_FILE));
      open();
      await key();
      await vscode.commands.executeCommand(OPEN_IN_REFERENCE.command);
      expect(asLine(opensAsked()[0]?.options.selection)).toEqual(startOf(0));
    });

    it('does the same as the button Open of the row REF', async () => {
      host.openTab(text(WORKTREE_FILE));
      host.setActiveTextEditor(WORKTREE_FILE, { line: 2 });
      open();
      await key();
      const reference = ((await host.view(VIEW)?.provider.getChildren(undefined)) as Row[])[0]?.children.find((row) => row.label === 'REF');
      await vscode.commands.executeCommand(OPEN_COPY.command, reference);
      await vscode.commands.executeCommand(OPEN_IN_REFERENCE.command);
      const [fromRow, fromEditor] = opensAsked();
      expect([fromEditor?.target.toString(), fromEditor?.options.viewColumn, fromEditor?.options.preview, asLine(fromEditor?.options.selection)]).toEqual([
        fromRow?.target.toString(),
        fromRow?.options.viewColumn,
        fromRow?.options.preview,
        asLine(fromRow?.options.selection),
      ]);
    });

    it('opens nothing when the active file has no copy in the Reference', async () => {
      host.openTab(text(`${ACME_101}/src/late-fee.test.ts`));
      open();
      await key();
      await vscode.commands.executeCommand(OPEN_IN_REFERENCE.command);
      expect(opensAsked()).toEqual([]);
    });

    it('opens the Reference of the file on the right side of a comparison', async () => {
      host.openTab(new vscode.TabInputTextDiff(file(REFERENCE_FILE), file(WORKTREE_FILE)));
      open();
      await key();
      await vscode.commands.executeCommand(OPEN_IN_REFERENCE.command);
      expect(opensAsked().map(({ target }) => target.toString())).toEqual([`file://${REFERENCE_FILE}`]);
    });
  });

  describe('Compare with Reference', () => {
    it('asks VS Code for a diff of the Reference on the left and the worktree on the right, titled late-fee.ts (REF ↔ 101), as a preview, with the selection on line 2', async () => {
      host.openTab(text(WORKTREE_FILE));
      host.setActiveTextEditor(WORKTREE_FILE, { line: 1 });
      open();
      await key();
      await vscode.commands.executeCommand(COMPARE_WITH_REFERENCE.command);
      const [asked, ...more] = diffsAsked();
      expect(more).toEqual([]);
      expect([asked?.left.toString(), asked?.right.toString(), asked?.title]).toEqual([`file://${REFERENCE_FILE}`, `file://${WORKTREE_FILE}`, 'late-fee.ts (REF ↔ 101)']);
      expect([asked?.options.preview, asLine(asked?.options.selection)]).toEqual([true, startOf(1)]);
    });

    it('goes to the last line of the copy of the worktree, which has 6 lines, when the cursor is on a line after the end of it', async () => {
      host.openTab(text(WORKTREE_FILE));
      host.setActiveTextEditor(WORKTREE_FILE, { line: 30 });
      open();
      await key();
      await vscode.commands.executeCommand(COMPARE_WITH_REFERENCE.command);
      expect(asLine(diffsAsked()[0]?.options.selection)).toEqual(startOf(5));
    });

    it('compares the copy of the active tab, not another Sub-task', async () => {
      host.openTab(text(`${ACME_201}/src/invoices/filters.tsx`));
      host.openTab(text(WORKTREE_FILE));
      open(createExampleDisk(ROOT), createExampleGit(ROOT));
      await key();
      await vscode.commands.executeCommand(COMPARE_WITH_REFERENCE.command);
      expect(diffsAsked().map(({ right }) => right.toString())).toEqual([`file://${WORKTREE_FILE}`]);
    });

    it('opens nothing for a file of the Reference, which has nothing to compare with', async () => {
      host.openTab(text(REFERENCE_FILE));
      open();
      await key();
      await vscode.commands.executeCommand(COMPARE_WITH_REFERENCE.command);
      expect(diffsAsked()).toEqual([]);
    });

    it('opens nothing with no tab, and does not fail', async () => {
      open();
      await key();
      await vscode.commands.executeCommand(COMPARE_WITH_REFERENCE.command);
      await vscode.commands.executeCommand(OPEN_IN_REFERENCE.command);
      expect([diffsAsked(), opensAsked()]).toEqual([[], []]);
    });
  });
});

describe('the Where am I view, read from the sandbox', () => {
  const turnedOn = createTurnedOn();
  let folder: string;
  let sandbox: Sandbox;
  // The machine's git configuration never counts (CODING_STANDARDS.md 15).
  const git = createNodeGit({ env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' } });

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-where-am-i-'));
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

  const acme101 = (): string => sandbox.worktree('ACME-100', 'ACME-101', 'billing-api');

  async function opened(path: string): Promise<RowSnapshot | undefined> {
    host.openTab(text(path));
    host.setWorkspaceFolders([sandbox.workspace]);
    host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
    turnedOn.start(host.createContext(), { disk: createNodeDisk(), git: fetchedAt(git), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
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
    expect(active?.children.map((row) => [row.contextValue, row.label, row.description])).toEqual([['copySubtask.noReference', '101', 'this tab · not in REF']]);
  });

  it('gives the copy of ACME-101 for src/late-fee.test.ts, which only the worktree has, only the button Open', async () => {
    const onlyHere = await opened(`${acme101()}/src/late-fee.test.ts`);
    expect(onlyHere?.children.map((row) => row.actions.map((action) => action.title))).toEqual([['Open']]);
  });

  it('gives the copy of ACME-101 for src/late-fee.ts the buttons Open and Compare with Reference, and the Reference only Open', async () => {
    const both = await opened(`${acme101()}/src/late-fee.ts`);
    expect(both?.children.map((row) => row.actions.map((action) => action.title))).toEqual([['Open', 'Compare with Reference'], ['Open']]);
  });

  it('gives the spec.md of the Story ACME-100 no rows and the text of an empty view', async () => {
    host.openTab(text(`${sandbox.storiesRoot}/ACME-100/spec.md`));
    host.setWorkspaceFolders([sandbox.workspace]);
    host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
    turnedOn.start(host.createContext(), { disk: createNodeDisk(), git: fetchedAt(git), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    const view = await whereAmI();
    expect([view.rows, view.message]).toEqual([[], 'Open a file from a repo to see its copies.']);
  });

  it('has the context key of the buttons at the top of the editor true for src/late-fee.ts of ACME-101, which the Reference has', async () => {
    await opened(`${acme101()}/src/late-fee.ts`);
    expect(host.contextKeys[REFERENCE_COPY_KEY]).toBe(true);
  });

  it('has the context key false for src/late-fee.test.ts of ACME-101, which only the worktree has', async () => {
    await opened(`${acme101()}/src/late-fee.test.ts`);
    expect(host.contextKeys[REFERENCE_COPY_KEY]).toBe(false);
  });

  it('has the context key false for the file open from the Reference', async () => {
    await opened(`${sandbox.reference('billing-api')}/src/late-fee.ts`);
    expect(host.contextKeys[REFERENCE_COPY_KEY]).toBe(false);
  });
});
