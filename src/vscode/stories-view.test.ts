import * as vscode from 'vscode';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../../package.json';
import { findRow, readView, collectWorkbench, treeRow, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { EXAMPLE_WORKTREES, EXTRA_WORKTREE_101 } from '../../sim/ports/example-worktrees.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { createFailingGit } from '../../sim/ports/failing-git.ts';
import { createMemoryGit } from '../../sim/ports/memory-git.ts';
import { fetchedAt } from '../../sim/ports/fetched-at.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createTurnedOn } from '../../sim/turned-on.ts';
import { host } from '../../sim/vscode/host.ts';
import { createNodeDisk } from '../node/disk.ts';
import { createNodeGit } from '../node/git.ts';
import type { BranchReading, DiskPort, GitPort } from '../core/ports.ts';
import { start } from './start.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';

const VIEW = 'ticketree.stories';

/** Acts as the return of the focus of the window, which reads the Stories folder again, and waits for that reading. Needs fake timers. */
async function readAgain(): Promise<void> {
  host.setWindowFocused(false);
  host.setWindowFocused(true);
  await vi.advanceTimersByTimeAsync(10_000);
}

/** The tests that read again use fake timers, for the quiet time before a reading. */
function useFakeTimers(): void {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });
}

/** A disk over files that the test changes while the extension runs; what the extension writes lands in the same record. */
function liveDisk(files: Record<string, string>): DiskPort {
  const now = (): DiskPort => createMemoryDisk(files);
  return {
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
}

function open(disk: DiskPort = createExampleDisk('/workspace'), folders = ['/workspace'], git: GitPort = createExampleGit('/workspace'), turnOn = start): vscode.ExtensionContext {
  host.setWorkspaceFolders(folders);
  const context = host.createContext();
  turnOn(context, { disk, git: fetchedAt(git), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  return context;
}

/** The example workspace with the worktree of ACME-101 in another state. */
function openWithBranchOfAcme101(branch: BranchReading): void {
  const [acme101, ...rest] = EXAMPLE_WORKTREES;
  const worktrees = Object.fromEntries([...rest, { path: acme101?.path ?? '', branch }].map((worktree) => [`/workspace/${worktree.path}`, worktree.branch]));
  open(createExampleDisk('/workspace'), ['/workspace'], createMemoryGit(worktrees));
}

describe('the Stories view', () => {
  useFakeTimers();
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('registers the view of the manifest, and the Reference view and the Where am I view after it', () => {
    open();
    expect(host.views.map((view) => view.viewId)).toEqual([VIEW, 'ticketree.reference', 'ticketree.whereAmI']);
  });

  it('delivers the Story ACME-100 with its label, highlight, icon and kind', async () => {
    open();
    const view = await readView(VIEW, manifest);
    expect(findRow(view.rows, '100 Late fees on invoices')).toMatchObject({
      label: '100 Late fees on invoices',
      highlights: [[0, 3]],
      icon: 'circle-filled',
      iconColor: 'ticketree.storyBlue',
      contextValue: 'story',
    });
  });

  it('delivers the tooltip of the Story ACME-100 in two lines', async () => {
    open();
    const view = await readView(VIEW, manifest);
    expect(findRow(view.rows, '100 Late fees on invoices')?.tooltip.split('\n')).toEqual(['ACME-100 Late fees on invoices', 'In Progress, as of 2026-11-20']);
  });

  it('delivers four rows at the first level, the last of them Other folders', async () => {
    open();
    const view = await readView(VIEW, manifest);
    expect(view.rows.map((row) => row.contextValue)).toEqual(['story', 'story', 'story', 'otherFolders']);
    expect(view.message).toBe('');
  });

  it('delivers Other folders last, closed, with the count and the folder names in alphabetical order', async () => {
    open();
    const workbench = await collectWorkbench(manifest);
    const rows = workbench.containers[0]?.views[1]?.rows ?? [];
    const other = rows[rows.length - 1] as RowSnapshot;
    expect(other).toMatchObject({ label: 'Other folders', description: '(3)', icon: 'folder', collapsible: 'collapsed', contextValue: 'otherFolders' });

    const opened = await readView(VIEW, manifest);
    const children = findRow(opened.rows, 'Other folders')?.children;
    expect(children?.map((row) => row.label)).toEqual(['_retro', 'OPS-7', 'scratch']);
    expect(children?.map((row) => [row.icon, row.contextValue, row.collapsible])).toEqual(Array(3).fill(['folder', 'otherFolder', 'none']));
  });

  it('delivers a Story with no Sub-task closed, with its row Doc inside', async () => {
    open(createMemoryDisk({ '/workspace/z-tickets/ACME-400/': '' }));
    const workbench = await collectWorkbench(manifest);
    expect(workbench.containers[0]?.views[1]?.rows[0]).toMatchObject({ collapsible: 'collapsed' });
    expect((await readView(VIEW, manifest)).rows[0]?.children.map((row) => [row.label, row.description])).toEqual([['Doc', 'not set']]);
  });

  it('shows the message and no rows when the Stories folder is empty', async () => {
    open(createMemoryDisk({ '/workspace/z-tickets/': '' }));
    expect(await readView(VIEW, manifest)).toMatchObject({ rows: [], message: 'No Stories found in z-tickets.' });
  });

  it('shows the message and no rows when the Stories folder does not exist', async () => {
    open(createMemoryDisk({ '/workspace/web-app/package.json': '{}' }));
    expect(await readView(VIEW, manifest)).toMatchObject({ rows: [], message: 'No Stories found in z-tickets.' });
  });

  it('shows the message and no rows when no folder is open in the window', async () => {
    open(createExampleDisk('/workspace'), []);
    expect(await readView(VIEW, manifest)).toMatchObject({ rows: [], message: 'No Stories found in z-tickets.' });
  });

  it('does not turn a failure to read the Stories folder into the empty message, and writes the detail to the Ticketree output channel', async () => {
    const failing: DiskPort = {
      ...createMemoryDisk({}),
      list: () => Promise.reject(new Error("EACCES: permission denied, scandir '/workspace/z-tickets'")),
    };
    open(failing);
    const view = await readView(VIEW, manifest);
    expect(view.rows).toEqual([]);
    expect(view.message).toBe('');
    expect(host.outputLines('Ticketree')).toEqual(["Could not read z-tickets: EACCES: permission denied, scandir '/workspace/z-tickets'"]);
  });

  it('shows the rows again, with no leftover message, once the Stories folder can be read', async () => {
    let broken = true;
    const base = createExampleDisk('/workspace');
    const disk: DiskPort = { ...base, list: (path) => (broken ? Promise.reject(new Error('EIO')) : base.list(path)) };
    open(disk);
    expect((await readView(VIEW, manifest)).rows).toEqual([]);
    broken = false;
    await readAgain();
    expect(await readView(VIEW, manifest)).toMatchObject({ message: '' });
    expect((await readView(VIEW, manifest)).rows).toHaveLength(4);
  });

  it('reads the first folder of the workspace', async () => {
    open(createExampleDisk('/workspace'), ['/workspace', '/other']);
    expect((await readView(VIEW, manifest)).rows).toHaveLength(4);
  });

  it('names the Stories folder of the settings in the message', async () => {
    host.setConfiguration({ 'ticketree.storiesFolder': 'work' });
    open();
    expect(await readView(VIEW, manifest)).toMatchObject({ rows: [], message: 'No Stories found in work.' });
  });

  it('takes the issue types of the settings for the Stories', async () => {
    host.setConfiguration({ 'ticketree.storyIssueTypes': ['Story', 'Task'] });
    open();
    const view = await readView(VIEW, manifest);
    expect(view.rows.map((row) => row.label)).toContain('7 Rotate the report logs');
    expect(findRow(view.rows, 'Other folders')?.description).toBe('(2)');
  });

  it('takes the plan folder of the settings to tell a ticket without a parent from a new Story', async () => {
    host.setConfiguration({ 'ticketree.plan.folder': 'plan' });
    open(createMemoryDisk({ '/workspace/z-tickets/ACME-9/plan/01-first.md': '# 01', '/workspace/z-tickets/ACME-8/tickets/01-first.md': '# 01' }));
    const view = await readView(VIEW, manifest);
    expect(view.rows.map((row) => row.label)).toEqual(['8', 'Other folders']);
  });

  it('does not read the folder again each time the tree asks for its rows, only when the reader says it changed', async () => {
    const files: Record<string, string> = { '/workspace/z-tickets/ACME-1/': '' };
    const disk = liveDisk(files);
    let listings = 0;
    open({ ...disk, list: (path) => (listings++, disk.list(path)) });
    expect((await readView(VIEW, manifest)).rows.map((row) => row.label)).toEqual(['1']);
    const afterFirst = listings;
    files['/workspace/z-tickets/ACME-2/'] = '';
    expect((await readView(VIEW, manifest)).rows.map((row) => row.label)).toEqual(['1']);
    expect(listings).toBe(afterFirst);
    await readAgain();
    expect((await readView(VIEW, manifest)).rows.map((row) => row.label)).toEqual(['1', '2']);
  });
});

describe('the Stories view, asking for the rows again and again', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('does not announce a change by itself when the message stays the same', async () => {
    open(createMemoryDisk({ '/workspace/z-tickets/': '' }));
    await readView(VIEW, manifest);
    let changes = 0;
    host.onDidChange(() => changes++);
    await readView(VIEW, manifest);
    expect(changes).toBe(0);
  });
});

describe('the Stories view, Sub-tasks and branches', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('delivers the Sub-task ACME-101 with its label, icon, color, kind, no description, and the branch then the plan as children', async () => {
    open();
    const subtask = findRow((await readView(VIEW, manifest)).rows, '101 billing-api');
    expect(subtask).toMatchObject({
      label: '101 billing-api',
      highlights: [[0, 3]],
      description: '',
      icon: 'repo',
      iconColor: 'ticketree.storyBlue',
      contextValue: 'subtask',
    });
    expect(subtask?.children.map((row) => row.contextValue)).toEqual(['branch', 'plan']);
    expect(findRow(subtask?.children ?? [], 'ACME-101-late-fee')).toMatchObject({ icon: 'git-branch', contextValue: 'branch', collapsible: 'none', children: [] });
  });

  it('delivers the Sub-task ACME-102, with a plan and no worktree, with no worktree, a faded icon and only the plan inside', async () => {
    open();
    const acme102 = findRow((await readView(VIEW, manifest)).rows, '102 web-app');
    expect(acme102).toMatchObject({
      label: '102 web-app',
      description: 'no worktree',
      icon: 'repo',
      iconColor: 'disabledForeground',
      contextValue: 'subtask.noWorktree',
    });
    expect(acme102?.children.map((row) => row.contextValue)).toEqual(['plan']);
  });

  it('delivers the Sub-task with the same tooltip as a Story', async () => {
    open();
    expect(findRow((await readView(VIEW, manifest)).rows, '101 billing-api')?.tooltip.split('\n')).toEqual([
      'ACME-101 [billing-api] Calculate late fees',
      'In Progress, as of 2026-11-20',
    ]);
  });

  it('starts the Story 100, which has a worktree, open, and the Story 300, which has none, closed', async () => {
    open();
    const rows = (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];
    expect(rows.map((row) => [row.label, row.collapsible])).toEqual([
      ['100 Late fees on invoices', 'expanded'],
      ['200 Invoice list filters', 'expanded'],
      ['300 Export invoices to CSV', 'collapsed'],
      ['Other folders', 'collapsed'],
    ]);
    expect(rows[0]?.children.map((row) => [row.label, row.collapsible])).toEqual([
      ['Doc', 'none'],
      ['Notes', 'collapsed'],
      ['101 billing-api', 'expanded'],
      ['102 web-app', 'collapsed'],
    ]);
  });

  it('shows no warning when every worktree is on a branch', async () => {
    open();
    await readView(VIEW, manifest);
    expect(host.messages).toEqual([]);
  });

  it('takes the marker line of the plan tickets from the settings', async () => {
    host.setConfiguration({ 'ticketree.plan.repoMarker': '**Sub-task:**' });
    open(createMemoryDisk({ '/workspace/z-tickets/ACME-1/ACME-2/tickets/01-first.md': '**Repo:** `web-app`\n**Sub-task:** `ACME-2` (Story `ACME-1`)\n' }));
    const view = await readView(VIEW, manifest);
    expect(view.rows[0]?.children.map((row) => row.label)).toEqual(['Doc', '2 ACME-2']);
  });
});

describe('the Stories view, a Sub-task with an extra worktree', () => {
  useFakeTimers();
  const EXTRA_FILE = `/workspace/${EXTRA_WORKTREE_101.path}/${EXTRA_WORKTREE_101.file}`;
  const PRIMARY_FILE = '/workspace/z-tickets/.ticketree/primary-repos.json';
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  /** The example workspace with the worktree of web-app mounted in ACME-101, next to the one of billing-api, and the files given. */
  function openWithExtra(files: Record<string, string> = {}): void {
    open(createExampleDisk('/workspace', { [EXTRA_FILE]: '', ...files }), ['/workspace'], createExampleGit('/workspace', [...EXAMPLE_WORKTREES, EXTRA_WORKTREE_101]));
  }

  it('delivers three rows of Sub-tasks in the Story 100, 101 billing-api, 101 web-app and 102 web-app, the two of 101 alike and open at first', async () => {
    openWithExtra();
    const rows = (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];
    const story100 = rows[0]?.children ?? [];
    expect(story100.map((row) => [row.label, row.contextValue, row.collapsible])).toEqual([
      ['Doc', 'docLink', 'none'],
      ['Notes', 'notes', 'collapsed'],
      ['101 billing-api', 'subtask.commit', 'expanded'],
      ['101 web-app', 'subtask', 'expanded'],
      ['102 web-app', 'subtask.noWorktree', 'collapsed'],
    ]);
    for (const label of ['101 billing-api', '101 web-app']) {
      expect(findRow(story100, label)).toMatchObject({ highlights: [[0, 3]], icon: 'repo', iconColor: 'ticketree.storyBlue' });
    }
    // No mark on the extra but the repo in the label.
    expect(findRow(story100, '101 web-app')).toMatchObject({ description: '', badge: '' });
  });

  it('gives the row of the extra its own branch and no row Plan, which stays under the primary', async () => {
    openWithExtra();
    const rows = (await readView(VIEW, manifest)).rows;
    expect(findRow(rows, '101 billing-api')?.children.map((row) => [row.contextValue, row.label])).toEqual([
      ['branch', 'ACME-101-late-fee'],
      ['plan', 'Plan'],
    ]);
    expect(findRow(rows, '101 web-app')?.children.map((row) => [row.contextValue, row.label])).toEqual([['branch', 'ACME-101-invoice-late-fee']]);
  });

  it('closes the row of the extra alone, and keeps the row of the primary open as it was', async () => {
    openWithExtra();
    // In the Story 100: Doc, Notes, 101 billing-api, 101 web-app.
    const rows = (await collectWorkbench(manifest, { toggled: new Set(['ticketree.stories:0/3']) })).containers[0]?.views[1]?.rows ?? [];
    expect(rows[0]?.children.slice(2).map((row) => [row.label, row.collapsible])).toEqual([
      ['101 billing-api', 'expanded'],
      ['101 web-app', 'collapsed'],
      ['102 web-app', 'collapsed'],
    ]);
  });

  it('keeps the id of the row of the primary that it had with one worktree, so that VS Code keeps it open or closed as before, and gives the extra its own', async () => {
    open();
    const before = await treeRow(VIEW, '101 billing-api');
    host.reset();
    host.loadConfigurationDefaults(manifest);
    openWithExtra();
    const [primary, extra] = [await treeRow(VIEW, '101 billing-api'), await treeRow(VIEW, '101 web-app')];
    expect(primary?.id).toBe(before?.id);
    expect(extra?.id).not.toBe(primary?.id);
  });

  it('gives no warning with no file of the primary repos', async () => {
    openWithExtra();
    await readView(VIEW, manifest);
    expect(host.messages).toEqual([]);
  });

  it('warns with a Show output button when the file of the primary repos cannot be read, writes its path and the first line of the error to the output channel, and shows the rows as with no file', async () => {
    openWithExtra({ [PRIMARY_FILE]: '{"version": 2, "subtasks": {"ACME-101": "web-app"}}' });
    const view = await readView(VIEW, manifest);
    expect(host.openMessages.map((message) => [message.severity, message.text, message.buttons, message.modal])).toEqual([
      ['error', 'Could not read the primary repos.', ['Show output'], false],
    ]);
    expect(host.outputLines('Ticketree')).toEqual([`${PRIMARY_FILE}: unknown version 2`]);
    expect(view.rows[0]?.children.slice(2).map((row) => row.label)).toEqual(['101 billing-api', '101 web-app', '102 web-app']);
  });

  it('warns again at every reading while the file cannot be read, and never writes it', async () => {
    const disk = createExampleDisk('/workspace', { [EXTRA_FILE]: '', [PRIMARY_FILE]: 'nope' });
    const written: string[] = [];
    open({ ...disk, writeText: (path, text) => (written.push(path), disk.writeText(path, text)) }, ['/workspace'], createExampleGit('/workspace', [...EXAMPLE_WORKTREES, EXTRA_WORKTREE_101]));
    await readView(VIEW, manifest);
    await readAgain();
    await readView(VIEW, manifest);
    expect(host.messages.map((message) => message.text)).toEqual(['Could not read the primary repos.', 'Could not read the primary repos.']);
    expect(written).not.toContain(PRIMARY_FILE);
    expect(await disk.readText(PRIMARY_FILE)).toBe('nope');
  });
});

describe('the Stories view, when a worktree has no branch to show', () => {
  useFakeTimers();
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('keeps the Sub-task as one with a worktree but with no branch row, and warns about detached HEAD with a Show output button', async () => {
    openWithBranchOfAcme101({ kind: 'detachedHead' });
    const view = await readView(VIEW, manifest);
    const acme101 = findRow(view.rows, '101 billing-api');
    expect(acme101).toMatchObject({ label: '101 billing-api', description: '', icon: 'repo', iconColor: 'ticketree.storyBlue' });
    expect(acme101?.children.map((row) => row.contextValue)).toEqual(['plan']);
    expect(host.openMessages.map((message) => [message.severity, message.text, message.buttons, message.modal])).toEqual([
      ['error', 'Detached HEAD in billing-api (101).', ['Show output'], false],
    ]);
  });

  it('writes the path of the worktree and detached HEAD to the Ticketree output channel', async () => {
    openWithBranchOfAcme101({ kind: 'detachedHead' });
    await readView(VIEW, manifest);
    expect(host.outputLines('Ticketree')).toEqual(['/workspace/z-tickets/ACME-100/ACME-101/billing-api: detached HEAD']);
  });

  it('warns that reading the branch failed, and writes the path and the first line of the error to the output channel', async () => {
    openWithBranchOfAcme101({ kind: 'failed', detail: 'fatal: bad object HEAD' });
    const view = await readView(VIEW, manifest);
    const acme101 = findRow(view.rows, '101 billing-api');
    expect(acme101).toMatchObject({ iconColor: 'ticketree.storyBlue' });
    expect(acme101?.children.map((row) => row.contextValue)).toEqual(['plan']);
    expect(host.openMessages.map((message) => [message.severity, message.text, message.buttons])).toEqual([
      ['error', 'Reading the branch failed in billing-api (101).', ['Show output']],
    ]);
    // The reading of the branch and the reading of the worktree both fail on it, and each writes its line.
    expect(host.outputLines('Ticketree')).toEqual(Array(2).fill('/workspace/z-tickets/ACME-100/ACME-101/billing-api: fatal: bad object HEAD'));
  });

  it('opens the output channel when the user picks Show output', async () => {
    openWithBranchOfAcme101({ kind: 'detachedHead' });
    await readView(VIEW, manifest);
    expect(host.outputShown('Ticketree')).toBe(false);
    const [message] = host.openMessages;
    if (!message) throw new Error('no warning was shown');
    host.answer(message, 'Show output');
    await Promise.resolve();
    expect(host.outputShown('Ticketree')).toBe(true);
  });

  it('does not open the output channel when the user closes the warning without picking the button', async () => {
    openWithBranchOfAcme101({ kind: 'detachedHead' });
    await readView(VIEW, manifest);
    const [message] = host.openMessages;
    if (!message) throw new Error('no warning was shown');
    host.answer(message, undefined);
    await Promise.resolve();
    expect(host.outputShown('Ticketree')).toBe(false);
  });

  it('warns again at every reading while the problem lasts', async () => {
    openWithBranchOfAcme101({ kind: 'detachedHead' });
    await readView(VIEW, manifest);
    await readAgain();
    await readView(VIEW, manifest);
    expect(host.messages.map((message) => message.text)).toEqual(['Detached HEAD in billing-api (101).', 'Detached HEAD in billing-api (101).']);
  });

  it('writes to the output channel, and does not warn, when git cannot be asked at all', async () => {
    const git = createFailingGit('spawn git ENOENT');
    open(createExampleDisk('/workspace'), ['/workspace'], git);
    const view = await readView(VIEW, manifest);
    expect(host.messages).toEqual([]);
    expect(host.outputLines('Ticketree')).toContain('/workspace/z-tickets/ACME-100/ACME-101/billing-api: spawn git ENOENT');
    expect(findRow(view.rows, '101 billing-api')).toMatchObject({ description: 'no worktree' });
  });
});

describe('the Stories view, with the address of a remote in the error of a reading', () => {
  useFakeTimers();
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  const TWO_LINES = "fatal: unable to access 'https://user:token@example.test/web-app.git/'\nhint: check the address";
  const CLEAN = "fatal: unable to access 'https://example.test/web-app.git/'";

  it('writes one line with no user and no password when the Stories folder cannot be read, with an error of two lines', async () => {
    open({ ...createMemoryDisk({}), list: () => Promise.reject(new Error(TWO_LINES)) });
    await readView(VIEW, manifest);
    expect(host.outputLines('Ticketree')).toEqual([`Could not read z-tickets: ${CLEAN}`]);
    expect(host.outputLines('Ticketree').join('\n')).not.toContain('token');
  });

  it('writes one line with no user and no password when the worktrees cannot be read, with an error of two lines', async () => {
    const git = createExampleGit('/workspace');
    // The worktree of ACME-201 is behind the default branch with no local change, which is when git is asked for the preview of a conflict.
    const throwing = (): never => {
      throw new Error(TWO_LINES);
    };
    open(createExampleDisk('/workspace'), ['/workspace'], { ...git, previewConflicts: throwing });
    await readView(VIEW, manifest);
    await vi.advanceTimersByTimeAsync(10_000);
    const lines = host.outputLines('Ticketree');
    expect(lines).toEqual([`Could not read the worktrees: ${CLEAN}`]);
    expect(lines.join('\n')).not.toContain('token');
  });
});

const COLORS_FILE = '/workspace/z-tickets/.ticketree/story-colors.json';

describe('the Stories view, colors of the Stories', () => {
  useFakeTimers();
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  const iconColors = (rows: RowSnapshot[]): string[] => rows.map((row) => row.iconColor);

  it('delivers the Stories 100, 200 and 300 with blue, purple and teal, and each Sub-task with a worktree with the color of its Story', async () => {
    open();
    const { rows } = await readView(VIEW, manifest);
    expect(iconColors(rows.slice(0, 3))).toEqual(['ticketree.storyBlue', 'ticketree.storyPurple', 'ticketree.storyTeal']);
    expect(rows.slice(0, 3).map((row) => row.icon)).toEqual(['circle-filled', 'circle-filled', 'circle-filled']);
    expect(findRow(rows, '101 billing-api')).toMatchObject({ icon: 'repo', iconColor: 'ticketree.storyBlue' });
    expect(findRow(rows, '201 web-app')).toMatchObject({ icon: 'repo', iconColor: 'ticketree.storyPurple' });
    expect(findRow(rows, '202 shared-types')).toMatchObject({ iconColor: 'ticketree.storyPurple' });
  });

  it('delivers the Sub-task ACME-102, with no worktree, in the faded color and not in the color of its Story', async () => {
    open();
    expect(findRow((await readView(VIEW, manifest)).rows, '102 web-app')).toMatchObject({ iconColor: 'disabledForeground' });
  });

  it('saves the colors in the state folder, and gives the same colors when the extension starts again', async () => {
    const files: Record<string, string> = {};
    const disk = createExampleDisk('/workspace');
    const shared: DiskPort = { ...disk, writeText: (path, text) => ((files[path] = text), disk.writeText(path, text)) };
    open(shared);
    const first = (await readView(VIEW, manifest)).rows.slice(0, 3).map((row) => row.iconColor);
    expect(JSON.parse(files[COLORS_FILE] ?? '')).toEqual({ version: 1, colors: { 'ACME-100': 'blue', 'ACME-200': 'purple', 'ACME-300': 'teal' } });

    host.reset();
    host.loadConfigurationDefaults(manifest);
    open(shared);
    expect((await readView(VIEW, manifest)).rows.slice(0, 3).map((row) => row.iconColor)).toEqual(first);
  });

  it('keeps the color of a Story that is saved, even when a Story with a lower number shows up later', async () => {
    const files: Record<string, string> = { '/workspace/z-tickets/ACME-100/': '', [COLORS_FILE]: '{"version":1,"colors":{"ACME-100":"teal"}}' };
    open(liveDisk(files));
    await readView(VIEW, manifest);
    files['/workspace/z-tickets/ACME-50/'] = '';
    await readAgain();
    const rows = (await readView(VIEW, manifest)).rows;
    expect(rows.map((row) => [row.label, row.iconColor])).toEqual([
      ['50', 'ticketree.storyBlue'],
      ['100', 'ticketree.storyTeal'],
    ]);
  });

  it('gives no warning and writes nothing to the output channel when the file of colors is not there', async () => {
    open();
    await readView(VIEW, manifest);
    expect(host.messages).toEqual([]);
    expect(host.outputLines('Ticketree')).toEqual([]);
  });

  it('does not create the state folder in a workspace with no Story', async () => {
    const files: Record<string, string> = { '/workspace/z-tickets/scratch/todo.md': 'x' };
    open(liveDisk(files));
    await readView(VIEW, manifest);
    expect(Object.keys(files)).toEqual(['/workspace/z-tickets/scratch/todo.md']);
  });

  it.each([
    ['invalid JSON', '{ "version": 1, ', 'not valid JSON: Expected double-quoted property name in JSON at position 16 (line 1 column 17)'],
    ['an unknown version', '{ "version": 2, "colors": { "ACME-100": "pink" } }', 'unknown version 2'],
  ])('warns with a Show output button when the file of colors has %s, gives the Stories their colors in memory and leaves the file as it was', async (_what, text, detail) => {
    const files: Record<string, string> = { '/workspace/z-tickets/ACME-100/': '', '/workspace/z-tickets/ACME-200/': '', [COLORS_FILE]: text };
    open(liveDisk(files));
    const view = await readView(VIEW, manifest);
    expect(host.openMessages.map((message) => [message.severity, message.text, message.buttons, message.modal])).toEqual([
      ['error', 'Could not read the Story colors.', ['Show output'], false],
    ]);
    expect(host.outputLines('Ticketree')).toEqual([`${COLORS_FILE}: ${detail}`]);
    expect(view.rows.map((row) => row.iconColor)).toEqual(['ticketree.storyBlue', 'ticketree.storyPurple']);
    expect(files[COLORS_FILE]).toBe(text);
  });

  it('opens the output channel with the path of the file of colors when the user picks Show output', async () => {
    open(liveDisk({ '/workspace/z-tickets/ACME-100/': '', [COLORS_FILE]: 'nope' }));
    await readView(VIEW, manifest);
    const [message] = host.openMessages;
    if (!message) throw new Error('no warning was shown');
    host.answer(message, 'Show output');
    await Promise.resolve();
    expect(host.outputShown('Ticketree')).toBe(true);
    expect(host.outputLines('Ticketree').join('\n')).toContain(COLORS_FILE);
  });

  it('keeps the colors it gave in memory with the file unreadable, and does not change them at the next reading', async () => {
    const files: Record<string, string> = { '/workspace/z-tickets/ACME-100/': '', [COLORS_FILE]: 'nope' };
    open(liveDisk(files));
    await readView(VIEW, manifest);
    files['/workspace/z-tickets/ACME-50/'] = '';
    await readAgain();
    expect((await readView(VIEW, manifest)).rows.map((row) => [row.label, row.iconColor])).toEqual([
      ['50', 'ticketree.storyPurple'],
      ['100', 'ticketree.storyBlue'],
    ]);
    expect(files[COLORS_FILE]).toBe('nope');
  });

  it('warns that the colors could not be saved, with a Show output button, and keeps the colors while the saving fails', async () => {
    const files: Record<string, string> = { '/workspace/z-tickets/ACME-100/': '' };
    open({ ...liveDisk(files), writeText: () => Promise.reject(new Error('EACCES: permission denied')) });
    const first = await readView(VIEW, manifest);
    expect(host.openMessages.map((message) => [message.severity, message.text, message.buttons])).toEqual([['error', 'Could not save the Story colors.', ['Show output']]]);
    expect(host.outputLines('Ticketree')).toEqual([`${COLORS_FILE}: EACCES: permission denied`]);

    files['/workspace/z-tickets/ACME-50/'] = '';
    await readAgain();
    const second = await readView(VIEW, manifest);
    expect(first.rows.map((row) => row.iconColor)).toEqual(['ticketree.storyBlue']);
    expect(second.rows.map((row) => [row.label, row.iconColor])).toEqual([
      ['50', 'ticketree.storyPurple'],
      ['100', 'ticketree.storyBlue'],
    ]);
    expect(host.messages.map((message) => message.text)).toEqual(['Could not save the Story colors.', 'Could not save the Story colors.']);
  });

  it('gives the same colors in a new reading in the same window when the saving fails and the folder of a Story is gone and comes back', async () => {
    const files: Record<string, string> = { '/workspace/z-tickets/ACME-100/': '', '/workspace/z-tickets/ACME-200/': '' };
    open({ ...liveDisk(files), writeText: () => Promise.reject(new Error('EIO')) });
    const first = (await readView(VIEW, manifest)).rows.map((row) => [row.label, row.iconColor]);
    expect(first).toEqual([
      ['100', 'ticketree.storyBlue'],
      ['200', 'ticketree.storyPurple'],
    ]);

    delete files['/workspace/z-tickets/ACME-200/'];
    await readAgain();
    expect((await readView(VIEW, manifest)).rows.map((row) => [row.label, row.iconColor])).toEqual([['100', 'ticketree.storyBlue']]);

    files['/workspace/z-tickets/ACME-200/'] = '';
    await readAgain();
    expect((await readView(VIEW, manifest)).rows.map((row) => [row.label, row.iconColor])).toEqual(first);
  });
});

/** A workspace whose folders and worktrees change under the extension, as they do when a session or the user works. */
function openChanging(files: Record<string, string>, worktrees: Record<string, BranchReading> = {}): vscode.ExtensionContext {
  const disk = liveDisk(files);
  const git: GitPort = {
    ...createMemoryGit(worktrees),
    // What the worktrees are at each reading, as the test left them.
    isWorktreeRoot: (path) => createMemoryGit(worktrees).isWorktreeRoot(path),
    currentBranch: (path) => createMemoryGit(worktrees).currentBranch(path),
    readWorktreeStatus: (path) => createMemoryGit(worktrees).readWorktreeStatus(path),
    worktreeGitFolders: (path) => createMemoryGit(worktrees).worktreeGitFolders(path),
    readCommittedFile: (worktree, path) => createMemoryGit(worktrees).readCommittedFile(worktree, path),
    fetch: (folder) => createMemoryGit(worktrees).fetch(folder),
    readLastFetch: (folder) => createMemoryGit(worktrees).readLastFetch(folder),
    previewConflicts: (folder, pair) => createMemoryGit(worktrees).previewConflicts(folder, pair),
  };
  return open(disk, ['/workspace'], git);
}

/** Starts the extension and lets its first reading finish: it writes the label entries of the worktrees, which asks the window to draw. Needs fake timers. */
async function openSettled(): Promise<vscode.ExtensionContext> {
  const context = open();
  await vi.advanceTimersByTimeAsync(0);
  return context;
}

/** How many times the window has been asked to draw again since the call. */
function countChanges(): { readonly count: number } {
  const counter = { count: 0 };
  host.onDidChange(() => counter.count++);
  return counter;
}

/** How many times the Stories tree alone has announced a change since the call; the Reference view announces its own readings. */
function countTreeChanges(): { readonly count: number } {
  const counter = { count: 0 };
  host.view(VIEW)?.provider.onDidChangeTreeData?.(() => counter.count++);
  return counter;
}

const SUBTASK = '/workspace/z-tickets/ACME-1/ACME-2';

describe('the Stories view, keeping up with the Stories folder', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('announces the change and shows the new row when the watcher reports a new Sub-task folder in a Story', async () => {
    const files: Record<string, string> = { '/workspace/z-tickets/ACME-1/': '' };
    openChanging(files);
    expect((await readView(VIEW, manifest)).rows[0]?.children.map((row) => row.label)).toEqual(['Doc']);
    const changes = countChanges();

    files[`${SUBTASK}/`] = '';
    expect(host.fireWatchers('created', SUBTASK)).toBe(1);
    await vi.advanceTimersByTimeAsync(10_000);

    expect(changes.count).toBe(1);
    expect((await readView(VIEW, manifest)).rows[0]?.children.map((row) => row.label)).toEqual(['Doc', '2']);
  });

  it('shows the Sub-task with a worktree when the watcher reports the .git entry the new worktree wrote', async () => {
    const files: Record<string, string> = { [`${SUBTASK}/tickets/01-first.md`]: '**Repo:** `web-app`\n' };
    const worktrees: Record<string, BranchReading> = {};
    openChanging(files, worktrees);
    expect(findRow((await readView(VIEW, manifest)).rows, '2 web-app')).toMatchObject({ description: 'no worktree' });
    const changes = countChanges();

    files[`${SUBTASK}/web-app/.git`] = 'gitdir: /somewhere/.git/worktrees/web-app';
    worktrees[`${SUBTASK}/web-app`] = { kind: 'branch', name: 'ACME-2-first' };
    expect(host.fireWatchers('created', `${SUBTASK}/web-app/.git`)).toBe(1);
    await vi.advanceTimersByTimeAsync(10_000);

    // Once for the tree, once for the decorations (the files of the new worktree are decorated now), once for the label entry of the worktree, three for the fetch
    // item, which appears now that there is a repo to fetch: its text, its tooltip and its showing, and once for the tree when gh answers for the branch of the new worktree.
    expect(changes.count).toBe(7);
    const row = findRow((await readView(VIEW, manifest)).rows, '2 web-app');
    expect(row).toMatchObject({ description: '', iconColor: 'ticketree.storyBlue' });
    expect(row?.children.map((child) => child.label)).toEqual(['ACME-2-first', 'no PR', 'Plan']);
  });

  it('turns a burst of notices from the watcher into one announcement', async () => {
    await openSettled();
    const changes = countChanges();
    for (let index = 0; index < 5; index++) {
      host.fireWatchers('created', `/workspace/z-tickets/ACME-100/ACME-11${index}`);
      host.fireWatchers('created', `/workspace/z-tickets/ACME-100/ACME-11${index}/ticket.md`);
      await vi.advanceTimersByTimeAsync(1);
    }
    expect(changes.count).toBe(0);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(changes.count).toBe(1);
  });

  it('announces again for a notice that comes after the burst was answered', async () => {
    await openSettled();
    const changes = countChanges();
    host.fireWatchers('created', '/workspace/z-tickets/ACME-100/ACME-110');
    await vi.advanceTimersByTimeAsync(10_000);
    host.fireWatchers('created', '/workspace/z-tickets/ACME-100/ACME-111');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(changes.count).toBe(2);
  });

  it('turns a notice from the watcher and a return of the focus that come together into one announcement', async () => {
    await openSettled();
    const changes = countTreeChanges();
    host.fireWatchers('created', '/workspace/z-tickets/ACME-100/ACME-110');
    host.setWindowFocused(false);
    host.setWindowFocused(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(changes.count).toBe(1);
  });

  it('announces a change when the window gets the focus back, and reads the folder again', async () => {
    const files: Record<string, string> = { '/workspace/z-tickets/ACME-1/': '' };
    openChanging(files);
    expect((await readView(VIEW, manifest)).rows.map((row) => row.label)).toEqual(['1']);
    host.setWindowFocused(false);
    files['/workspace/z-tickets/ACME-3/'] = '';
    const changes = countTreeChanges();

    host.setWindowFocused(true);
    await vi.advanceTimersByTimeAsync(10_000);

    expect(changes.count).toBe(1);
    expect((await readView(VIEW, manifest)).rows.map((row) => row.label)).toEqual(['1', '3']);
  });

  it('does not announce a change when the window loses the focus', async () => {
    await openSettled();
    const changes = countChanges();
    host.setWindowFocused(false);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(changes.count).toBe(0);
  });

  /** The example workspace, with what the extension asks of the disk and of git counted from the call to `forget`. */
  function openCounting(): { forget(): void; folderReads(): number; worktreeReads(): number } {
    let folders = 0;
    let worktrees = 0;
    const disk = createExampleDisk('/workspace');
    const git = createExampleGit('/workspace');
    open(
      { ...disk, list: (path) => (folders++, disk.list(path)) },
      ['/workspace'],
      { ...git, readWorktreeStatus: (path) => (worktrees++, git.readWorktreeStatus(path)) },
    );
    return {
      forget() {
        folders = 0;
        worktrees = 0;
      },
      folderReads: () => folders,
      worktreeReads: () => worktrees,
    };
  }

  it('does not read the Stories folder nor the worktrees when only the activity of the window changes, with the window focused', async () => {
    const asked = openCounting();
    await vi.advanceTimersByTimeAsync(10_000);
    asked.forget();
    host.setWindowActive(false);
    await vi.advanceTimersByTimeAsync(10_000);
    host.setWindowActive(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect([asked.folderReads(), asked.worktreeReads()]).toEqual([0, 0]);
  });

  it('reads the Stories folder and the worktrees again when the window gets the focus back, after the activity changed', async () => {
    const asked = openCounting();
    await vi.advanceTimersByTimeAsync(10_000);
    host.setWindowActive(false);
    asked.forget();
    host.setWindowFocused(false);
    host.setWindowFocused(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(asked.folderReads()).toBeGreaterThan(0);
    expect(asked.worktreeReads()).toBeGreaterThan(0);
  });

  it('reads the Stories folder again the first time the window gets the focus, when the extension was turned on with the window without it', async () => {
    host.setWindowFocused(false);
    const files: Record<string, string> = { '/workspace/z-tickets/ACME-1/': '' };
    openChanging(files);
    expect((await readView(VIEW, manifest)).rows.map((row) => row.label)).toEqual(['1']);
    files['/workspace/z-tickets/ACME-3/'] = '';
    const changes = countTreeChanges();

    host.setWindowFocused(true);
    await vi.advanceTimersByTimeAsync(10_000);

    expect(changes.count).toBe(1);
    expect((await readView(VIEW, manifest)).rows.map((row) => row.label)).toEqual(['1', '3']);
  });

  it('shows the warning of a detached HEAD again at each reading that the focus of the window asks for', async () => {
    openWithBranchOfAcme101({ kind: 'detachedHead' });
    await readView(VIEW, manifest);
    for (let times = 0; times < 2; times++) {
      host.setWindowFocused(false);
      host.setWindowFocused(true);
      await vi.advanceTimersByTimeAsync(10_000);
      await readView(VIEW, manifest);
    }
    expect(host.messages.map((message) => message.text)).toEqual(Array(3).fill('Detached HEAD in billing-api (101).'));
  });

  it.each([
    ['the issue file of a Story', '/workspace/z-tickets/ACME-100/ticket.md'],
    ['a plan ticket', '/workspace/z-tickets/ACME-100/ACME-102/tickets/01-first.md'],
    ['a folder that is not a Story', '/workspace/z-tickets/scratch'],
  ])('hears about %s', (_what, path) => {
    open();
    expect(host.fireWatchers('changed', path)).toBe(1);
  });

  it('does not hear about a file outside the Stories folder', () => {
    open();
    expect(host.fireWatchers('changed', '/workspace/web-app/src/index.ts')).toBe(0);
  });

  it('hears about a code file in a worktree and does not read the folder again for it', async () => {
    await openSettled();
    const changes = countTreeChanges();
    expect(host.fireWatchers('changed', '/workspace/z-tickets/ACME-100/ACME-101/billing-api/src/index.ts', 'z-tickets')).toBe(1);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(changes.count).toBe(0);
  });

  it('watches the Stories folder of the first folder of the window', () => {
    open(createExampleDisk('/workspace'), ['/workspace', '/other']);
    expect(host.fireWatchers('created', '/other/z-tickets/ACME-1')).toBe(0);
    expect(host.fireWatchers('created', '/workspace/z-tickets/ACME-1')).toBe(1);
  });

  it('watches the Stories folder of the settings', () => {
    host.setConfiguration({ 'ticketree.storiesFolder': 'work' });
    open();
    expect(host.fireWatchers('created', '/workspace/work/ACME-1')).toBe(1);
    expect(host.fireWatchers('created', '/workspace/z-tickets/ACME-1')).toBe(0);
  });

  it('creates no watcher when no folder is open in the window', () => {
    open(createExampleDisk('/workspace'), []);
    expect(host.fireWatchers('created', '/workspace/z-tickets/ACME-1')).toBe(0);
  });

  it('reads the new Stories folder at once when its setting changes, with no return of the focus', async () => {
    const files: Record<string, string> = { '/workspace/z-tickets/ACME-1/': '', '/workspace/work/ACME-5/': '' };
    openChanging(files);
    expect((await readView(VIEW, manifest)).rows.map((row) => row.label)).toEqual(['1']);

    await vscode.workspace.getConfiguration('ticketree').update('storiesFolder', 'work');
    await vi.advanceTimersByTimeAsync(0);
    expect((await readView(VIEW, manifest)).rows.map((row) => row.label)).toEqual(['5']);
  });

  it('watches the new Stories folder, and no longer the old one, after its setting changes', async () => {
    const files: Record<string, string> = { '/workspace/z-tickets/ACME-1/': '', '/workspace/work/ACME-5/': '' };
    openChanging(files);
    await vi.advanceTimersByTimeAsync(0);
    await vscode.workspace.getConfiguration('ticketree').update('storiesFolder', 'work');
    await vi.advanceTimersByTimeAsync(0);
    expect(host.fireWatchers('created', '/workspace/z-tickets/ACME-2')).toBe(0);

    files['/workspace/work/ACME-6/'] = '';
    expect(host.fireWatchers('created', '/workspace/work/ACME-6')).toBe(1);
    await vi.advanceTimersByTimeAsync(10_000);
    expect((await readView(VIEW, manifest)).rows.map((row) => row.label)).toEqual(['5', '6']);
  });

  it('takes, before the new Stories folder is read, every folder named as an issue in it as a Story, and not the Stories of the old one', async () => {
    const files: Record<string, string> = { '/workspace/z-tickets/ACME-1/': '', '/workspace/work/ACME-5/': '' };
    openChanging(files);
    await vi.advanceTimersByTimeAsync(0);
    const changes = countTreeChanges();
    // The note is heard before the reading of the new folder ends.
    const saved = vscode.workspace.getConfiguration('ticketree').update('storiesFolder', 'work');
    expect(host.fireWatchers('created', '/workspace/work/ACME-5/notes/plan.md')).toBe(1);
    await saved;
    await vi.advanceTimersByTimeAsync(10_000);
    // One reading for the change of the setting, and one for the note.
    expect(changes.count).toBe(2);
  });

  it('lets go of the watcher of the new Stories folder when the extension is turned off', async () => {
    const context = openChanging({ '/workspace/z-tickets/ACME-1/': '', '/workspace/work/ACME-5/': '' });
    await vi.advanceTimersByTimeAsync(0);
    await vscode.workspace.getConfiguration('ticketree').update('storiesFolder', 'work');
    await vi.advanceTimersByTimeAsync(0);
    for (const subscription of context.subscriptions) subscription.dispose();
    expect(host.fireWatchers('created', '/workspace/work/ACME-6')).toBe(0);
  });

  it('lets go of the watcher and of the focus when the extension is turned off', async () => {
    const context = await openSettled();
    for (const subscription of context.subscriptions) subscription.dispose();
    const changes = countChanges();

    expect(host.fireWatchers('created', '/workspace/z-tickets/ACME-1')).toBe(0);
    host.setWindowFocused(false);
    host.setWindowFocused(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(changes.count).toBe(0);
  });

  it('does not announce a change that was waiting when the extension was turned off', async () => {
    const context = await openSettled();
    host.fireWatchers('created', '/workspace/z-tickets/ACME-1');
    expect(vi.getTimerCount()).toBe(1);
    for (const subscription of context.subscriptions) subscription.dispose();
    const changes = countChanges();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(changes.count).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not read the Stories folder again for a notice that comes while the extension is turned off, whichever subscription went first', async () => {
    const disk = createExampleDisk('/workspace');
    const listed: string[] = [];
    const context = open({ ...disk, list: (path) => (listed.push(path), disk.list(path)) });
    await vi.advanceTimersByTimeAsync(10_000);
    const before = listed.length;
    const changes = countTreeChanges();

    // One piece at a time, in the order they were registered: after each, the watcher and the focus that are still alive give their notice.
    for (const subscription of [...context.subscriptions]) {
      subscription.dispose();
      host.fireWatchers('created', '/workspace/z-tickets/ACME-1');
      host.setWindowFocused(false);
      host.setWindowFocused(true);
    }
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(10_000);

    expect(listed.length).toBe(before);
    expect(changes.count).toBe(0);
  });

  /** Turns the extension on with a reading of the Stories folder that waits for the disk, and one more asked after it; turns it off and lets the disk answer. What reached the disk and git after the turning off, and what the window was asked. */
  async function readingsWaitingWhenTurnedOff(queueSecond: boolean): Promise<{ listed: number; asked: number; changes: number; treeChanges: number }> {
    const disk = createExampleDisk('/workspace');
    let listed = 0;
    let asked = 0;
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (release = resolve));
    let holding = false;
    const git = createMemoryGit({});
    const context = open(
      {
        ...disk,
        list: async (path) => {
          if (path !== '/workspace/z-tickets') return disk.list(path);
          listed++;
          if (holding) await held;
          return disk.list(path);
        },
      },
      ['/workspace'],
      { ...git, isWorktreeRoot: (path) => (asked++, git.isWorktreeRoot(path)) },
    );
    await vi.advanceTimersByTimeAsync(10_000);
    listed = 0;
    asked = 0;

    holding = true;
    host.fireWatchers('created', '/workspace/z-tickets/ACME-2');
    await vi.advanceTimersByTimeAsync(1000);
    expect(listed).toBe(1);
    if (queueSecond) {
      host.setWindowFocused(false);
      host.setWindowFocused(true);
      await vi.advanceTimersByTimeAsync(1000);
    }
    const changes = countChanges();
    const treeChanges = countTreeChanges();
    // Without the first one, which stops the ports: it is the reader itself that must not read, not the ports that do not answer.
    for (const subscription of context.subscriptions.slice(1)) subscription.dispose();
    release();
    await vi.advanceTimersByTimeAsync(10_000);
    return { listed, asked, changes: changes.count, treeChanges: treeChanges.count };
  }

  it('does not read the Stories folder, nor ask git, for a reading that comes to its turn after the extension was turned off', async () => {
    const alone = await readingsWaitingWhenTurnedOff(false);
    host.reset();
    host.loadConfigurationDefaults(manifest);
    const withQueued = await readingsWaitingWhenTurnedOff(true);

    expect(withQueued.listed).toBe(alone.listed);
    expect(withQueued.asked).toBe(alone.asked);
    expect(withQueued.treeChanges).toBe(0);
    expect(withQueued.changes).toBe(alone.changes);
  });
});

describe('the Stories view, with the real adapters and the sandbox', () => {
  const turnedOn = createTurnedOn();
  let folder: string;
  let sandbox: Sandbox;

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-view-'));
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

  it('delivers the Sub-task ACME-101 with the branch of its worktree, and ACME-102 with no worktree', async () => {
    // The machine's git configuration never counts (CODING_STANDARDS.md 15).
    const git = createNodeGit({ env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } });
    open(createNodeDisk(), [sandbox.workspace], git, turnedOn.start);
    const view = await readView(VIEW, manifest);
    const acme101 = findRow(view.rows, '101 billing-api');
    expect(acme101).toMatchObject({ icon: 'repo', iconColor: 'ticketree.storyBlue', contextValue: 'subtask', description: '' });
    expect(acme101?.children.map((row) => [row.label, row.icon, row.contextValue])).toEqual([
      ['ACME-101-late-fee', 'git-branch', 'branch'],
      ['Plan', 'checklist', 'plan'],
    ]);
    expect(findRow(view.rows, '102 web-app')).toMatchObject({ description: 'no worktree', iconColor: 'disabledForeground' });
    expect(findRow(view.rows, '102 web-app')?.children.map((row) => row.contextValue)).toEqual(['plan']);
    expect(host.messages).toEqual([]);
  });
});
