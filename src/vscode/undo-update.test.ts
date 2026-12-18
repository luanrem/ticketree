import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import manifest from '../../package.json';
import { REFERENCE_REPOS } from '../../scripts/sandbox.ts';
import { paletteCommands } from '../../sim/host/manifest.ts';
import { findRow, readView, treeRow, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { afterCommit, EXAMPLE_WORKTREES, EXTRA_WORKTREE_101, mergingInConflict, type ExampleWorktree } from '../../sim/ports/example-worktrees.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import type { MemoryGit } from '../../sim/ports/memory-git.ts';
import { host } from '../../sim/vscode/host.ts';
import { StatusBarAlignment } from '../../sim/vscode/types.ts';
import type { GitPort, UndoMergeResult, WorktreeStatus } from '../core/ports.ts';
import { PUSH } from '../core/push.ts';
import { SYNC_SUBTASK } from '../core/sync-repos.ts';
import { UNSHALLOW } from '../core/unshallow.ts';
import { UPDATE_POINTS_KEY } from '../core/update-point.ts';
import { ABORT_UPDATE, FINISH_UPDATE, UNDO_UPDATE, UPDATE } from '../core/update.ts';
import { start } from './start.ts';

const VIEW = 'ticketree.stories';
const ACME_101 = '/workspace/z-tickets/ACME-100/ACME-101/billing-api';
const ACME_201 = '/workspace/z-tickets/ACME-200/ACME-201/web-app';
const EXTRA = `/workspace/${EXTRA_WORKTREE_101.path}`;

type Read = Extract<WorktreeStatus, { kind: 'read' }>;

/** The example worktrees with the two files of ACME-101 committed, as the conflict-preview scenario has them: 3 commits behind main, nothing local, and one commit not pushed. */
const COMMITTED = EXAMPLE_WORKTREES.map((worktree) => (worktree.path.endsWith('/ACME-101/billing-api') && worktree.status.kind === 'read' ? { ...worktree, status: afterCommit(worktree.status) } : worktree));

/** The extra worktree of ACME-101, 2 commits behind main and clean. */
const EXTRA_BEHIND: ExampleWorktree = { ...EXTRA_WORKTREE_101, status: { ...(EXTRA_WORKTREE_101.status as Read), behindDefault: 2 } };

/** The commit ACME-101 committed is on, the one the Undo takes it back to. */
const COMMITTED_101 = (COMMITTED.find((worktree) => worktree.path.endsWith('/ACME-101/billing-api'))?.status as Read).commit;

/** A git that tells which worktrees were undone, and with which point, and gives everything else to `inner`. */
function spyOn(inner: MemoryGit, changes: Partial<GitPort> = {}): { git: MemoryGit; undone: string[] } {
  const undone: string[] = [];
  const git: MemoryGit = {
    ...inner,
    undoMerge: (folder, point) => (undone.push(`${folder} ${point.branch} ${point.merge}..${point.before}`), inner.undoMerge(folder, point)),
    ...changes,
  };
  return { git, undone };
}

async function snapshot(label: string): Promise<RowSnapshot> {
  const row = findRow((await readView(VIEW, manifest)).rows, label);
  if (!row) throw new Error(`no row ${label}`);
  return row;
}

const buttonsOf = async (label: string): Promise<string[][]> => (await snapshot(label)).actions.map(({ command, title, icon }) => [command, title, icon]);
const commandsOf = async (label: string): Promise<string[]> => (await buttonsOf(label)).map(([command = '']) => command);

/** The modal open on the screen, as the user sees it. */
const modals = (): [string, string, string | undefined, boolean, string[]][] =>
  host.openMessages.map((message) => [message.severity, message.text, message.detail, message.modal, message.buttons]);

/** The notices that are not a modal, as the user sees them. */
const notices = (): [string, string, string[]][] => host.messages.filter((message) => !message.modal).map((message) => [message.severity, message.text, message.buttons]);

/** Answers the modal open, with its button or with Cancel (undefined). */
function answerModal(choice: string | undefined): void {
  const modal = host.openMessages.find((message) => message.modal);
  if (!modal) throw new Error('no modal open');
  host.answer(modal, choice);
}

/** Lets the window do what waits on the promises and the timers, as it does between two things the user does. */
const settle = async (): Promise<void> => {
  for (let tries = 0; tries < 20; tries++) await new Promise((resolve) => setTimeout(resolve, 0));
};

beforeEach(() => {
  host.reset();
  host.loadConfigurationDefaults(manifest);
});

async function open(git: GitPort, files: Record<string, string> = {}, context = host.createContext()): Promise<vscode.ExtensionContext> {
  host.setWorkspaceFolders(['/workspace']);
  host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
  const api = start(context, { disk: createExampleDisk('/workspace', files), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  await api.statusesRead();
  await api.referencesWritten();
  return context;
}

/** Presses a button of the row and leaves the click going: it waits for the modal, if any, which the test answers. */
async function press(command: string, label: string): Promise<{ done: Promise<void> }> {
  const done = Promise.resolve(vscode.commands.executeCommand<void>(command, await treeRow(VIEW, label)));
  await settle();
  // Boxed, because a promise returned from an async function would be waited for.
  return { done };
}

/** Updates the row, with its modal confirmed, and waits for the end. */
async function updateRow(label: string): Promise<void> {
  const { done } = await press(UPDATE.command, label);
  answerModal('Update');
  await done;
}

describe('the button Undo update, with the example data', () => {
  it('is on ACME-101 after its Update, with the icon discard, before Sync this repo, and on no row before', async () => {
    await open(createExampleGit('/workspace', COMMITTED));
    for (const label of ['101 billing-api', '201 web-app', '202 shared-types']) expect(await commandsOf(label), label).not.toContain(UNDO_UPDATE.command);
    await updateRow('101 billing-api');
    expect(await snapshot('101 billing-api')).toMatchObject({ contextValue: 'subtask.undo.push', description: '↑2' });
    expect(await buttonsOf('101 billing-api')).toEqual([
      [UNDO_UPDATE.command, 'Undo update', 'discard'],
      [PUSH.command, 'Push', 'repo-push'],
      [SYNC_SUBTASK.command, 'Sync this repo', 'sync'],
    ]);
  });

  it('keeps the button of the row out of the command palette, because the command needs the row', async () => {
    await open(createExampleGit('/workspace', COMMITTED));
    await updateRow('101 billing-api');
    expect(paletteCommands(manifest, host.contextKeyValues()).map(({ command }) => command)).not.toContain(UNDO_UPDATE.command);
  });

  it('asks with a modal: Undo the update of 101?, that the branch goes back and that uncommitted changes stay, and the button Undo update', async () => {
    await open(createExampleGit('/workspace', COMMITTED));
    await updateRow('101 billing-api');
    await press(UNDO_UPDATE.command, '101 billing-api');
    expect(modals()).toEqual([['warning', 'Undo the update of 101?', 'Moves ACME-101-late-fee back to where it was before the update. Uncommitted changes stay.', true, ['Undo update']]]);
  });

  it('changes nothing when the modal is cancelled: no undo, no notice, and the row as it was, with its button', async () => {
    const spy = spyOn(createExampleGit('/workspace', COMMITTED));
    await open(spy.git);
    await updateRow('101 billing-api');
    const { done } = await press(UNDO_UPDATE.command, '101 billing-api');
    answerModal(undefined);
    await done;
    expect(spy.undone).toEqual([]);
    expect(notices()).toEqual([]);
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', contextValue: 'subtask.undo.push', description: '↑2' });
  });

  it('takes the branch of the row, and only it, from the commit of the merge back to the commit of before once confirmed: the row is back to ↓3 with the Update, and no Undo, with no notice', async () => {
    const spy = spyOn(createExampleGit('/workspace', COMMITTED));
    await open(spy.git);
    await updateRow('101 billing-api');
    const merge = (await spy.git.readWorktreeStatus(ACME_101)) as Read;
    const { done } = await press(UNDO_UPDATE.command, '101 billing-api');
    answerModal('Undo update');
    await done;
    expect(spy.undone).toEqual([`${ACME_101} ACME-101-late-fee ${merge.commit}..${COMMITTED_101}`]);
    expect(notices()).toEqual([]);
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', contextValue: 'subtask.update.push', description: '↓3 · no conflicts ↑1' });
    expect(await commandsOf('101 billing-api')).toEqual([UPDATE.command, PUSH.command, SYNC_SUBTASK.command]);
  });

  it('reads the worktree again at the click, and opens no modal, undoes nothing and shows no notice when the branch was pushed after the last reading; the row loses the Undo', async () => {
    const inner = createExampleGit('/workspace', COMMITTED);
    const pushed = { now: false };
    const spy = spyOn(inner, {
      readWorktreeStatus: async (path) => {
        const status = await inner.readWorktreeStatus(path);
        return pushed.now && path === ACME_101 && status.kind === 'read' ? { ...status, unpushed: 0 } : status;
      },
    });
    await open(spy.git);
    await updateRow('101 billing-api');
    expect(await commandsOf('101 billing-api')).toContain(UNDO_UPDATE.command);
    pushed.now = true;
    const { done } = await press(UNDO_UPDATE.command, '101 billing-api');
    await done;
    expect(host.openMessages).toEqual([]);
    expect(spy.undone).toEqual([]);
    expect(notices()).toEqual([]);
    expect(await commandsOf('101 billing-api')).not.toContain(UNDO_UPDATE.command);
  });

  it('does nothing for a button pressed with a row that has no Update to undo, or with no row', async () => {
    const spy = spyOn(createExampleGit('/workspace', COMMITTED));
    await open(spy.git);
    await vscode.commands.executeCommand(UNDO_UPDATE.command);
    await vscode.commands.executeCommand(UNDO_UPDATE.command, await treeRow(VIEW, '101 billing-api'));
    expect(host.openMessages).toEqual([]);
    expect(spy.undone).toEqual([]);
    expect(host.messages).toEqual([]);
  });

  it('shows one error notice with the first line and the button Show output when git refuses, writes the folder, the line and the whole error to the channel, and keeps the Undo on the row', async () => {
    const refused: UndoMergeResult = { kind: 'failed', output: "error: Entry 'docs/CHANGELOG.md' not uptodate. Cannot merge." };
    const spy = spyOn(createExampleGit('/workspace', COMMITTED), { undoMerge: () => Promise.resolve(refused) });
    await open(spy.git);
    await updateRow('101 billing-api');
    const { done } = await press(UNDO_UPDATE.command, '101 billing-api');
    answerModal('Undo update');
    await done;
    expect(notices()).toEqual([['error', "Undo failed in billing-api (101). error: Entry 'docs/CHANGELOG.md' not uptodate. Cannot merge.", ['Show output']]]);
    expect(host.outputLines('Ticketree').slice(-2)).toEqual([`${ACME_101}: error: Entry 'docs/CHANGELOG.md' not uptodate. Cannot merge.`, "error: Entry 'docs/CHANGELOG.md' not uptodate. Cannot merge."]);
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', contextValue: 'subtask.undo.push', description: '↑2' });
  });
});

describe('the Undo update after the Finish, the Abort and a merge started anywhere else', () => {
  it('is on ACME-201 after an Update that stopped in conflict and a Finish, and takes it back to the commit of before, ↓5', async () => {
    const git = createExampleGit('/workspace');
    await open(git);
    await updateRow('201 web-app');
    expect(await commandsOf('201 web-app')).not.toContain(UNDO_UPDATE.command);
    // The person stages the two files, and the watcher has the worktree read again.
    git.stageConflicts(ACME_201);
    host.fireWatchers('changed', `${ACME_201}/src/invoices/list.tsx`);
    for (let tries = 0; tries < 200 && !(await commandsOf('201 web-app')).includes(FINISH_UPDATE.command); tries++) await new Promise((resolve) => setTimeout(resolve, 10));
    await (await press(FINISH_UPDATE.command, '201 web-app')).done;
    expect(await snapshot('201 web-app')).toMatchObject({ contextValue: 'subtask.undo.push', description: '↑3' });
    const { done } = await press(UNDO_UPDATE.command, '201 web-app');
    expect(modals()).toEqual([['warning', 'Undo the update of 201?', 'Moves ACME-201-invoice-filters back to where it was before the update. Uncommitted changes stay.', true, ['Undo update']]]);
    answerModal('Undo update');
    await done;
    expect(await snapshot('201 web-app')).toMatchObject({ description: '↓5 · conflict in 2 files ↑2' });
  });

  it('is never on a merge the Update did not start, after its Finish', async () => {
    const merging = EXAMPLE_WORKTREES.map((worktree) =>
      worktree.path.endsWith('/ACME-201/web-app') && worktree.status.kind === 'read' ? { ...worktree, status: { ...mergingInConflict(worktree.status), localChanges: [] } } : worktree,
    );
    await open(createExampleGit('/workspace', merging));
    await (await press(FINISH_UPDATE.command, '201 web-app')).done;
    expect(await snapshot('201 web-app')).toMatchObject({ contextValue: 'subtask.push', description: '↑3' });
    expect(await commandsOf('201 web-app')).not.toContain(UNDO_UPDATE.command);
  });

  it('takes the Update point away with an Abort that worked, so that a Finish after a merge started anywhere else on the same commit has no Undo', async () => {
    const git = createExampleGit('/workspace');
    const context = await open(git);
    await updateRow('201 web-app');
    expect(context.workspaceState.get(UPDATE_POINTS_KEY)).toMatchObject({ [ACME_201]: { branch: 'ACME-201-invoice-filters' } });
    const aborting = await press(ABORT_UPDATE.command, '201 web-app');
    answerModal('Abort update');
    await aborting.done;
    expect(context.workspaceState.get(UPDATE_POINTS_KEY)).toBeUndefined();
    // A git merge in a terminal, on the commit the Update started on, with nothing in conflict, which the window sees when it reads the worktree again.
    git.startMerge(ACME_201);
    host.fireWatchers('changed', `${ACME_201}/src/invoices/list.tsx`);
    for (let tries = 0; tries < 200 && !(await commandsOf('201 web-app')).includes(FINISH_UPDATE.command); tries++) await new Promise((resolve) => setTimeout(resolve, 10));
    expect((await snapshot('201 web-app')).description).toContain('merging · ready to finish');
    await (await press(FINISH_UPDATE.command, '201 web-app')).done;
    expect(await snapshot('201 web-app')).toMatchObject({ contextValue: 'subtask.push', description: '↑3' });
    expect(await commandsOf('201 web-app')).not.toContain(UNDO_UPDATE.command);
  });
});

describe('the Undo update, on the rows of a Sub-task with an extra worktree', () => {
  it('asks Undo the update of 101 web-app? for the extra, with its repo in the title, and undoes only the worktree of the extra', async () => {
    const spy = spyOn(createExampleGit('/workspace', [...COMMITTED, EXTRA_BEHIND]));
    await open(spy.git, { [`${EXTRA}/${EXTRA_WORKTREE_101.file}`]: '' });
    await updateRow('101 web-app');
    expect(await commandsOf('101 billing-api')).not.toContain(UNDO_UPDATE.command);
    const { done } = await press(UNDO_UPDATE.command, '101 web-app');
    expect(modals()).toEqual([['warning', 'Undo the update of 101 web-app?', 'Moves ACME-101-invoice-late-fee back to where it was before the update. Uncommitted changes stay.', true, ['Undo update']]]);
    answerModal('Undo update');
    await done;
    expect(spy.undone).toHaveLength(1);
    expect(spy.undone[0]).toMatch(new RegExp(`^${EXTRA} `));
  });
});

describe('the Update point in the workspaceState', () => {
  /** The window closed and the same workspace opened again: nothing stays but the `workspaceState`. */
  function closeWindow(context: vscode.ExtensionContext): vscode.ExtensionContext {
    for (const item of context.subscriptions) item.dispose();
    host.reset();
    host.loadConfigurationDefaults(manifest);
    return host.createContext('/extension', context);
  }

  it('keeps the Undo on the row after the window is opened again', async () => {
    const git = createExampleGit('/workspace', COMMITTED);
    const context = await open(git);
    await updateRow('101 billing-api');
    await open(git, {}, closeWindow(context));
    expect(await snapshot('101 billing-api')).toMatchObject({ contextValue: 'subtask.undo.push', description: '↑2' });
    expect(await commandsOf('101 billing-api')).toContain(UNDO_UPDATE.command);
  });

  it('leaves the Update as it worked when the point cannot be kept: no Undo on the row, no notice, and the folder of the worktree with the first line of the error in the channel', async () => {
    await open(createExampleGit('/workspace', COMMITTED));
    host.failWorkspaceState('disk full\nat Memento.update');
    await updateRow('101 billing-api');
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', contextValue: 'subtask.push', description: '↑2' });
    expect(await commandsOf('101 billing-api')).not.toContain(UNDO_UPDATE.command);
    expect(notices()).toEqual([]);
    expect(host.outputLines('Ticketree').filter((line) => line.startsWith(ACME_101))).toEqual([`${ACME_101}: disk full`]);
  });
});

describe('the row of the Sub-task while its Undo update runs', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** A git whose Undo ends only when the test says so, and that tells which worktrees were undone and read. */
  function stalled(worktrees: ExampleWorktree[] = COMMITTED): { git: GitPort; inner: MemoryGit; finish: () => void; undone: string[]; read: string[] } {
    const inner = createExampleGit('/workspace', worktrees);
    const undone: string[] = [];
    const read: string[] = [];
    let finish: () => void = () => undefined;
    const git: GitPort = {
      ...inner,
      undoMerge(folder, point) {
        undone.push(folder);
        return new Promise((resolve) => (finish = () => resolve(inner.undoMerge(folder, point))));
      },
      readWorktreeStatus: (path) => (read.push(path), inner.readWorktreeStatus(path)),
    };
    return { git, inner, finish: () => finish(), undone, read };
  }

  async function opened(git: GitPort, files: Record<string, string> = {}): Promise<void> {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
    start(host.createContext(), { disk: createExampleDisk('/workspace', files), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await vi.advanceTimersByTimeAsync(10_000);
  }

  /** Clicks the button of the row and confirms its modal. */
  async function clickAndConfirm(command: string, button: string, label: string): Promise<{ done: Promise<void> }> {
    const done = Promise.resolve(vscode.commands.executeCommand<void>(command, await treeRow(VIEW, label)));
    await vi.advanceTimersByTimeAsync(0);
    answerModal(button);
    await vi.advanceTimersByTimeAsync(0);
    return { done };
  }

  /** Updates the row, and then clicks Undo update and confirms: the Undo runs until the test finishes it. */
  async function updateThenUndo(label = '101 billing-api'): Promise<{ done: Promise<void> }> {
    await (await clickAndConfirm(UPDATE.command, 'Update', label)).done;
    return clickAndConfirm(UNDO_UPDATE.command, 'Undo update', label);
  }

  const fileItemText = async (): Promise<string | undefined> => {
    await vi.advanceTimersByTimeAsync(0);
    return host.statusBarItems.find((item) => item.visible && item.alignment === StatusBarAlignment.Left)?.text;
  };

  it('shows the icon loading~spin and the description updating…, with no button, from the confirmed modal until the reading of the end, and then the row back to ↓3, with no notice', async () => {
    const undo = stalled();
    await opened(undo.git);
    const { done } = await updateThenUndo();
    expect(undo.undone).toEqual([ACME_101]);
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'updating…', contextValue: 'subtask.running' });
    expect(await buttonsOf('101 billing-api')).toEqual([]);
    undo.finish();
    await done;
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', iconSpin: false, description: '↓3 · no conflicts ↑1' });
    expect(notices()).toEqual([]);
  });

  it('does nothing for a second click with the row of before while the Undo runs: no modal, no undo, no reading', async () => {
    const undo = stalled();
    await opened(undo.git);
    await (await clickAndConfirm(UPDATE.command, 'Update', '101 billing-api')).done;
    const row = await treeRow(VIEW, '101 billing-api');
    const { done } = await clickAndConfirm(UNDO_UPDATE.command, 'Undo update', '101 billing-api');
    const before = host.messages.length;
    const reads = undo.read.length;
    await vscode.commands.executeCommand(UNDO_UPDATE.command, row);
    expect(host.messages).toHaveLength(before);
    expect(undo.undone).toEqual([ACME_101]);
    expect(undo.read).toHaveLength(reads);
    undo.finish();
    await done;
  });

  it('puts only the row of the extra in updating… while its Undo runs, and leaves the row of the primary with its buttons', async () => {
    const undo = stalled([...COMMITTED, EXTRA_BEHIND]);
    await opened(undo.git, { [`${EXTRA}/${EXTRA_WORKTREE_101.file}`]: '' });
    const { done } = await updateThenUndo('101 web-app');
    expect(await snapshot('101 web-app')).toMatchObject({ icon: 'loading', description: 'updating…', contextValue: 'subtask.running' });
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', description: '↓3 · no conflicts ↑1' });
    expect(await commandsOf('101 billing-api')).toEqual([UPDATE.command, PUSH.command, SYNC_SUBTASK.command]);
    undo.finish();
    await done;
  });

  it('keeps the file item as it was at the click during the Undo, and changes it with the row at the end', async () => {
    const undo = stalled();
    host.openTab(new vscode.TabInputText(vscode.Uri.file(`${ACME_101}/src/late-fee.ts`)));
    await opened(undo.git);
    await (await clickAndConfirm(UPDATE.command, 'Update', '101 billing-api')).done;
    const atClick = await fileItemText();
    expect(atClick).toContain('101 · billing-api · ↑2');

    const { done } = await clickAndConfirm(UNDO_UPDATE.command, 'Undo update', '101 billing-api');
    // A reading in the middle, asked by the watcher, already finds the branch back.
    await undo.inner.undoMerge(ACME_101, { branch: 'ACME-101-late-fee', before: COMMITTED_101, merge: ((await undo.inner.readWorktreeStatus(ACME_101)) as Read).commit });
    host.fireWatchers('changed', `${ACME_101}/src/late-fee.ts`);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await snapshot('101 billing-api')).toMatchObject({ description: 'updating…' });
    expect(await fileItemText()).toBe(atClick);

    undo.finish();
    await done;
    const after = await fileItemText();
    expect(after).toContain('↓3');
  });
});

describe('the button Undo update while the Unshallow of billing-api waits in the queue behind the fetch of a Sync', () => {
  const REFERENCE = 'ticketree.reference';

  it('does nothing for a click with the row of before the Unshallow: no modal, no undo, no reading, and the row stays in unshallowing…', async () => {
    let fetching: () => void = () => undefined;
    const fetchStarted = new Promise<void>((resolve) => (fetching = resolve));
    const inner = createExampleGit('/workspace', COMMITTED);
    const read: string[] = [];
    const spy = spyOn(inner, {
      fetch: () => (fetching(), new Promise(() => undefined)),
      readWorktreeStatus: (path) => (read.push(path), inner.readWorktreeStatus(path)),
      async readReference(path) {
        const reading = await inner.readReference(path);
        return path === '/workspace/billing-api' && reading.kind === 'repo' ? { ...reading, shallow: true } : reading;
      },
    });
    await open(spy.git);
    await updateRow('101 billing-api');
    const row = await treeRow(VIEW, '101 billing-api');
    void vscode.commands.executeCommand(SYNC_SUBTASK.command, await treeRow(VIEW, '201 web-app'));
    await fetchStarted;
    void vscode.commands.executeCommand(UNSHALLOW.command, await treeRow(REFERENCE, 'billing-api'));
    for (let tries = 0; tries < 200 && (await snapshot('101 billing-api')).description !== 'unshallowing…'; tries++) await new Promise((resolve) => setTimeout(resolve, 0));
    expect(await snapshot('101 billing-api')).toMatchObject({ description: 'unshallowing…' });
    read.length = 0;
    const messages = host.messages.length;
    await vscode.commands.executeCommand(UNDO_UPDATE.command, row);
    expect(host.openMessages).toEqual([]);
    expect(spy.undone).toEqual([]);
    expect(read).toEqual([]);
    expect(host.messages).toHaveLength(messages);
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'unshallowing…', contextValue: 'subtask.running' });
  });
});
