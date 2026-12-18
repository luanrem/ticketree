import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import manifest from '../../package.json';
import { REFERENCE_REPOS } from '../../scripts/sandbox.ts';
import { findRow, readView, treeRow, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { paletteCommands } from '../../sim/host/manifest.ts';
import { EXAMPLE_WORKTREES, EXTRA_WORKTREE_101 } from '../../sim/ports/example-worktrees.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { host } from '../../sim/vscode/host.ts';
import { StatusBarAlignment } from '../../sim/vscode/types.ts';
import type { GitPort, PullResult, WorktreeStatus } from '../core/ports.ts';
import { COMMIT, COPY_COMMIT_COMMAND } from '../core/commit.ts';
import { PULL } from '../core/pull.ts';
import { START } from '../core/start-subtask.ts';
import { SYNC_SUBTASK } from '../core/sync-repos.ts';
import { UNSHALLOW } from '../core/unshallow.ts';
import { start } from './start.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';

const VIEW = 'ticketree.stories';
const ACME_202 = '/workspace/z-tickets/ACME-200/ACME-202/shared-types';

/** Acts as the user pressing the button Pull of the row: the command of the button, with the row as the only argument. */
async function pressPull(label: string): Promise<void> {
  await vscode.commands.executeCommand(PULL.command, await treeRow(VIEW, label));
}

async function snapshot(label: string): Promise<RowSnapshot> {
  const row = findRow((await readView(VIEW, manifest)).rows, label);
  if (!row) throw new Error(`no row ${label}`);
  return row;
}

const buttonsOf = async (label: string): Promise<string[][]> => (await snapshot(label)).actions.map(({ command, title, icon }) => [command, title, icon]);

/** A git that tells which worktrees were pulled, which were fetched and which were read, and gives everything else to `inner`. */
function spyOn(inner: GitPort, changes: Partial<GitPort> = {}): { git: GitPort; pulled: string[]; fetched: string[]; read: string[] } {
  const pulled: string[] = [];
  const fetched: string[] = [];
  const read: string[] = [];
  const git: GitPort = {
    ...inner,
    pull: (folder) => (pulled.push(folder), inner.pull(folder)),
    fetch: (folder) => (fetched.push(folder), inner.fetch(folder)),
    readWorktreeStatus: (path) => (read.push(path), inner.readWorktreeStatus(path)),
    ...changes,
  };
  return { git, pulled, fetched, read };
}

beforeEach(() => {
  host.reset();
  host.loadConfigurationDefaults(manifest);
});

async function open(git: GitPort = createExampleGit('/workspace')): Promise<void> {
  host.setWorkspaceFolders(['/workspace']);
  host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
  const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  await api.statusesRead();
  await api.referencesWritten();
}

describe('the button Pull, with the example data', () => {
  it('gives the Sub-task ACME-202, which is ⇣4 from remote, the button Pull with the icon repo-pull, and gives ACME-101 and ACME-201, which have no ⇣, none', async () => {
    await open();
    expect(await snapshot('202 shared-types')).toMatchObject({ contextValue: 'subtask.behindRemote', description: '⇣4 from remote' });
    expect((await buttonsOf('202 shared-types'))[0]).toEqual([PULL.command, 'Pull', 'repo-pull']);
    for (const label of ['101 billing-api', '201 web-app']) {
      expect((await buttonsOf(label)).map(([command]) => command), label).not.toContain(PULL.command);
    }
  });

  it('gives ACME-202 no button Pull while a merge is in progress in it, though it is still behind its own remote branch', async () => {
    const example = createExampleGit('/workspace');
    await open({
      ...example,
      async readWorktreeStatus(path) {
        const status = await example.readWorktreeStatus(path);
        if (path !== ACME_202 || status.kind !== 'read') return status;
        return { ...status, merging: true, localChanges: [{ path: 'src/filters.ts', oldPath: undefined, code: 'UU' }] };
      },
    });
    expect(await snapshot('202 shared-types')).toMatchObject({ contextValue: 'subtask.merging', description: 'merging · conflict in 1 file' });
    expect((await buttonsOf('202 shared-types')).map(([command]) => command)).not.toContain(PULL.command);
  });

  it('puts the button Sync this repo after Pull on ACME-202, gives ACME-101 only Sync this repo, and gives the Sub-task with no worktree no button but Start', async () => {
    await open();
    expect(await buttonsOf('202 shared-types')).toEqual([
      [PULL.command, 'Pull', 'repo-pull'],
      [SYNC_SUBTASK.command, 'Sync this repo', 'sync'],
    ]);
    expect(await buttonsOf('101 billing-api')).toEqual([
      [COMMIT.command, 'Commit', 'git-commit'],
      [COPY_COMMIT_COMMAND.command, 'Copy command', 'copy'],
      [SYNC_SUBTASK.command, 'Sync this repo', 'sync'],
    ]);
    expect(await buttonsOf('102 web-app')).toEqual([[START.command, 'Start', 'play']]);
  });

  it('puts the button Pull on no other kind of row than the Sub-tasks that are behind their remote branch', async () => {
    await open();
    const walk = (list: RowSnapshot[]): RowSnapshot[] => list.flatMap((row) => [row, ...walk(row.children)]);
    const withButton = walk((await readView(VIEW, manifest)).rows).filter((row) => row.actions.some(({ command }) => command === PULL.command));
    expect(withButton.map((row) => [row.contextValue, row.label])).toEqual([['subtask.behindRemote', '202 shared-types']]);
  });

  it('keeps the button of the row out of the command palette, because the command needs the row', async () => {
    await open();
    expect(paletteCommands(manifest, host.contextKeyValues()).map(({ command }) => command)).not.toContain(PULL.command);
  });

  it('keeps the button Pull on the row of ACME-202 when its repo has no access: ⇣4 from remote no access', async () => {
    const failing = spyOn(createExampleGit('/workspace'), { fetch: () => Promise.resolve({ kind: 'failed', detail: 'fatal: nope', output: 'fatal: nope' }) });
    await open(failing.git);
    await vscode.commands.executeCommand(SYNC_SUBTASK.command, await treeRow(VIEW, '202 shared-types'));
    expect(await snapshot('202 shared-types')).toMatchObject({ description: '⇣4 from remote no access', labelColor: 'list.errorForeground' });
    expect((await buttonsOf('202 shared-types')).map(([command]) => command)).toEqual([PULL.command, SYNC_SUBTASK.command]);
  });

  it('pulls the worktree of the row, and only it, reads that worktree again, and the row is level with its remote branch: no ⇣, no Pull button, only Sync this repo', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    spy.read.length = 0;
    await pressPull('202 shared-types');
    expect(spy.pulled).toEqual([ACME_202]);
    expect(spy.read).toEqual([ACME_202]);
    expect(await snapshot('202 shared-types')).toMatchObject({ contextValue: 'subtask', description: '', labelColor: '' });
    expect(await buttonsOf('202 shared-types')).toEqual([[SYNC_SUBTASK.command, 'Sync this repo', 'sync']]);
  });

  it('does not fetch', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    await pressPull('202 shared-types');
    expect(spy.fetched).toEqual([]);
  });

  it('asks for no confirmation, and shows no message at all, not even of information, when it works', async () => {
    await open();
    await pressPull('202 shared-types');
    expect(host.messages).toEqual([]);
  });

  describe('when git refuses', () => {
    const HINTS = "hint: Diverging branches can't be fast-forwarded, you need to either:\nhint:\nhint: \tgit merge --no-ff\nhint:\nhint: or:\nhint:\nhint: \tgit rebase";
    const REFUSED = `${HINTS}\nfatal: Not possible to fast-forward, aborting.`;
    const refusing = (output: string): GitPort => spyOn(createExampleGit('/workspace'), { pull: () => Promise.resolve({ kind: 'failed', output }) }).git;

    it('reads the worktree again, changes nothing on the row, and shows one error notice with the text of the first line that is not a hint and the button Show output', async () => {
      const spy = spyOn(createExampleGit('/workspace'), { pull: () => Promise.resolve({ kind: 'failed', output: REFUSED }) });
      await open(spy.git);
      spy.read.length = 0;
      await pressPull('202 shared-types');
      expect(spy.read).toEqual([ACME_202]);
      expect(host.messages.map((message) => [message.severity, message.text, message.buttons, message.modal])).toEqual([
        ['error', 'Pull failed in shared-types (202). fatal: Not possible to fast-forward, aborting.', ['Show output'], false],
      ]);
      expect(await snapshot('202 shared-types')).toMatchObject({ contextValue: 'subtask.behindRemote', description: '⇣4 from remote' });
    });

    it('is refused by the git of the imitation for ACME-202 with a commit of its own, with the warning and the channel of a git that gives nine lines of hints: no hint in either, and the row as it was', async () => {
      const worktrees = EXAMPLE_WORKTREES.map((worktree) => {
        if (`/workspace/${worktree.path}` !== ACME_202 || worktree.status.kind !== 'read') return worktree;
        return { ...worktree, status: { ...worktree.status, unpushed: 1 } };
      });
      await open(createExampleGit('/workspace', worktrees));
      expect(await snapshot('202 shared-types')).toMatchObject({ contextValue: 'subtask.behindRemote.push', description: '⇣4 from remote ↑1' });
      await pressPull('202 shared-types');
      expect(host.messages.map((message) => [message.severity, message.text, message.buttons])).toEqual([['error', 'Pull failed in shared-types (202). fatal: Not possible to fast-forward, aborting.', ['Show output']]]);
      const lines = host.outputLines('Ticketree');
      const at = lines.indexOf(`${ACME_202}: fatal: Not possible to fast-forward, aborting.`);
      expect(at).toBeGreaterThanOrEqual(0);
      expect(lines.slice(at)).toEqual([`${ACME_202}: fatal: Not possible to fast-forward, aborting.`, 'fatal: Not possible to fast-forward, aborting.']);
      expect(lines.filter((line) => line.startsWith('hint:'))).toEqual([]);
      expect(await snapshot('202 shared-types')).toMatchObject({ contextValue: 'subtask.behindRemote.push', description: '⇣4 from remote ↑1' });
    });

    it('writes the folder and the first line to the output channel Ticketree, and then the whole error with no hint, in order', async () => {
      await open(refusing(REFUSED));
      await pressPull('202 shared-types');
      const lines = host.outputLines('Ticketree');
      const at = lines.indexOf(`${ACME_202}: fatal: Not possible to fast-forward, aborting.`);
      expect(at).toBeGreaterThanOrEqual(0);
      expect(lines.slice(at)).toEqual([`${ACME_202}: fatal: Not possible to fast-forward, aborting.`, 'fatal: Not possible to fast-forward, aborting.']);
    });

    it('writes the files that blocked the Pull to the output channel', async () => {
      const output = 'error: The following untracked working tree files would be overwritten by merge:\n\tdocs/filters.md\nPlease move or remove them before you merge.\nAborting';
      await open(refusing(output));
      await pressPull('202 shared-types');
      expect(host.outputLines('Ticketree').slice(-5)).toEqual([
        `${ACME_202}: error: The following untracked working tree files would be overwritten by merge:`,
        'error: The following untracked working tree files would be overwritten by merge:',
        '\tdocs/filters.md',
        'Please move or remove them before you merge.',
        'Aborting',
      ]);
    });

    it('says detached HEAD when the worktree is on no branch at the click', async () => {
      await open(refusing('detached HEAD'));
      await pressPull('202 shared-types');
      expect(host.messages.map((message) => [message.severity, message.text, message.buttons])).toEqual([['error', 'Pull failed in shared-types (202). detached HEAD', ['Show output']]]);
    });

    it('takes the user and the password of an address out of the notice and of the output channel', async () => {
      const output = "fatal: unable to access 'https://usuario:segredo@host/r.git/': The requested URL returned error: 401";
      await open(refusing(output));
      await pressPull('202 shared-types');
      expect(host.messages.map((message) => message.text)).toEqual(["Pull failed in shared-types (202). fatal: unable to access 'https://host/r.git/': The requested URL returned error: 401"]);
      expect(host.outputLines('Ticketree').join('\n')).not.toMatch(/usuario|segredo/);
    });

    it('opens the output channel when the user picks Show output', async () => {
      await open(refusing(REFUSED));
      await pressPull('202 shared-types');
      const [message] = host.openMessages;
      if (!message) throw new Error('no notice');
      expect(host.outputShown('Ticketree')).toBe(false);
      host.answer(message, 'Show output');
      await Promise.resolve();
      expect(host.outputShown('Ticketree')).toBe(true);
    });

    it('shows one notice for each click that failed', async () => {
      await open(refusing(REFUSED));
      await pressPull('202 shared-types');
      await pressPull('202 shared-types');
      expect(host.messages.map((message) => message.text)).toEqual(Array(2).fill('Pull failed in shared-types (202). fatal: Not possible to fast-forward, aborting.'));
    });
  });

  it('shows no notice, and nothing in the output channel about a Pull, when the Pull works', async () => {
    await open();
    await pressPull('202 shared-types');
    expect(host.messages).toEqual([]);
    expect(host.outputLines('Ticketree').filter((line) => line.includes('Pull'))).toEqual([]);
  });

  it('pulls at once, without waiting for a Sync that is stopped in the middle of its fetch', async () => {
    let stopped: () => void = () => undefined;
    const fetching = new Promise<void>((resolve) => (stopped = resolve));
    const spy = spyOn(createExampleGit('/workspace'), { fetch: () => (stopped(), new Promise(() => undefined)) });
    await open(spy.git);
    void vscode.commands.executeCommand(SYNC_SUBTASK.command, await treeRow(VIEW, '202 shared-types'));
    await fetching;
    await pressPull('202 shared-types');
    expect(spy.pulled).toEqual([ACME_202]);
    expect(await snapshot('202 shared-types')).toMatchObject({ description: '' });
  });

  it('does nothing for a button pressed with a row that has nothing to pull, or with no row', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    spy.read.length = 0;
    await vscode.commands.executeCommand(PULL.command);
    await vscode.commands.executeCommand(PULL.command, await treeRow(VIEW, '101 billing-api'));
    await vscode.commands.executeCommand(PULL.command, await treeRow(VIEW, '102 web-app'));
    await vscode.commands.executeCommand(PULL.command, await treeRow(VIEW, '200 Invoice list filters'));
    expect(spy.pulled).toEqual([]);
    expect(spy.read).toEqual([]);
    expect(host.messages).toEqual([]);
  });
});

describe('the row of the Sub-task while its Pull runs', () => {
  const LEVEL_READING: WorktreeStatus = { kind: 'read', branch: { kind: 'branch', name: 'ACME-202-filter-types' }, defaultBranch: 'main', commit: '3c2a7d9e5f1b6c0a8d4e2f9b7c5a1d3e0f6b8c42', defaultCommit: '7e3f5a1b2c4d6e8f0a9b1c3d5e7f2a4b6c8d0e02', behindDefault: 0, behindRemote: 0, unpushed: 0, localOnly: false, localChanges: [], shallow: false, merging: false, huskyCommitted: false, huskyGenerated: false, hooksPath: undefined, lockfiles: [], dependenciesCommitted: false };

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** Lets what waits on the timers and on the promises run, as the window does between two things the user does. */
  async function settle(ms = 10_000): Promise<void> {
    await vi.advanceTimersByTimeAsync(ms);
  }

  /** A git whose Pull ends only when the test says so, with the result it says; and which the test can make read ACME-202 as level with its remote branch. */
  function stalled(): { git: GitPort; finish: (result?: PullResult) => void; pulled: string[]; readsHeld: { hold: boolean; release: () => void }; level: { now: boolean } } {
    const inner = createExampleGit('/workspace');
    const pulled: string[] = [];
    let finish: (result?: PullResult) => void = () => undefined;
    const level = { now: false };
    const readsHeld = { hold: false, release: () => undefined as void };
    const waiting: (() => void)[] = [];
    readsHeld.release = () => waiting.splice(0).forEach((resume) => resume());
    const git: GitPort = {
      ...inner,
      pull(folder) {
        pulled.push(folder);
        return new Promise((resolve) => {
          // A Pull that works takes the worktree to its remote branch in the imitation, as the git of the sandbox does; a refusal changes nothing.
          finish = (result) => resolve(result ?? inner.pull(folder));
        });
      },
      async readWorktreeStatus(path) {
        if (readsHeld.hold && path === ACME_202) await new Promise<void>((resume) => waiting.push(resume));
        return level.now && path === ACME_202 ? LEVEL_READING : inner.readWorktreeStatus(path);
      },
    };
    return { git, finish: (result) => finish(result), pulled, readsHeld, level };
  }

  /** Opens the window with everything read, with the clock of the test. */
  async function opened(git: GitPort): Promise<void> {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
    start(host.createContext(), { disk: createExampleDisk('/workspace'), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await settle();
  }

  /** The click on the button Pull, which is not waited for: the click is over when the Pull is. */
  async function click(): Promise<{ done: Promise<void> }> {
    const row = await treeRow(VIEW, '202 shared-types');
    const done = Promise.resolve(vscode.commands.executeCommand<void>(PULL.command, row));
    await settle(0);
    // Boxed, because a promise returned from an async function would be waited for.
    return { done };
  }

  const fileItemText = async (): Promise<string | undefined> => {
    await settle(0);
    return host.statusBarItems.find((item) => item.visible && item.alignment === StatusBarAlignment.Left)?.text;
  };

  it('shows the icon loading~spin and the description pulling…, with no button, and goes back to the icon repo when the Pull ends', async () => {
    const pull = stalled();
    await opened(pull.git);
    expect(await snapshot('202 shared-types')).toMatchObject({ icon: 'repo', iconSpin: false, description: '⇣4 from remote' });

    const { done } = await click();
    expect(pull.pulled).toEqual([ACME_202]);
    expect(await snapshot('202 shared-types')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'pulling…', contextValue: 'subtask.running' });
    expect(await buttonsOf('202 shared-types')).toEqual([]);

    pull.finish();
    await done;
    expect(await snapshot('202 shared-types')).toMatchObject({ icon: 'repo', iconSpin: false, description: '', contextValue: 'subtask' });
  });

  it('keeps the label, the color of the label, the color of the icon and the tooltip of the reading on the row in pulling…', async () => {
    const pull = stalled();
    await opened(pull.git);
    const { label, labelColor, iconColor, tooltip, highlights } = await snapshot('202 shared-types');
    await click();
    expect(await snapshot('202 shared-types')).toMatchObject({ label, labelColor, iconColor, tooltip, highlights });
    expect(tooltip).toContain('4 commits behind its remote branch');
  });

  it('puts no button, neither Pull nor Sync this repo, on the row in pulling…, and leaves the other rows with theirs', async () => {
    const pull = stalled();
    await opened(pull.git);
    await click();
    expect(await buttonsOf('202 shared-types')).toEqual([]);
    expect(await buttonsOf('101 billing-api')).toEqual([
      [COMMIT.command, 'Commit', 'git-commit'],
      [COPY_COMMIT_COMMAND.command, 'Copy command', 'copy'],
      [SYNC_SUBTASK.command, 'Sync this repo', 'sync'],
    ]);
  });

  it('keeps the row in pulling… when a reading of the worktree arrives during the Pull, even one that says the row is level with its remote branch', async () => {
    const pull = stalled();
    await opened(pull.git);
    const { done } = await click();

    pull.level.now = true;
    host.fireWatchers('changed', `${ACME_202}/docs/filters.md`);
    await settle(1000);
    expect(await snapshot('202 shared-types')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'pulling…', contextValue: 'subtask.running' });

    pull.finish();
    await done;
    expect(await snapshot('202 shared-types')).toMatchObject({ icon: 'repo', description: '' });
  });

  it('runs at once when a Sync is stopped in the middle of the fetch of shared-types, and does not wait for the queue of the Sync', async () => {
    const pull = stalled();
    let fetching: () => void = () => undefined;
    const fetchStarted = new Promise<void>((resolve) => (fetching = resolve));
    const git: GitPort = { ...pull.git, fetch: () => (fetching(), new Promise(() => undefined)) };
    await opened(git);
    void vscode.commands.executeCommand(SYNC_SUBTASK.command, await treeRow(VIEW, '202 shared-types'));
    await fetchStarted;

    const { done } = await click();
    expect(pull.pulled).toEqual([ACME_202]);
    expect(await snapshot('202 shared-types')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'pulling…' });

    pull.finish();
    await done;
    expect(await snapshot('202 shared-types')).toMatchObject({ icon: 'repo', description: '' });
  });

  it('does not call the port again for a second request of the same Sub-task while the first runs, and takes a new one when it is over', async () => {
    const pull = stalled();
    await opened(pull.git);
    const row = await treeRow(VIEW, '202 shared-types');
    const first = Promise.resolve(vscode.commands.executeCommand<void>(PULL.command, row));
    await settle(0);
    await vscode.commands.executeCommand(PULL.command, row);
    expect(pull.pulled).toEqual([ACME_202]);

    pull.finish();
    await first;
    pull.level.now = false;
    const again = Promise.resolve(vscode.commands.executeCommand<void>(PULL.command, row));
    await settle(0);
    expect(pull.pulled).toEqual([ACME_202, ACME_202]);
    pull.finish();
    await again;
  });

  it('leaves pulling… only after the worktree is read again: no change of the tree shows the icon repo with the ⇣4 from remote of before', async () => {
    const pull = stalled();
    await opened(pull.git);
    const seen: Promise<RowSnapshot | undefined>[] = [];
    host.view(VIEW)?.provider.onDidChangeTreeData?.(() => seen.push(readView(VIEW, manifest).then(({ rows }) => findRow(rows, '202 shared-types'))));
    const { done } = await click();

    // The Pull is over for git, and the reading that follows it has not come.
    pull.readsHeld.hold = true;
    pull.finish();
    await settle(0);
    expect(await snapshot('202 shared-types')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'pulling…' });

    pull.readsHeld.release();
    await settle(0);
    pull.readsHeld.hold = false;
    await done;
    expect(await snapshot('202 shared-types')).toMatchObject({ icon: 'repo', description: '' });
    for (const row of await Promise.all(seen)) {
      expect(row !== undefined && row.icon === 'repo' && row.description.includes('⇣'), JSON.stringify(row)).toBe(false);
    }
  });

  it('goes back to the icon repo after a refusal, with the row as it was before, and shows the error notice', async () => {
    const pull = stalled();
    await opened(pull.git);
    const { done } = await click();
    expect(await snapshot('202 shared-types')).toMatchObject({ icon: 'loading', description: 'pulling…' });

    pull.finish({ kind: 'failed', output: 'fatal: Not possible to fast-forward, aborting.' });
    await done;
    expect(await snapshot('202 shared-types')).toMatchObject({ icon: 'repo', iconSpin: false, description: '⇣4 from remote', contextValue: 'subtask.behindRemote' });
    expect(await buttonsOf('202 shared-types')).toEqual([
      [PULL.command, 'Pull', 'repo-pull'],
      [SYNC_SUBTASK.command, 'Sync this repo', 'sync'],
    ]);
    expect(host.messages.map((message) => message.text)).toEqual(['Pull failed in shared-types (202). fatal: Not possible to fast-forward, aborting.']);
  });

  it('keeps the file item with ⇣4 from remote during the Pull, and without it after the Pull ends and the worktree is read again', async () => {
    const pull = stalled();
    host.openTab(new vscode.TabInputText(vscode.Uri.file(`${ACME_202}/src/types.ts`)));
    await opened(pull.git);
    expect(await fileItemText()).toBe('$(circle-filled) 202 · shared-types · ⇣4 from remote');

    const { done } = await click();
    expect(await fileItemText()).toBe('$(circle-filled) 202 · shared-types · ⇣4 from remote');

    pull.finish();
    await done;
    expect(await fileItemText()).toBe('$(circle-filled) 202 · shared-types');
  });

  it('keeps the file item as it was at the click, with no no access, when a fetch of shared-types fails during the Pull, and shows the reading and the no access of now after the Pull ends', async () => {
    const pull = stalled();
    const git: GitPort = { ...pull.git, fetch: () => Promise.resolve({ kind: 'failed', detail: 'fatal: nope', output: 'fatal: nope' }) };
    host.openTab(new vscode.TabInputText(vscode.Uri.file(`${ACME_202}/src/types.ts`)));
    await opened(git);
    expect(await fileItemText()).toBe('$(circle-filled) 202 · shared-types · ⇣4 from remote');
    const { done } = await click();

    pull.level.now = true;
    await vscode.commands.executeCommand(SYNC_SUBTASK.command, await treeRow(VIEW, '202 shared-types'));
    await settle(1000);
    expect(await snapshot('202 shared-types')).toMatchObject({ description: 'pulling…' });
    expect(await fileItemText()).toBe('$(circle-filled) 202 · shared-types · ⇣4 from remote');

    pull.finish();
    await done;
    expect(await fileItemText()).toBe('$(circle-filled) 202 · shared-types · no access');
  });

  it('keeps the file item with ⇣4 from remote when a reading of the worktree that says it is level arrives during the Pull, and changes it after the Pull ends', async () => {
    const pull = stalled();
    host.openTab(new vscode.TabInputText(vscode.Uri.file(`${ACME_202}/src/types.ts`)));
    await opened(pull.git);
    const { done } = await click();

    pull.level.now = true;
    host.fireWatchers('changed', `${ACME_202}/docs/filters.md`);
    await settle(1000);
    expect(await snapshot('202 shared-types')).toMatchObject({ description: 'pulling…' });
    expect(await fileItemText()).toBe('$(circle-filled) 202 · shared-types · ⇣4 from remote');

    // The Pull is over for git, and the reading that follows it has not come: the row and the item are both as they were.
    pull.readsHeld.hold = true;
    pull.finish();
    await settle(0);
    expect(await fileItemText()).toBe('$(circle-filled) 202 · shared-types · ⇣4 from remote');

    pull.readsHeld.release();
    await settle(0);
    pull.readsHeld.hold = false;
    await done;
    expect(await snapshot('202 shared-types')).toMatchObject({ icon: 'repo', description: '' });
    expect(await fileItemText()).toBe('$(circle-filled) 202 · shared-types');
  });
});

describe('the button Pull, on the rows of a Sub-task with an extra worktree', () => {
  const EXTRA = `/workspace/${EXTRA_WORKTREE_101.path}`;
  const BILLING = '/workspace/z-tickets/ACME-100/ACME-101/billing-api';

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** A git with the worktree of web-app in ACME-101, behind its remote branch by 2, whose Pull ends only when the test says so, with the result it says. */
  function stalled(): { git: GitPort; finish: (result?: PullResult) => void; pulled: string[] } {
    const extra = { ...EXTRA_WORKTREE_101, status: { ...EXTRA_WORKTREE_101.status, behindRemote: 2 } as WorktreeStatus };
    const inner = createExampleGit('/workspace', [...EXAMPLE_WORKTREES, extra]);
    const pulled: string[] = [];
    let finish: (result?: PullResult) => void = () => undefined;
    const git: GitPort = {
      ...inner,
      pull(folder) {
        pulled.push(folder);
        return new Promise((resolve) => (finish = (result) => resolve(result ?? inner.pull(folder))));
      },
    };
    return { git, finish: (result) => finish(result), pulled };
  }

  async function opened(git: GitPort): Promise<void> {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
    const disk = createExampleDisk('/workspace', { [`${EXTRA}/${EXTRA_WORKTREE_101.file}`]: '' });
    start(host.createContext(), { disk, git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await vi.advanceTimersByTimeAsync(10_000);
  }

  async function click(label: string): Promise<{ done: Promise<void> }> {
    const done = Promise.resolve(vscode.commands.executeCommand<void>(PULL.command, await treeRow(VIEW, label)));
    await vi.advanceTimersByTimeAsync(0);
    return { done };
  }

  it('puts the button Pull on the row 101 web-app, which is ⇣2 from remote, and not on 101 billing-api', async () => {
    await opened(stalled().git);
    expect(await snapshot('101 web-app')).toMatchObject({ contextValue: 'subtask.behindRemote', description: '⇣2 from remote' });
    expect((await buttonsOf('101 web-app')).map(([command]) => command)).toEqual([PULL.command, SYNC_SUBTASK.command]);
    expect((await buttonsOf('101 billing-api')).map(([command]) => command)).toEqual([COMMIT.command, COPY_COMMIT_COMMAND.command, SYNC_SUBTASK.command]);
  });

  it('pulls only the worktree of web-app, puts only the row 101 web-app in pulling…, and leaves 101 billing-api with its buttons and its indicators', async () => {
    const pull = stalled();
    await opened(pull.git);
    const primary = await snapshot('101 billing-api');
    const { done } = await click('101 web-app');
    expect(pull.pulled).toEqual([EXTRA]);
    expect(await snapshot('101 web-app')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'pulling…', contextValue: 'subtask.running' });
    expect(await buttonsOf('101 web-app')).toEqual([]);
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', iconSpin: false, description: primary.description, contextValue: primary.contextValue });
    expect(primary.description).toBe('↓3 ●2');
    expect(await buttonsOf('101 billing-api')).toEqual([
      [COMMIT.command, 'Commit', 'git-commit'],
      [COPY_COMMIT_COMMAND.command, 'Copy command', 'copy'],
      [SYNC_SUBTASK.command, 'Sync this repo', 'sync'],
    ]);

    pull.finish();
    await done;
    expect(await snapshot('101 web-app')).toMatchObject({ icon: 'repo', description: '', contextValue: 'subtask' });
    expect(pull.pulled).not.toContain(BILLING);
  });

  it('says the repo of the extra when git refuses: Pull failed in web-app (101), with the folder of its worktree in the output channel', async () => {
    const pull = stalled();
    await opened(pull.git);
    const { done } = await click('101 web-app');
    pull.finish({ kind: 'failed', output: 'fatal: Not possible to fast-forward, aborting.' });
    await done;
    expect(host.messages.map((message) => [message.severity, message.text, message.buttons])).toEqual([['error', 'Pull failed in web-app (101). fatal: Not possible to fast-forward, aborting.', ['Show output']]]);
    expect(host.outputLines('Ticketree')).toContain(`${EXTRA}: fatal: Not possible to fast-forward, aborting.`);
    expect(await snapshot('101 web-app')).toMatchObject({ icon: 'repo', description: '⇣2 from remote', contextValue: 'subtask.behindRemote' });
  });

  it('keeps the file item of a file of billing-api following its readings and its no access while 101 web-app is pulled', async () => {
    const pull = stalled();
    const git: GitPort = { ...pull.git, fetch: () => Promise.resolve({ kind: 'failed', detail: 'fatal: nope', output: 'fatal: nope' }) };
    host.openTab(new vscode.TabInputText(vscode.Uri.file(`${BILLING}/src/late-fee.ts`)));
    await opened(git);
    const item = (): string | undefined => host.statusBarItems.find((each) => each.visible && each.alignment === StatusBarAlignment.Left)?.text;
    expect(item()).toBe('$(circle-filled) 101 · billing-api · ↓3 ●2 · PR #220 open');
    const { done } = await click('101 web-app');
    await vscode.commands.executeCommand(SYNC_SUBTASK.command, await treeRow(VIEW, '101 billing-api'));
    await vi.advanceTimersByTimeAsync(1000);
    expect(await snapshot('101 web-app')).toMatchObject({ description: 'pulling…' });
    expect(item()).toBe('$(circle-filled) 101 · billing-api · ↓3 ●2 no access · PR #220 open');
    pull.finish();
    await done;
  });
});

describe('the button Pull while the Unshallow of a repo waits in the queue behind the fetch of a Sync', () => {
  const REFERENCE = 'ticketree.reference';

  /** Opens the window with a Sync stopped in the middle of the fetch of billing-api, with a git whose Reference of shared-types is read as a shallow clone, so that it has the button Unshallow. */
  async function openedWithSyncStopped(): Promise<{ spy: ReturnType<typeof spyOn> }> {
    let fetching: () => void = () => undefined;
    const fetchStarted = new Promise<void>((resolve) => (fetching = resolve));
    const inner = createExampleGit('/workspace');
    const spy = spyOn(inner, {
      fetch: () => (fetching(), new Promise(() => undefined)),
      async readReference(path) {
        const reading = await inner.readReference(path);
        return path === '/workspace/shared-types' && reading.kind === 'repo' ? { ...reading, shallow: true } : reading;
      },
    });
    await open(spy.git);
    void vscode.commands.executeCommand(SYNC_SUBTASK.command, await treeRow(VIEW, '101 billing-api'));
    await fetchStarted;
    return { spy };
  }

  /** Asks for the Unshallow of the repo by the button of its Reference, which waits in the queue, and waits for that row of the Reference to say unshallowing…; fails if it does not. */
  async function unshallowAndWaitForItsReference(repo: string): Promise<void> {
    const reference = async (): Promise<RowSnapshot | undefined> => findRow((await readView(REFERENCE, manifest)).rows, repo);
    void vscode.commands.executeCommand(UNSHALLOW.command, await treeRow(REFERENCE, repo));
    for (let tries = 0; tries < 200 && (await reference())?.description !== 'unshallowing…'; tries++) await new Promise((resolve) => setTimeout(resolve, 0));
    expect(await reference()).toMatchObject({ description: 'unshallowing…' });
  }

  it('does nothing for a click with the row of before the Unshallow of shared-types: no git, no notice, and the row stays in unshallowing…', async () => {
    const { spy } = await openedWithSyncStopped();
    const row = await treeRow(VIEW, '202 shared-types');
    await unshallowAndWaitForItsReference('shared-types');
    expect(await snapshot('202 shared-types')).toMatchObject({ description: 'unshallowing…' });
    spy.read.length = 0;
    await vscode.commands.executeCommand(PULL.command, row);
    expect(spy.pulled).toEqual([]);
    expect(spy.read).toEqual([]);
    expect(host.messages).toEqual([]);
    expect(await snapshot('202 shared-types')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'unshallowing…', contextValue: 'subtask.running' });
  });

  it('pulls as always while the Unshallow of another repo waits', async () => {
    const { spy } = await openedWithSyncStopped();
    const row = await treeRow(VIEW, '202 shared-types');
    await unshallowAndWaitForItsReference('docs-site');
    expect(await snapshot('202 shared-types')).toMatchObject({ description: '⇣4 from remote' });
    await vscode.commands.executeCommand(PULL.command, row);
    expect(spy.pulled).toEqual([ACME_202]);
    expect(await snapshot('202 shared-types')).toMatchObject({ icon: 'repo', description: '' });
  });
});
