import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import manifest from '../../package.json';
import { buildSandbox, REFERENCE_REPOS, type Sandbox } from '../../scripts/sandbox.ts';
import { readView, type RowSnapshot, type ViewSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { host } from '../../sim/vscode/host.ts';
import type { Row } from '../core/row.ts';
import type { DiskPort, GitPort } from '../core/ports.ts';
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
      expect((await copies()).at(-1)).toEqual(['REF', 'master · up to date']);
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
