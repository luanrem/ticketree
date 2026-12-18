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
import type { FinishMergeResult, GitPort, WorktreeStatus } from '../core/ports.ts';
import { PULL } from '../core/pull.ts';
import { COMMIT, COPY_COMMIT_COMMAND } from '../core/commit.ts';
import { PUSH } from '../core/push.ts';
import { SYNC_SUBTASK } from '../core/sync-repos.ts';
import { UNSHALLOW } from '../core/unshallow.ts';
import { ABORT_UPDATE, FINISH_UPDATE } from '../core/update.ts';
import { start } from './start.ts';

const VIEW = 'ticketree.stories';
const ACME_201 = '/workspace/z-tickets/ACME-200/ACME-201/web-app';
const EXTRA = `/workspace/${EXTRA_WORKTREE_101.path}`;

type Read = Extract<WorktreeStatus, { kind: 'read' }>;

/** Every file in conflict of the merge of ACME-201 resolved and staged: ready to finish. */
const resolved = (status: Read): Read => ({ ...status, localChanges: status.localChanges.map((change) => ({ ...change, code: 'M ' })) });

/** The example worktrees with the merge of ACME-201 in progress, as the update-conflict scenario has it; `change` changes the reading of the merge, which is ready to finish by default. */
function withMerge(change: (status: Read) => Read = resolved, extras: ExampleWorktree[] = []): ExampleWorktree[] {
  return [...EXAMPLE_WORKTREES, ...extras].map((worktree) =>
    worktree.path.endsWith('/ACME-201/web-app') && worktree.status.kind === 'read' ? { ...worktree, status: change(mergingInConflict(worktree.status)) } : worktree,
  );
}

/** The extra worktree of ACME-101 with a merge in progress that has nothing in conflict. */
const EXTRA_READY: ExampleWorktree = { ...EXTRA_WORKTREE_101, status: { ...(EXTRA_WORKTREE_101.status as Read), merging: true } };

/** A git that tells which worktrees had their merge finished and which were read, and gives everything else to `inner`. */
function spyOn(inner: GitPort, changes: Partial<GitPort> = {}): { git: GitPort; finished: string[]; read: string[] } {
  const finished: string[] = [];
  const read: string[] = [];
  const git: GitPort = {
    ...inner,
    finishMerge: (folder) => (finished.push(folder), inner.finishMerge(folder)),
    readWorktreeStatus: (path) => (read.push(path), inner.readWorktreeStatus(path)),
    ...changes,
  };
  return { git, finished, read };
}

async function snapshot(label: string): Promise<RowSnapshot> {
  const row = findRow((await readView(VIEW, manifest)).rows, label);
  if (!row) throw new Error(`no row ${label}`);
  return row;
}

const buttonsOf = async (label: string): Promise<string[][]> => (await snapshot(label)).actions.map(({ command, title, icon }) => [command, title, icon]);

const notices = (): [string, string, string[]][] => host.messages.map((message) => [message.severity, message.text, message.buttons]);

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

/** Presses the button Finish update of the row, and waits for the click to be over. */
async function pressFinish(label: string): Promise<void> {
  await vscode.commands.executeCommand(FINISH_UPDATE.command, await treeRow(VIEW, label));
}

describe('the button Finish update, with the example data', () => {
  it('gives ACME-201 ready to finish the buttons Abort update with close and Finish update with check, in this order, before Sync this repo, and not Pull', async () => {
    await open(createExampleGit('/workspace', withMerge((status) => ({ ...resolved(status), behindRemote: 4 }))));
    expect(await snapshot('201 web-app')).toMatchObject({ contextValue: 'subtask.merging.finish', description: 'merging · ready to finish ↑2' });
    expect(await buttonsOf('201 web-app')).toEqual([
      [ABORT_UPDATE.command, 'Abort update', 'close'],
      [FINISH_UPDATE.command, 'Finish update', 'check'],
      [SYNC_SUBTASK.command, 'Sync this repo', 'sync'],
    ]);
    expect((await buttonsOf('201 web-app')).map(([command]) => command)).not.toContain(PULL.command);
  });

  it('gives ACME-201 in conflict the button Abort update and not Finish update, and gives the Sub-tasks with no merge neither', async () => {
    await open(createExampleGit('/workspace', withMerge((status) => status)));
    expect(await snapshot('201 web-app')).toMatchObject({ contextValue: 'subtask.merging', description: 'merging · conflict in 2 files ↑2' });
    expect((await buttonsOf('201 web-app')).map(([command]) => command)).toEqual([ABORT_UPDATE.command, SYNC_SUBTASK.command]);
    for (const label of ['101 billing-api', '202 shared-types']) expect((await buttonsOf(label)).map(([command]) => command), label).not.toContain(FINISH_UPDATE.command);
  });

  it('keeps the button of the row out of the command palette, because the command needs the row', async () => {
    await open(createExampleGit('/workspace', withMerge()));
    expect(paletteCommands(manifest, host.contextKeyValues()).map(({ command }) => command)).not.toContain(FINISH_UPDATE.command);
  });

  it('commits the merge of the worktree of the row, and only it, in one click with no modal, reads it again, and the row loses merging and ↓, with no notice', async () => {
    const spy = spyOn(createExampleGit('/workspace', withMerge()));
    await open(spy.git);
    spy.read.length = 0;
    await pressFinish('201 web-app');
    expect(spy.finished).toEqual([ACME_201]);
    expect(spy.read).toEqual([ACME_201, ACME_201]);
    expect(host.messages).toEqual([]);
    const row = await snapshot('201 web-app');
    expect(row).toMatchObject({ icon: 'repo', contextValue: 'subtask.push', description: '↑3' });
    expect((await buttonsOf('201 web-app')).map(([command]) => command)).toEqual([PUSH.command, SYNC_SUBTASK.command]);
  });

  it.each<[string, ExampleWorktree[], string]>([
    ['the merge was over by then', EXAMPLE_WORKTREES, '↓5 · conflict in 2 files ↑2'],
    ['a file was in conflict again by then', withMerge((status) => status), 'merging · conflict in 2 files ↑2'],
  ])('reads the worktree again at the click, and commits nothing and shows no notice when %s; the row shows that reading', async (_name, then, description) => {
    const ready = createExampleGit('/workspace', withMerge());
    const now = { git: ready };
    const spy = spyOn(ready, { readWorktreeStatus: (path) => now.git.readWorktreeStatus(path) });
    await open(spy.git);
    expect((await buttonsOf('201 web-app')).map(([command]) => command)).toContain(FINISH_UPDATE.command);
    now.git = createExampleGit('/workspace', then);
    await pressFinish('201 web-app');
    expect(spy.finished).toEqual([]);
    expect(host.messages).toEqual([]);
    expect(await snapshot('201 web-app')).toMatchObject({ icon: 'repo', description });
    expect((await buttonsOf('201 web-app')).map(([command]) => command)).not.toContain(FINISH_UPDATE.command);
  });

  it('does nothing for a button pressed with a row whose merge is in conflict, with no merge, or with no row', async () => {
    const spy = spyOn(createExampleGit('/workspace', withMerge((status) => status)));
    await open(spy.git);
    spy.read.length = 0;
    await vscode.commands.executeCommand(FINISH_UPDATE.command);
    await pressFinish('201 web-app');
    await pressFinish('101 billing-api');
    await pressFinish('102 web-app');
    expect(spy.finished).toEqual([]);
    expect(spy.read).toEqual([]);
    expect(host.messages).toEqual([]);
  });

  describe('when git refuses', () => {
    const REFUSED = 'commit-msg: the message must start with a key\nhint: a hint\nhusky - commit-msg script failed (code 1)';

    it('shows one error notice with the first line of the hook and the button Show output, writes the folder, the line and the whole error with no hint to the channel, and keeps the merge on the row', async () => {
      const spy = spyOn(createExampleGit('/workspace', withMerge()), { finishMerge: () => Promise.resolve({ kind: 'failed', output: REFUSED }) });
      await open(spy.git);
      spy.read.length = 0;
      await pressFinish('201 web-app');
      expect(spy.read).toEqual([ACME_201, ACME_201]);
      expect(notices()).toEqual([['error', 'Finish failed in web-app (201). commit-msg: the message must start with a key', ['Show output']]]);
      expect(host.outputLines('Ticketree').slice(-3)).toEqual([`${ACME_201}: commit-msg: the message must start with a key`, 'commit-msg: the message must start with a key', 'husky - commit-msg script failed (code 1)']);
      expect(await snapshot('201 web-app')).toMatchObject({ icon: 'repo', contextValue: 'subtask.merging.finish', description: 'merging · ready to finish ↑2' });
    });
  });
});

describe('the button Finish update, on the rows of a Sub-task with an extra worktree', () => {
  it('commits only the merge of the extra, and says its repo in the error notice: Finish failed in web-app (101)', async () => {
    const spy = spyOn(createExampleGit('/workspace', [...EXAMPLE_WORKTREES, EXTRA_READY]), { finishMerge: (folder) => (spy.finished.push(folder), Promise.resolve({ kind: 'failed', output: 'fatal: nope' })) });
    await open(spy.git, { [`${EXTRA}/${EXTRA_WORKTREE_101.file}`]: '' });
    expect((await buttonsOf('101 web-app')).map(([command]) => command)).toEqual([ABORT_UPDATE.command, FINISH_UPDATE.command, SYNC_SUBTASK.command]);
    await pressFinish('101 web-app');
    expect(spy.finished).toEqual([EXTRA]);
    expect(notices()).toEqual([['error', 'Finish failed in web-app (101). fatal: nope', ['Show output']]]);
  });
});

describe('the row of the Sub-task while its Finish update runs', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** A git whose Finish ends only when the test says so, with the result it says, and that tells which worktrees were read; a reading of the worktree held by the test waits until it lets go. */
  function stalled(worktrees: ExampleWorktree[] = withMerge()): { git: GitPort; finish: (result?: FinishMergeResult) => void; finished: string[]; read: string[]; readsHeld: { hold: boolean; release: () => void } } {
    const inner = createExampleGit('/workspace', worktrees);
    const finished: string[] = [];
    const read: string[] = [];
    let finish: (result?: FinishMergeResult) => void = () => undefined;
    const waiting: (() => void)[] = [];
    const readsHeld = { hold: false, release: () => void waiting.splice(0).forEach((resume) => resume()) };
    const git: GitPort = {
      ...inner,
      finishMerge(folder) {
        finished.push(folder);
        // A Finish that works takes the worktree out of the merge in the imitation, as the git of the sandbox does; a refusal changes nothing.
        return new Promise((resolve) => (finish = (result) => resolve(result ?? inner.finishMerge(folder))));
      },
      async readWorktreeStatus(path) {
        read.push(path);
        if (readsHeld.hold && path === ACME_201) await new Promise<void>((resume) => waiting.push(resume));
        return inner.readWorktreeStatus(path);
      },
    };
    return { git, finish: (result) => finish(result), finished, read, readsHeld };
  }

  async function opened(git: GitPort, files: Record<string, string> = {}): Promise<void> {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
    start(host.createContext(), { disk: createExampleDisk('/workspace', files), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await vi.advanceTimersByTimeAsync(10_000);
  }

  /** Clicks Finish update on the row: the Finish then runs until the test finishes it. */
  async function click(label = '201 web-app'): Promise<{ done: Promise<void> }> {
    const done = Promise.resolve(vscode.commands.executeCommand<void>(FINISH_UPDATE.command, await treeRow(VIEW, label)));
    await vi.advanceTimersByTimeAsync(0);
    // Boxed, because a promise returned from an async function would be waited for.
    return { done };
  }

  const fileItemText = async (): Promise<string | undefined> => {
    await vi.advanceTimersByTimeAsync(0);
    return host.statusBarItems.find((item) => item.visible && item.alignment === StatusBarAlignment.Left)?.text;
  };

  it('shows the icon loading~spin and the description updating…, with no button, from the click until the reading of the end, and then the row with no merge', async () => {
    const finish = stalled();
    await opened(finish.git);
    const { done } = await click();
    expect(finish.finished).toEqual([ACME_201]);
    expect(await snapshot('201 web-app')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'updating…', contextValue: 'subtask.running' });
    expect(await buttonsOf('201 web-app')).toEqual([]);

    // The Finish is over for git, and the reading that follows it has not come.
    finish.readsHeld.hold = true;
    finish.finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(await snapshot('201 web-app')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'updating…' });

    finish.readsHeld.release();
    finish.readsHeld.hold = false;
    await done;
    expect(await snapshot('201 web-app')).toMatchObject({ icon: 'repo', iconSpin: false, contextValue: 'subtask.push', description: '↑3' });
  });

  it('keeps the label, the color of the label and the tooltip of the reading on the row in updating…', async () => {
    const finish = stalled();
    await opened(finish.git);
    const { label, labelColor, tooltip } = await snapshot('201 web-app');
    const { done } = await click();
    expect(await snapshot('201 web-app')).toMatchObject({ label, labelColor, tooltip });
    finish.finish();
    await done;
  });

  it('does nothing for a second click with the row of before while the Finish runs: no commit, no reading, no notice', async () => {
    const finish = stalled();
    await opened(finish.git);
    const row = await treeRow(VIEW, '201 web-app');
    const { done } = await click();
    const reads = finish.read.length;
    await vscode.commands.executeCommand(FINISH_UPDATE.command, row);
    expect(finish.finished).toEqual([ACME_201]);
    expect(finish.read).toHaveLength(reads);
    finish.finish();
    await done;
    expect(host.messages).toEqual([]);
  });

  it('commits once for a second click while the reading of the first click goes on', async () => {
    const finish = stalled();
    await opened(finish.git);
    const row = await treeRow(VIEW, '201 web-app');
    finish.readsHeld.hold = true;
    const first = Promise.resolve(vscode.commands.executeCommand<void>(FINISH_UPDATE.command, row));
    await vi.advanceTimersByTimeAsync(0);
    const second = Promise.resolve(vscode.commands.executeCommand<void>(FINISH_UPDATE.command, row));
    finish.readsHeld.hold = false;
    finish.readsHeld.release();
    await vi.advanceTimersByTimeAsync(0);
    await second;
    finish.finish();
    await first;
    expect(finish.finished).toEqual([ACME_201]);
    expect(host.messages).toEqual([]);
  });

  it('is in updating…, with no button, already while the reading of the click goes on, and a click of Abort update with the row of before does nothing then', async () => {
    const finish = stalled();
    await opened(finish.git);
    const row = await treeRow(VIEW, '201 web-app');
    finish.readsHeld.hold = true;
    const { done } = await click();
    expect(finish.finished).toEqual([]);
    expect(await snapshot('201 web-app')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'updating…', contextValue: 'subtask.running' });
    expect(await buttonsOf('201 web-app')).toEqual([]);

    const reads = finish.read.length;
    await vscode.commands.executeCommand(ABORT_UPDATE.command, row);
    expect(finish.read).toHaveLength(reads);
    expect(host.openMessages).toEqual([]);

    finish.readsHeld.hold = false;
    finish.readsHeld.release();
    await vi.advanceTimersByTimeAsync(0);
    finish.finish();
    await done;
    expect(finish.finished).toEqual([ACME_201]);
    expect(host.messages).toEqual([]);
    expect(await snapshot('201 web-app')).toMatchObject({ icon: 'repo', contextValue: 'subtask.push', description: '↑3' });
  });

  it('goes back to the icon repo after a refusal, with the merge and the buttons as they were, and shows the error notice', async () => {
    const finish = stalled();
    await opened(finish.git);
    const { done } = await click();
    finish.finish({ kind: 'failed', output: 'commit-msg: the message must start with a key' });
    await done;
    expect(await snapshot('201 web-app')).toMatchObject({ icon: 'repo', contextValue: 'subtask.merging.finish', description: 'merging · ready to finish ↑2' });
    expect(host.messages.map((message) => message.text)).toEqual(['Finish failed in web-app (201). commit-msg: the message must start with a key']);
  });

  it('puts only the row of the extra in updating… while its Finish runs, and leaves the row of the primary with its buttons', async () => {
    const finish = stalled([...EXAMPLE_WORKTREES, EXTRA_READY]);
    await opened(finish.git, { [`${EXTRA}/${EXTRA_WORKTREE_101.file}`]: '' });
    const { done } = await click('101 web-app');
    expect(await snapshot('101 web-app')).toMatchObject({ icon: 'loading', description: 'updating…', contextValue: 'subtask.running' });
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', description: '↓3 ●2' });
    expect(await buttonsOf('101 billing-api')).toEqual([
      [COMMIT.command, 'Commit', 'git-commit'],
      [COPY_COMMIT_COMMAND.command, 'Copy command', 'copy'],
      [SYNC_SUBTASK.command, 'Sync this repo', 'sync'],
    ]);
    finish.finish();
    await done;
  });

  it('keeps the file item as it was at the click during the Finish, also when a reading with no merge arrives, and changes it with the row at the end', async () => {
    const finish = stalled();
    host.openTab(new vscode.TabInputText(vscode.Uri.file(`${ACME_201}/src/invoices/list.tsx`)));
    await opened(finish.git);
    const atClick = await fileItemText();
    expect(atClick).toContain('201 · web-app · merging · ready to finish ↑2');

    const { done } = await click();
    expect(await fileItemText()).toBe(atClick);

    // A reading in the middle, asked by the watcher, already finds no merge.
    const inner = createExampleGit('/workspace');
    finish.git.readWorktreeStatus = (path) => inner.readWorktreeStatus(path);
    host.fireWatchers('changed', `${ACME_201}/src/invoices/list.tsx`);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await snapshot('201 web-app')).toMatchObject({ description: 'updating…' });
    expect(await fileItemText()).toBe(atClick);

    finish.finish();
    await done;
    const after = await fileItemText();
    expect(after).not.toContain('merging');
    expect(after).toContain(`201 · web-app · ${(await snapshot('201 web-app')).description}`);
  });
});

describe('the button Finish update while the Unshallow of web-app waits in the queue behind the fetch of a Sync', () => {
  const REFERENCE = 'ticketree.reference';

  it('does nothing for a click with the row of before the Unshallow: no commit, no reading, no notice, and the row stays in unshallowing…', async () => {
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
    await vscode.commands.executeCommand(FINISH_UPDATE.command, row);
    expect(spy.finished).toEqual([]);
    expect(spy.read).toEqual([]);
    expect(host.messages).toEqual([]);
    expect(await snapshot('201 web-app')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'unshallowing…', contextValue: 'subtask.running' });
  });
});
