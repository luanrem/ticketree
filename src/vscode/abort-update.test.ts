import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import manifest from '../../package.json';
import { REFERENCE_REPOS } from '../../scripts/sandbox.ts';
import { paletteCommands } from '../../sim/host/manifest.ts';
import { findRow, readView, treeRow, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { EXAMPLE_WORKTREES, EXTRA_WORKTREE_101, mergingInConflict, type ExampleWorktree } from '../../sim/ports/example-worktrees.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { host } from '../../sim/vscode/host.ts';
import { StatusBarAlignment } from '../../sim/vscode/types.ts';
import type { AbortMergeResult, GitPort, WorktreeStatus } from '../core/ports.ts';
import { PULL } from '../core/pull.ts';
import { COMMIT, COPY_COMMIT_COMMAND } from '../core/commit.ts';
import { SYNC_SUBTASK } from '../core/sync-repos.ts';
import { UNSHALLOW } from '../core/unshallow.ts';
import { ABORT_UPDATE } from '../core/update.ts';
import { start } from './start.ts';

const VIEW = 'ticketree.stories';
const ACME_201 = '/workspace/z-tickets/ACME-200/ACME-201/web-app';
const EXTRA = `/workspace/${EXTRA_WORKTREE_101.path}`;
const TITLE = 'Abort the update of 201?';
const DETAIL = 'Discards the merge in progress, including the files already resolved.';

type Read = Extract<WorktreeStatus, { kind: 'read' }>;

/** The example worktrees with the merge of ACME-201 stopped in conflict, as the update-conflict scenario has them; `change` changes the reading of the merge. */
function withMerge(change: (status: Read) => Read = (status) => status, extras: ExampleWorktree[] = []): ExampleWorktree[] {
  return [...EXAMPLE_WORKTREES, ...extras].map((worktree) =>
    worktree.path.endsWith('/ACME-201/web-app') && worktree.status.kind === 'read' ? { ...worktree, status: change(mergingInConflict(worktree.status)) } : worktree,
  );
}

/** Every file in conflict of the merge of ACME-201 resolved and staged: ready to finish. */
const resolved = (status: Read): Read => ({ ...status, localChanges: status.localChanges.map((change) => ({ ...change, code: 'M ' })) });

/** A git that tells which worktrees were aborted and which were read, and gives everything else to `inner`. */
function spyOn(inner: GitPort, changes: Partial<GitPort> = {}): { git: GitPort; aborted: string[]; read: string[] } {
  const aborted: string[] = [];
  const read: string[] = [];
  const git: GitPort = {
    ...inner,
    abortMerge: (folder) => (aborted.push(folder), inner.abortMerge(folder)),
    readWorktreeStatus: (path) => (read.push(path), inner.readWorktreeStatus(path)),
    ...changes,
  };
  return { git, aborted, read };
}

async function snapshot(label: string): Promise<RowSnapshot> {
  const row = findRow((await readView(VIEW, manifest)).rows, label);
  if (!row) throw new Error(`no row ${label}`);
  return row;
}

const buttonsOf = async (label: string): Promise<string[][]> => (await snapshot(label)).actions.map(({ command, title, icon }) => [command, title, icon]);

/** The modal open on the screen, as the user sees it. */
const modals = (): [string, string, string | undefined, boolean, string[]][] =>
  host.openMessages.map((message) => [message.severity, message.text, message.detail, message.modal, message.buttons]);

/** Answers the modal of the Abort, with its button or with Cancel (undefined). */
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

async function open(git: GitPort, files: Record<string, string> = {}): Promise<void> {
  host.setWorkspaceFolders(['/workspace']);
  host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
  const api = start(host.createContext(), { disk: createExampleDisk('/workspace', files), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  await api.statusesRead();
  await api.referencesWritten();
}

/** Presses the button Abort update of the row and leaves the click going: it waits for the modal, which the test answers. */
async function pressAbort(label: string): Promise<{ done: Promise<void> }> {
  const done = Promise.resolve(vscode.commands.executeCommand<void>(ABORT_UPDATE.command, await treeRow(VIEW, label)));
  await settle();
  // Boxed, because a promise returned from an async function would be waited for.
  return { done };
}

describe('the button Abort update, with the example data', () => {
  it('gives ACME-201 in conflict the button Abort update with the icon close, before Sync this repo, and not Pull, and gives the other Sub-tasks none', async () => {
    await open(createExampleGit('/workspace', withMerge((status) => ({ ...status, behindRemote: 4 }))));
    expect(await snapshot('201 web-app')).toMatchObject({ contextValue: 'subtask.merging', description: 'merging · conflict in 2 files ↑2' });
    expect(await buttonsOf('201 web-app')).toEqual([
      [ABORT_UPDATE.command, 'Abort update', 'close'],
      [SYNC_SUBTASK.command, 'Sync this repo', 'sync'],
    ]);
    expect((await buttonsOf('201 web-app')).map(([command]) => command)).not.toContain(PULL.command);
    for (const label of ['101 billing-api', '202 shared-types']) expect((await buttonsOf(label)).map(([command]) => command), label).not.toContain(ABORT_UPDATE.command);
  });

  it('gives ACME-201 ready to finish the button Abort update too', async () => {
    await open(createExampleGit('/workspace', withMerge(resolved)));
    expect(await snapshot('201 web-app')).toMatchObject({ contextValue: 'subtask.merging.finish', description: 'merging · ready to finish ↑2' });
    expect((await buttonsOf('201 web-app'))[0]).toEqual([ABORT_UPDATE.command, 'Abort update', 'close']);
  });

  it('gives ACME-201 with no merge in progress no button Abort update', async () => {
    await open(createExampleGit('/workspace'));
    expect((await buttonsOf('201 web-app')).map(([command]) => command)).not.toContain(ABORT_UPDATE.command);
  });

  it('keeps the button of the row out of the command palette, because the command needs the row', async () => {
    await open(createExampleGit('/workspace', withMerge()));
    expect(paletteCommands(manifest, host.contextKeyValues()).map(({ command }) => command)).not.toContain(ABORT_UPDATE.command);
  });

  it('asks with a modal: the title Abort the update of 201?, the detail of what is lost and the button Abort update', async () => {
    await open(createExampleGit('/workspace', withMerge()));
    await pressAbort('201 web-app');
    expect(modals()).toEqual([['warning', TITLE, DETAIL, true, ['Abort update']]]);
  });

  it('changes nothing when the modal is cancelled: no abort, no notice, and the row as it was, with its button', async () => {
    const spy = spyOn(createExampleGit('/workspace', withMerge()));
    await open(spy.git);
    const { done } = await pressAbort('201 web-app');
    answerModal(undefined);
    await done;
    expect(spy.aborted).toEqual([]);
    expect(host.messages.filter((message) => !message.modal)).toEqual([]);
    expect(await snapshot('201 web-app')).toMatchObject({ icon: 'repo', contextValue: 'subtask.merging', description: 'merging · conflict in 2 files ↑2' });
  });

  it('aborts the merge of the worktree of the row, and only it, once confirmed, reads it again, and the row is back where it was, with no merge and no notice', async () => {
    const spy = spyOn(createExampleGit('/workspace', withMerge()));
    await open(spy.git);
    const { done } = await pressAbort('201 web-app');
    spy.read.length = 0;
    answerModal('Abort update');
    await done;
    expect(spy.aborted).toEqual([ACME_201]);
    expect(spy.read).toEqual([ACME_201]);
    const row = await snapshot('201 web-app');
    expect(row).toMatchObject({ icon: 'repo', contextValue: 'subtask.update.push' });
    expect(row.description).not.toContain('merging');
    expect(row.description).toContain('↓5');
    expect((await buttonsOf('201 web-app')).map(([command]) => command)).not.toContain(ABORT_UPDATE.command);
    expect(host.messages.filter((message) => !message.modal)).toEqual([]);
  });

  it('reads the worktree again at the click, and opens no modal, aborts nothing and shows no notice when the merge was over by then; the row shows that reading', async () => {
    const merging = createExampleGit('/workspace', withMerge());
    const over = createExampleGit('/workspace');
    const now = { git: merging };
    const spy = spyOn(merging, { readWorktreeStatus: (path) => now.git.readWorktreeStatus(path) });
    await open(spy.git);
    expect((await buttonsOf('201 web-app'))[0]).toEqual([ABORT_UPDATE.command, 'Abort update', 'close']);
    now.git = over;
    const { done } = await pressAbort('201 web-app');
    await done;
    expect(host.messages).toEqual([]);
    expect(spy.aborted).toEqual([]);
    expect((await snapshot('201 web-app')).description).not.toContain('merging');
  });

  it('does nothing for a button pressed with a row that has no merge in progress, or with no row', async () => {
    const spy = spyOn(createExampleGit('/workspace', withMerge()));
    await open(spy.git);
    spy.read.length = 0;
    await vscode.commands.executeCommand(ABORT_UPDATE.command);
    await vscode.commands.executeCommand(ABORT_UPDATE.command, await treeRow(VIEW, '101 billing-api'));
    await vscode.commands.executeCommand(ABORT_UPDATE.command, await treeRow(VIEW, '102 web-app'));
    expect(spy.aborted).toEqual([]);
    expect(spy.read).toEqual([]);
    expect(host.messages).toEqual([]);
  });

  it('writes the line of the notice to the output channel, and aborts nothing, when VS Code does not show the modal', async () => {
    const spy = spyOn(createExampleGit('/workspace', withMerge()));
    await open(spy.git);
    host.failNotices('no window');
    const { done } = await pressAbort('201 web-app');
    await done;
    expect(spy.aborted).toEqual([]);
    expect(host.outputLines('Ticketree')).toContain('Could not show a notice: no window');
  });

  describe('when git refuses', () => {
    const REFUSED = "hint: a hint\nerror: Entry 'src/invoices/list.tsx' not uptodate. Cannot merge.\nfatal: Could not reset index file to revision 'HEAD'.";

    it('shows one error notice with the first line that is not a hint and the button Show output, writes the folder, the line and the whole error with no hint to the channel, and reads the worktree again', async () => {
      const spy = spyOn(createExampleGit('/workspace', withMerge()), { abortMerge: () => Promise.resolve({ kind: 'failed', output: REFUSED }) });
      await open(spy.git);
      const { done } = await pressAbort('201 web-app');
      spy.read.length = 0;
      answerModal('Abort update');
      await done;
      expect(spy.read).toEqual([ACME_201]);
      expect(host.messages.filter((message) => !message.modal).map((message) => [message.severity, message.text, message.buttons])).toEqual([
        ['error', "Abort failed in web-app (201). error: Entry 'src/invoices/list.tsx' not uptodate. Cannot merge.", ['Show output']],
      ]);
      expect(host.outputLines('Ticketree').slice(-3)).toEqual([
        `${ACME_201}: error: Entry 'src/invoices/list.tsx' not uptodate. Cannot merge.`,
        "error: Entry 'src/invoices/list.tsx' not uptodate. Cannot merge.",
        "fatal: Could not reset index file to revision 'HEAD'.",
      ]);
      expect(await snapshot('201 web-app')).toMatchObject({ icon: 'repo', contextValue: 'subtask.merging', description: 'merging · conflict in 2 files ↑2' });
    });
  });
});

describe('the button Abort update, on the rows of a Sub-task with an extra worktree', () => {
  it('asks Abort the update of 101 web-app? for the extra, with its repo in the title, and aborts only the worktree of the extra', async () => {
    const extra: ExampleWorktree = { ...EXTRA_WORKTREE_101, status: { ...(EXTRA_WORKTREE_101.status as Read), merging: true } };
    const spy = spyOn(createExampleGit('/workspace', [...EXAMPLE_WORKTREES, extra]));
    await open(spy.git, { [`${EXTRA}/${EXTRA_WORKTREE_101.file}`]: '' });
    expect((await buttonsOf('101 web-app'))[0]).toEqual([ABORT_UPDATE.command, 'Abort update', 'close']);
    const { done } = await pressAbort('101 web-app');
    expect(modals()).toEqual([['warning', 'Abort the update of 101 web-app?', DETAIL, true, ['Abort update']]]);
    answerModal('Abort update');
    await done;
    expect(spy.aborted).toEqual([EXTRA]);
  });
});

describe('the row of the Sub-task while its Abort update runs', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** A git whose Abort ends only when the test says so, with the result it says, and that tells which worktrees were read; a reading of the worktree held by the test waits until it lets go. */
  function stalled(worktrees: ExampleWorktree[] = withMerge()): { git: GitPort; finish: (result?: AbortMergeResult) => void; aborted: string[]; read: string[]; readsHeld: { hold: boolean; release: () => void } } {
    const inner = createExampleGit('/workspace', worktrees);
    const aborted: string[] = [];
    const read: string[] = [];
    let finish: (result?: AbortMergeResult) => void = () => undefined;
    const waiting: (() => void)[] = [];
    const readsHeld = { hold: false, release: () => void waiting.splice(0).forEach((resume) => resume()) };
    const git: GitPort = {
      ...inner,
      abortMerge(folder) {
        aborted.push(folder);
        // An Abort that works takes the worktree out of the merge in the imitation, as the git of the sandbox does; a refusal changes nothing.
        return new Promise((resolve) => (finish = (result) => resolve(result ?? inner.abortMerge(folder))));
      },
      async readWorktreeStatus(path) {
        read.push(path);
        if (readsHeld.hold && path === ACME_201) await new Promise<void>((resume) => waiting.push(resume));
        return inner.readWorktreeStatus(path);
      },
    };
    return { git, finish: (result) => finish(result), aborted, read, readsHeld };
  }

  async function opened(git: GitPort, files: Record<string, string> = {}): Promise<void> {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
    start(host.createContext(), { disk: createExampleDisk('/workspace', files), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await vi.advanceTimersByTimeAsync(10_000);
  }

  /** Clicks Abort update on the row and confirms: the Abort then runs until the test finishes it. */
  async function clickAndConfirm(label = '201 web-app'): Promise<{ done: Promise<void> }> {
    const done = Promise.resolve(vscode.commands.executeCommand<void>(ABORT_UPDATE.command, await treeRow(VIEW, label)));
    await vi.advanceTimersByTimeAsync(0);
    answerModal('Abort update');
    await vi.advanceTimersByTimeAsync(0);
    return { done };
  }

  const fileItemText = async (): Promise<string | undefined> => {
    await vi.advanceTimersByTimeAsync(0);
    return host.statusBarItems.find((item) => item.visible && item.alignment === StatusBarAlignment.Left)?.text;
  };

  it('shows the icon loading~spin and the description updating…, with no button, from the confirmed modal until the reading of the end, and then the row with no merge', async () => {
    const abort = stalled();
    await opened(abort.git);
    const { done } = await clickAndConfirm();
    expect(abort.aborted).toEqual([ACME_201]);
    expect(await snapshot('201 web-app')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'updating…', contextValue: 'subtask.running' });
    expect(await buttonsOf('201 web-app')).toEqual([]);

    // The Abort is over for git, and the reading that follows it has not come.
    abort.readsHeld.hold = true;
    abort.finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(await snapshot('201 web-app')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'updating…' });

    abort.readsHeld.release();
    abort.readsHeld.hold = false;
    await done;
    expect(await snapshot('201 web-app')).toMatchObject({ icon: 'repo', iconSpin: false, contextValue: 'subtask.update.push' });
  });

  it('keeps the label, the color of the label and the tooltip of the reading on the row in updating…', async () => {
    const abort = stalled();
    await opened(abort.git);
    const { label, labelColor, tooltip } = await snapshot('201 web-app');
    await clickAndConfirm();
    expect(await snapshot('201 web-app')).toMatchObject({ label, labelColor, tooltip });
  });

  it('does nothing for a second click with the row of before while the Abort runs: no modal, no abort, no reading', async () => {
    const abort = stalled();
    await opened(abort.git);
    const row = await treeRow(VIEW, '201 web-app');
    const { done } = await clickAndConfirm();
    const before = host.messages.length;
    const reads = abort.read.length;
    await vscode.commands.executeCommand(ABORT_UPDATE.command, row);
    expect(host.messages).toHaveLength(before);
    expect(abort.aborted).toEqual([ACME_201]);
    expect(abort.read).toHaveLength(reads);
    abort.finish();
    await done;
  });

  it('opens one modal only for a second click while the reading of the first click goes on, and aborts once', async () => {
    const abort = stalled();
    await opened(abort.git);
    const row = await treeRow(VIEW, '201 web-app');
    abort.readsHeld.hold = true;
    const first = Promise.resolve(vscode.commands.executeCommand<void>(ABORT_UPDATE.command, row));
    await vi.advanceTimersByTimeAsync(0);
    const second = Promise.resolve(vscode.commands.executeCommand<void>(ABORT_UPDATE.command, row));
    abort.readsHeld.hold = false;
    abort.readsHeld.release();
    await vi.advanceTimersByTimeAsync(0);
    await second;
    expect(host.openMessages.filter((message) => message.modal)).toHaveLength(1);
    answerModal('Abort update');
    await vi.advanceTimersByTimeAsync(0);
    abort.finish();
    await first;
    expect(abort.aborted).toEqual([ACME_201]);
    expect(host.messages.filter((message) => message.modal)).toHaveLength(1);
    expect(host.messages.filter((message) => !message.modal)).toEqual([]);
  });

  it('does nothing for a second click with the row of before while the modal of the first is open: no second modal', async () => {
    const abort = stalled();
    await opened(abort.git);
    const row = await treeRow(VIEW, '201 web-app');
    const first = Promise.resolve(vscode.commands.executeCommand<void>(ABORT_UPDATE.command, row));
    await vi.advanceTimersByTimeAsync(0);
    const reads = abort.read.length;
    await vscode.commands.executeCommand(ABORT_UPDATE.command, row);
    expect(host.openMessages.filter((message) => message.modal)).toHaveLength(1);
    expect(abort.read).toHaveLength(reads);
    answerModal(undefined);
    await first;
    expect(abort.aborted).toEqual([]);
  });

  it('goes back to the icon repo after a refusal, with the merge and the button as they were, and shows the error notice', async () => {
    const abort = stalled();
    await opened(abort.git);
    const { done } = await clickAndConfirm();
    abort.finish({ kind: 'failed', output: 'fatal: nope' });
    await done;
    expect(await snapshot('201 web-app')).toMatchObject({ icon: 'repo', contextValue: 'subtask.merging', description: 'merging · conflict in 2 files ↑2' });
    expect(host.messages.filter((message) => !message.modal).map((message) => message.text)).toEqual(['Abort failed in web-app (201). fatal: nope']);
  });

  it('puts only the row of the extra in updating… while its Abort runs, and leaves the row of the primary with its buttons', async () => {
    const extra: ExampleWorktree = { ...EXTRA_WORKTREE_101, status: { ...(EXTRA_WORKTREE_101.status as Read), merging: true } };
    const abort = stalled([...EXAMPLE_WORKTREES, extra]);
    await opened(abort.git, { [`${EXTRA}/${EXTRA_WORKTREE_101.file}`]: '' });
    const { done } = await clickAndConfirm('101 web-app');
    expect(await snapshot('101 web-app')).toMatchObject({ icon: 'loading', description: 'updating…', contextValue: 'subtask.running' });
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', description: '↓3 ●2' });
    expect(await buttonsOf('101 billing-api')).toEqual([
      [COMMIT.command, 'Commit', 'git-commit'],
      [COPY_COMMIT_COMMAND.command, 'Copy command', 'copy'],
      [SYNC_SUBTASK.command, 'Sync this repo', 'sync'],
    ]);
    abort.finish();
    await done;
  });

  it('keeps the file item as it was at the click during the Abort, also when a reading with no merge arrives, and changes it with the row at the end', async () => {
    const abort = stalled();
    host.openTab(new vscode.TabInputText(vscode.Uri.file(`${ACME_201}/src/invoices/list.tsx`)));
    await opened(abort.git);
    const atClick = await fileItemText();
    expect(atClick).toContain('201 · web-app · merging · conflict in 2 files ↑2');

    const { done } = await clickAndConfirm();
    expect(await fileItemText()).toBe(atClick);

    // A reading in the middle, asked by the watcher, already finds no merge.
    const inner = createExampleGit('/workspace');
    abort.git.readWorktreeStatus = (path) => inner.readWorktreeStatus(path);
    host.fireWatchers('changed', `${ACME_201}/src/invoices/list.tsx`);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await snapshot('201 web-app')).toMatchObject({ description: 'updating…' });
    expect(await fileItemText()).toBe(atClick);

    abort.finish();
    await done;
    const after = await fileItemText();
    expect(after).not.toContain('merging');
    expect(after).toContain(`201 · web-app · ${(await snapshot('201 web-app')).description}`);
  });
});

describe('the button Abort update while the Unshallow of web-app waits in the queue behind the fetch of a Sync', () => {
  const REFERENCE = 'ticketree.reference';

  it('does nothing for a click with the row of before the Unshallow: no modal, no abort, no reading, and the row stays in unshallowing…', async () => {
    let fetching: () => void = () => undefined;
    const fetchStarted = new Promise<void>((resolve) => (fetching = resolve));
    const inner = createExampleGit('/workspace', withMerge());
    const spy = spyOn(inner, {
      fetch: () => (fetching(), new Promise(() => undefined)),
      async readReference(path) {
        const reading = await inner.readReference(path);
        return path === '/workspace/web-app' && reading.kind === 'repo' ? { ...reading, shallow: true } : reading;
      },
    });
    await open(spy.git);
    void vscode.commands.executeCommand(SYNC_SUBTASK.command, await treeRow(VIEW, '101 billing-api'));
    await fetchStarted;
    const row = await treeRow(VIEW, '201 web-app');
    void vscode.commands.executeCommand(UNSHALLOW.command, await treeRow(REFERENCE, 'web-app'));
    for (let tries = 0; tries < 200 && (await snapshot('201 web-app')).description !== 'unshallowing…'; tries++) await new Promise((resolve) => setTimeout(resolve, 0));
    expect(await snapshot('201 web-app')).toMatchObject({ description: 'unshallowing…' });
    spy.read.length = 0;
    await vscode.commands.executeCommand(ABORT_UPDATE.command, row);
    expect(spy.aborted).toEqual([]);
    expect(spy.read).toEqual([]);
    expect(host.messages).toEqual([]);
    expect(await snapshot('201 web-app')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'unshallowing…', contextValue: 'subtask.running' });
  });
});
