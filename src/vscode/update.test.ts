import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import manifest from '../../package.json';
import { REFERENCE_REPOS } from '../../scripts/sandbox.ts';
import { paletteCommands } from '../../sim/host/manifest.ts';
import { findRow, readView, treeRow, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { afterCommit, EXAMPLE_WORKTREES, EXTRA_WORKTREE_101, type ExampleWorktree } from '../../sim/ports/example-worktrees.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { host } from '../../sim/vscode/host.ts';
import { StatusBarAlignment } from '../../sim/vscode/types.ts';
import type { GitPort, MergeDefaultResult, WorktreeStatus } from '../core/ports.ts';
import { PUSH } from '../core/push.ts';
import { SYNC_SUBTASK } from '../core/sync-repos.ts';
import { UNSHALLOW } from '../core/unshallow.ts';
import { ABORT_UPDATE, UNDO_UPDATE, UPDATE } from '../core/update.ts';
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

/** A git that tells which worktrees were merged and which were read, and gives everything else to `inner`. */
function spyOn(inner: GitPort, changes: Partial<GitPort> = {}): { git: GitPort; merged: string[]; read: string[] } {
  const merged: string[] = [];
  const read: string[] = [];
  const git: GitPort = {
    ...inner,
    mergeDefault: (folder, defaultBranch) => (merged.push(`${folder} origin/${defaultBranch}`), inner.mergeDefault(folder, defaultBranch)),
    readWorktreeStatus: (path) => (read.push(path), inner.readWorktreeStatus(path)),
    ...changes,
  };
  return { git, merged, read };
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

/** The notices that are not a modal, as the user sees them. */
const notices = (): [string, string, string[]][] => host.messages.filter((message) => !message.modal).map((message) => [message.severity, message.text, message.buttons]);

/** Answers the modal of the Update, with its button or with Cancel (undefined). */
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

/** Presses the button Update of the row and leaves the click going: it waits for the modal, which the test answers. */
async function pressUpdate(label: string): Promise<{ done: Promise<void> }> {
  const done = Promise.resolve(vscode.commands.executeCommand<void>(UPDATE.command, await treeRow(VIEW, label)));
  await settle();
  // Boxed, because a promise returned from an async function would be waited for.
  return { done };
}

describe('the button Update, with the example data', () => {
  it('gives ACME-201, clean and ↓5, the button Update with the icon git-merge, before Sync this repo, and gives ACME-202, with no ↓, none', async () => {
    await open(createExampleGit('/workspace'));
    expect(await snapshot('201 web-app')).toMatchObject({ contextValue: 'subtask.update.push', description: '↓5 · conflict in 2 files ↑2' });
    expect(await buttonsOf('201 web-app')).toEqual([
      [UPDATE.command, 'Update', 'git-merge'],
      [PUSH.command, 'Push', 'repo-push'],
      [SYNC_SUBTASK.command, 'Sync this repo', 'sync'],
    ]);
    expect((await buttonsOf('202 shared-types')).map(([command]) => command)).not.toContain(UPDATE.command);
  });

  it('gives ACME-101, with two files staged, no button Update and the line Update unavailable: local changes in its tooltip', async () => {
    await open(createExampleGit('/workspace'));
    expect((await buttonsOf('101 billing-api')).map(([command]) => command)).not.toContain(UPDATE.command);
    expect((await snapshot('101 billing-api')).tooltip).toContain('Update unavailable: local changes');
  });

  it('keeps the button of the row out of the command palette, because the command needs the row', async () => {
    await open(createExampleGit('/workspace'));
    expect(paletteCommands(manifest, host.contextKeyValues()).map(({ command }) => command)).not.toContain(UPDATE.command);
  });

  it('asks ACME-101 committed with a modal: Update 101 with main?, how many commits come in, no conflicts expected, and the button Update', async () => {
    await open(createExampleGit('/workspace', COMMITTED));
    await pressUpdate('101 billing-api');
    expect(modals()).toEqual([['warning', 'Update 101 with main?', 'Merges 3 commits from origin/main into ACME-101-late-fee.\nNo conflicts expected.', true, ['Update']]]);
  });

  it('asks ACME-201 with the two files it expects in conflict, one per line', async () => {
    await open(createExampleGit('/workspace'));
    await pressUpdate('201 web-app');
    expect(modals()).toEqual([
      ['warning', 'Update 201 with main?', 'Merges 5 commits from origin/main into ACME-201-invoice-filters.\nConflicts expected in 2 files:\nsrc/invoices/filters.tsx\nsrc/invoices/list.tsx', true, ['Update']],
    ]);
  });

  it('changes nothing when the modal is cancelled: no merge, no notice, and the row as it was, with its button', async () => {
    const spy = spyOn(createExampleGit('/workspace', COMMITTED));
    await open(spy.git);
    const before = await snapshot('101 billing-api');
    const { done } = await pressUpdate('101 billing-api');
    answerModal(undefined);
    await done;
    expect(spy.merged).toEqual([]);
    expect(notices()).toEqual([]);
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', contextValue: 'subtask.update.push', description: before.description });
  });

  it('merges origin/main into the worktree of the row, and only it, once confirmed, reads it again, and the row loses ↓ and the button and gets Undo update, with no notice', async () => {
    const spy = spyOn(createExampleGit('/workspace', COMMITTED));
    await open(spy.git);
    spy.read.length = 0;
    const { done } = await pressUpdate('101 billing-api');
    answerModal('Update');
    await done;
    expect(spy.merged).toEqual([`${ACME_101} origin/main`]);
    // The reading of the click, the one of the turn in the queue, and the one of the end.
    expect(spy.read).toEqual([ACME_101, ACME_101, ACME_101]);
    expect(notices()).toEqual([]);
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', contextValue: 'subtask.undo.push', description: '↑2' });
    expect((await buttonsOf('101 billing-api')).map(([command]) => command)).toEqual([UNDO_UPDATE.command, PUSH.command, SYNC_SUBTASK.command]);
  });

  it('leaves ACME-201 with the merge in progress once confirmed, with no notice: the row says merging · conflict in 2 files ↑2 and offers Abort update', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    const { done } = await pressUpdate('201 web-app');
    answerModal('Update');
    await done;
    expect(spy.merged).toEqual([`${ACME_201} origin/main`]);
    expect(notices()).toEqual([]);
    expect(await snapshot('201 web-app')).toMatchObject({ icon: 'repo', contextValue: 'subtask.merging', description: 'merging · conflict in 2 files ↑2', labelColor: 'list.errorForeground' });
    expect((await buttonsOf('201 web-app')).map(([command]) => command)).toEqual([ABORT_UPDATE.command, SYNC_SUBTASK.command]);
  });

  it('reads the worktree again at the click, with no fetch, and opens no modal, merges nothing and shows no notice when a file was staged after the last reading; the row shows the reason', async () => {
    const clean = createExampleGit('/workspace', COMMITTED);
    const now = { git: clean };
    const spy = spyOn(clean, { readWorktreeStatus: (path) => now.git.readWorktreeStatus(path), fetch: () => Promise.reject(new Error('no fetch at the click')) });
    await open(spy.git);
    expect((await buttonsOf('101 billing-api')).map(([command]) => command)).toContain(UPDATE.command);
    const staged = COMMITTED.map((worktree) =>
      worktree.path.endsWith('/ACME-101/billing-api') && worktree.status.kind === 'read' ? { ...worktree, status: { ...worktree.status, localChanges: [{ path: 'src/fees/note.md', oldPath: undefined, code: 'A ' }] } } : worktree,
    );
    now.git = createExampleGit('/workspace', staged);
    const { done } = await pressUpdate('101 billing-api');
    await done;
    expect(host.openMessages).toEqual([]);
    expect(spy.merged).toEqual([]);
    expect(host.messages).toEqual([]);
    const row = await snapshot('101 billing-api');
    expect(row).toMatchObject({ icon: 'repo', description: '↓3 ↑1 ●1' });
    expect(row.tooltip).toContain('Update unavailable: local changes');
    expect((await buttonsOf('101 billing-api')).map(([command]) => command)).not.toContain(UPDATE.command);
  });

  it('does nothing for a button pressed with a row on which the Update does not apply, or with no row', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    spy.read.length = 0;
    await vscode.commands.executeCommand(UPDATE.command);
    await vscode.commands.executeCommand(UPDATE.command, await treeRow(VIEW, '101 billing-api'));
    await vscode.commands.executeCommand(UPDATE.command, await treeRow(VIEW, '202 shared-types'));
    expect(spy.merged).toEqual([]);
    expect(spy.read).toEqual([]);
    expect(host.messages).toEqual([]);
  });

  describe('when git refuses', () => {
    const REFUSED = 'error: The following untracked working tree files would be overwritten by merge:\n\tdocs/CHANGELOG.md\nPlease move or remove them before you merge.\nhint: a hint\nAborting';

    it('shows one error notice with the first line and the button Show output, writes the folder, the line and the whole error with no hint to the channel, and leaves the row as it was', async () => {
      const spy = spyOn(createExampleGit('/workspace', COMMITTED), { mergeDefault: () => Promise.resolve({ kind: 'failed', output: REFUSED, merging: false, conflicted: false }) });
      await open(spy.git);
      spy.read.length = 0;
      const { done } = await pressUpdate('101 billing-api');
      answerModal('Update');
      await done;
      // The reading of the click, the one of the turn in the queue, and the one of the end.
      expect(spy.read).toEqual([ACME_101, ACME_101, ACME_101]);
      expect(notices()).toEqual([['error', 'Update failed in billing-api (101). error: The following untracked working tree files would be overwritten by merge:', ['Show output']]]);
      expect(host.outputLines('Ticketree').slice(-5)).toEqual([
        `${ACME_101}: error: The following untracked working tree files would be overwritten by merge:`,
        'error: The following untracked working tree files would be overwritten by merge:',
        '\tdocs/CHANGELOG.md',
        'Please move or remove them before you merge.',
        'Aborting',
      ]);
      expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', contextValue: 'subtask.update.push', description: '↓3 · no conflicts ↑1' });
    });

    it('undoes the merge a hook stopped with the Abort, and shows the line of the hook', async () => {
      const inner = createExampleGit('/workspace', COMMITTED);
      const aborted: string[] = [];
      const spy = spyOn(inner, {
        mergeDefault: () => Promise.resolve({ kind: 'failed', output: "commit-msg: the message must start with a key\nNot committing merge; use 'git commit' to complete the merge.", merging: true, conflicted: false }),
        abortMerge: (folder) => (aborted.push(folder), Promise.resolve({ kind: 'aborted' })),
      });
      await open(spy.git);
      const { done } = await pressUpdate('101 billing-api');
      answerModal('Update');
      await done;
      expect(aborted).toEqual([ACME_101]);
      expect(notices()).toEqual([['error', 'Update failed in billing-api (101). commit-msg: the message must start with a key', ['Show output']]]);
    });
  });
});

describe('the button Update, on the rows of a Sub-task with an extra worktree', () => {
  it('asks Update 101 web-app with main? for the extra, with its repo in the title, and merges only the worktree of the extra', async () => {
    const spy = spyOn(createExampleGit('/workspace', [...COMMITTED, EXTRA_BEHIND]));
    await open(spy.git, { [`${EXTRA}/${EXTRA_WORKTREE_101.file}`]: '' });
    const { done } = await pressUpdate('101 web-app');
    expect(modals()).toEqual([['warning', 'Update 101 web-app with main?', 'Merges 2 commits from origin/main into ACME-101-invoice-late-fee.\nNo conflicts expected.', true, ['Update']]]);
    answerModal('Update');
    await done;
    expect(spy.merged).toEqual([`${EXTRA} origin/main`]);
  });
});

describe('the row of the Sub-task while its Update runs', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** A git whose Update ends only when the test says so, with the result it says, and that tells which worktrees were read; a reading of the worktree held by the test waits until it lets go. */
  function stalled(worktrees: ExampleWorktree[] = COMMITTED): { git: GitPort; finish: (result?: MergeDefaultResult) => void; merged: string[]; read: string[]; readsHeld: { hold: boolean; release: () => void } } {
    const inner = createExampleGit('/workspace', worktrees);
    const merged: string[] = [];
    const read: string[] = [];
    let finish: (result?: MergeDefaultResult) => void = () => undefined;
    const waiting: (() => void)[] = [];
    const readsHeld = { hold: false, release: () => void waiting.splice(0).forEach((resume) => resume()) };
    const git: GitPort = {
      ...inner,
      mergeDefault(folder, defaultBranch) {
        merged.push(folder);
        // An Update that works takes the worktree to the default in the imitation, as the git of the sandbox does; a refusal changes nothing.
        return new Promise((resolve) => (finish = (result) => resolve(result ?? inner.mergeDefault(folder, defaultBranch))));
      },
      async readWorktreeStatus(path) {
        read.push(path);
        if (readsHeld.hold && path === ACME_101) await new Promise<void>((resume) => waiting.push(resume));
        return inner.readWorktreeStatus(path);
      },
    };
    return { git, finish: (result) => finish(result), merged, read, readsHeld };
  }

  async function opened(git: GitPort, files: Record<string, string> = {}): Promise<void> {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
    start(host.createContext(), { disk: createExampleDisk('/workspace', files), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await vi.advanceTimersByTimeAsync(10_000);
  }

  /** Clicks Update on the row and confirms: the Update then runs until the test finishes it. */
  async function clickAndConfirm(label = '101 billing-api'): Promise<{ done: Promise<void> }> {
    const done = Promise.resolve(vscode.commands.executeCommand<void>(UPDATE.command, await treeRow(VIEW, label)));
    await vi.advanceTimersByTimeAsync(0);
    answerModal('Update');
    await vi.advanceTimersByTimeAsync(0);
    return { done };
  }

  const fileItemText = async (): Promise<string | undefined> => {
    await vi.advanceTimersByTimeAsync(0);
    return host.statusBarItems.find((item) => item.visible && item.alignment === StatusBarAlignment.Left)?.text;
  };

  it('shows the icon loading~spin and the description updating…, with no button, from the confirmed modal until the reading of the end, and then the row with no ↓, with no notice', async () => {
    const update = stalled();
    await opened(update.git);
    const { done } = await clickAndConfirm();
    expect(update.merged).toEqual([ACME_101]);
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'updating…', contextValue: 'subtask.running' });
    expect(await buttonsOf('101 billing-api')).toEqual([]);

    // The Update is over for git, and the reading that follows it has not come.
    update.readsHeld.hold = true;
    update.finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'updating…' });

    update.readsHeld.release();
    update.readsHeld.hold = false;
    await done;
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', iconSpin: false, contextValue: 'subtask.undo.push', description: '↑2' });
    expect(notices()).toEqual([]);
  });

  it('keeps the label, the color of the label and the tooltip of the reading on the row in updating…', async () => {
    const update = stalled();
    await opened(update.git);
    const { label, labelColor, tooltip } = await snapshot('101 billing-api');
    await clickAndConfirm();
    expect(await snapshot('101 billing-api')).toMatchObject({ label, labelColor, tooltip });
  });

  it('does nothing for a second click with the row of before while the Update runs: no modal, no merge, no reading', async () => {
    const update = stalled();
    await opened(update.git);
    const row = await treeRow(VIEW, '101 billing-api');
    const { done } = await clickAndConfirm();
    const before = host.messages.length;
    const reads = update.read.length;
    await vscode.commands.executeCommand(UPDATE.command, row);
    expect(host.messages).toHaveLength(before);
    expect(update.merged).toEqual([ACME_101]);
    expect(update.read).toHaveLength(reads);
    update.finish();
    await done;
  });

  it('does nothing for a second click with the row of before while the modal of the first is open: no second modal', async () => {
    const update = stalled();
    await opened(update.git);
    const row = await treeRow(VIEW, '101 billing-api');
    const first = Promise.resolve(vscode.commands.executeCommand<void>(UPDATE.command, row));
    await vi.advanceTimersByTimeAsync(0);
    const reads = update.read.length;
    await vscode.commands.executeCommand(UPDATE.command, row);
    expect(host.openMessages.filter((message) => message.modal)).toHaveLength(1);
    expect(update.read).toHaveLength(reads);
    answerModal(undefined);
    await first;
    expect(update.merged).toEqual([]);
  });

  it('puts only the row of the extra in updating… while its Update runs, and leaves the row of the primary with its buttons', async () => {
    const update = stalled([...COMMITTED, EXTRA_BEHIND]);
    await opened(update.git, { [`${EXTRA}/${EXTRA_WORKTREE_101.file}`]: '' });
    const { done } = await clickAndConfirm('101 web-app');
    expect(await snapshot('101 web-app')).toMatchObject({ icon: 'loading', description: 'updating…', contextValue: 'subtask.running' });
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', description: '↓3 · no conflicts ↑1' });
    expect((await buttonsOf('101 billing-api')).map(([command]) => command)).toEqual([UPDATE.command, PUSH.command, SYNC_SUBTASK.command]);
    update.finish();
    await done;
  });

  it('puts the row of an Update asked for while another Update runs in updating… from its confirmation, and merges it only when the one before is over', async () => {
    const update = stalled([...COMMITTED, EXTRA_BEHIND]);
    await opened(update.git, { [`${EXTRA}/${EXTRA_WORKTREE_101.file}`]: '' });
    const first = await clickAndConfirm('101 billing-api');
    expect(update.merged).toEqual([ACME_101]);
    expect(await snapshot('101 web-app')).toMatchObject({ icon: 'repo', description: '↓2 · no conflicts' });

    const second = await clickAndConfirm('101 web-app');
    expect(await snapshot('101 web-app')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'updating…', contextValue: 'subtask.running' });
    expect(await buttonsOf('101 web-app')).toEqual([]);
    expect(update.merged).toEqual([ACME_101]);

    update.finish();
    await first.done;
    await vi.advanceTimersByTimeAsync(0);
    expect(update.merged).toEqual([ACME_101, EXTRA]);
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', contextValue: 'subtask.undo.push' });
    expect(await snapshot('101 web-app')).toMatchObject({ description: 'updating…' });
    update.finish();
    await second.done;
    expect(await snapshot('101 web-app')).toMatchObject({ icon: 'repo', iconSpin: false, contextValue: 'subtask.undo.push' });
    expect(notices()).toEqual([]);
  });

  it('skips the Update that waited in the queue and found local changes in its worktree, with the notice Update skipped in web-app (101): local changes., and takes its row out of updating…', async () => {
    const update = stalled([...COMMITTED, EXTRA_BEHIND]);
    await opened(update.git, { [`${EXTRA}/${EXTRA_WORKTREE_101.file}`]: '' });
    const first = await clickAndConfirm('101 billing-api');
    const second = await clickAndConfirm('101 web-app');
    // The user changes a file of the extra while it waits.
    const changed = createExampleGit('/workspace', [...COMMITTED, { ...EXTRA_BEHIND, status: { ...(EXTRA_BEHIND.status as Read), localChanges: [{ path: 'docs/note.md', oldPath: undefined, code: ' M' }] } }]);
    const unchanged = { ...update.git };
    update.git.readWorktreeStatus = (path) => (path === EXTRA ? changed.readWorktreeStatus(path) : unchanged.readWorktreeStatus(path));

    update.finish();
    await first.done;
    await second.done;
    expect(update.merged).toEqual([ACME_101]);
    expect(notices()).toEqual([['info', 'Update skipped in web-app (101): local changes.', []]]);
    expect(await snapshot('101 web-app')).toMatchObject({ icon: 'repo', iconSpin: false, description: '↓2 ●1' });
  });

  it('skips the Update that waited in the queue and found its worktree unreadable, with the notice Update skipped in web-app (101): could not read the worktree. with no button, and merges nothing in it', async () => {
    const update = stalled([...COMMITTED, EXTRA_BEHIND]);
    await opened(update.git, { [`${EXTRA}/${EXTRA_WORKTREE_101.file}`]: '' });
    const first = await clickAndConfirm('101 billing-api');
    const second = await clickAndConfirm('101 web-app');
    // The folder of the extra is taken away while it waits.
    const readable = { ...update.git };
    update.git.readWorktreeStatus = (path) => (path === EXTRA ? Promise.reject(new Error('fatal: cannot change to the folder: No such file or directory')) : readable.readWorktreeStatus(path));

    update.finish();
    await first.done;
    await second.done;
    expect(update.merged).toEqual([ACME_101]);
    expect(notices()).toEqual([['info', 'Update skipped in web-app (101): could not read the worktree.', []]]);
    expect(await snapshot('101 web-app')).toMatchObject({ iconSpin: false });
  });

  it('keeps the file item as it was at the click during the Update, also when a reading with no ↓ arrives, and changes it with the row at the end', async () => {
    const update = stalled();
    host.openTab(new vscode.TabInputText(vscode.Uri.file(`${ACME_101}/src/late-fee.ts`)));
    await opened(update.git);
    const atClick = await fileItemText();
    expect(atClick).toContain('101 · billing-api · ↓3 · no conflicts ↑1');

    const { done } = await clickAndConfirm();
    expect(await fileItemText()).toBe(atClick);

    // A reading in the middle, asked by the watcher, already finds the merge done.
    const merged = createExampleGit('/workspace', COMMITTED.map((worktree) => (worktree.path.endsWith('/ACME-101/billing-api') ? { ...worktree, status: { ...(worktree.status as Read), behindDefault: 0, unpushed: 2 } } : worktree)));
    update.git.readWorktreeStatus = (path) => merged.readWorktreeStatus(path);
    host.fireWatchers('changed', `${ACME_101}/src/late-fee.ts`);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await snapshot('101 billing-api')).toMatchObject({ description: 'updating…' });
    expect(await fileItemText()).toBe(atClick);

    update.finish();
    await done;
    const after = await fileItemText();
    expect(after).not.toContain('↓');
    expect(after).toContain(`101 · billing-api · ${(await snapshot('101 billing-api')).description}`);
  });
});

describe('the button Update while the Unshallow of web-app waits in the queue behind the fetch of a Sync', () => {
  const REFERENCE = 'ticketree.reference';

  it('does nothing for a click with the row of before the Unshallow: no modal, no merge, no reading, and the row stays in unshallowing…', async () => {
    let fetching: () => void = () => undefined;
    const fetchStarted = new Promise<void>((resolve) => (fetching = resolve));
    const inner = createExampleGit('/workspace');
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
    await vscode.commands.executeCommand(UPDATE.command, row);
    expect(host.openMessages).toEqual([]);
    expect(spy.merged).toEqual([]);
    expect(spy.read).toEqual([]);
    expect(host.messages).toEqual([]);
    expect(await snapshot('201 web-app')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'unshallowing…', contextValue: 'subtask.running' });
  });
});
