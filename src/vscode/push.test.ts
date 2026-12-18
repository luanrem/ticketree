import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import manifest from '../../package.json';
import { REFERENCE_REPOS } from '../../scripts/sandbox.ts';
import { paletteCommands } from '../../sim/host/manifest.ts';
import { findRow, readView, treeRow, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { EXAMPLE_WORKTREES, EXTRA_WORKTREE_101, type ExampleWorktree } from '../../sim/ports/example-worktrees.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { host } from '../../sim/vscode/host.ts';
import { StatusBarAlignment } from '../../sim/vscode/types.ts';
import { COMMIT, COPY_COMMIT_COMMAND } from '../core/commit.ts';
import type { GitPort, PushResult, WorktreeStatus } from '../core/ports.ts';
import { PULL } from '../core/pull.ts';
import { PUSH } from '../core/push.ts';
import { SYNC_SUBTASK } from '../core/sync-repos.ts';
import { UNSHALLOW } from '../core/unshallow.ts';
import { UPDATE } from '../core/update.ts';
import { start } from './start.ts';

const VIEW = 'ticketree.stories';
const ACME_201 = '/workspace/z-tickets/ACME-200/ACME-201/web-app';
const BRANCH = 'ACME-201-invoice-filters';
const EXTRA = `/workspace/${EXTRA_WORKTREE_101.path}`;
const TITLE = `Push ${BRANCH} to origin?`;

type Read = Extract<WorktreeStatus, { kind: 'read' }>;

/** The example worktrees, with the reading of the worktree whose path ends with `ending` changed. */
function changed(ending: string, changes: Partial<Read>, worktrees: readonly ExampleWorktree[] = EXAMPLE_WORKTREES): ExampleWorktree[] {
  return worktrees.map((worktree) => (worktree.path.endsWith(ending) && worktree.status.kind === 'read' ? { ...worktree, status: { ...worktree.status, ...changes } } : worktree));
}

async function snapshot(label: string): Promise<RowSnapshot> {
  const row = findRow((await readView(VIEW, manifest)).rows, label);
  if (!row) throw new Error(`no row ${label}`);
  return row;
}

const buttonsOf = async (label: string): Promise<string[][]> => (await snapshot(label)).actions.map(({ command, title, icon }) => [command, title, icon]);

/** The modal open on the screen, as the user sees it. */
const modals = (): [string, string, string | undefined, boolean, string[]][] => host.openMessages.map((message) => [message.severity, message.text, message.detail, message.modal, message.buttons]);

/** The notices that are not a modal, as the user sees them. */
const notices = (): [string, string, string[]][] => host.messages.filter((message) => !message.modal).map((message) => [message.severity, message.text, message.buttons]);

/** Answers the modal of the Push, with its button or with Cancel (undefined). */
function answerModal(choice: string | undefined): void {
  const modal = host.openMessages.find((message) => message.modal);
  if (!modal) throw new Error('no modal open');
  host.answer(modal, choice);
}

/** Lets the window do what waits on the promises and the timers, as it does between two things the user does. */
const settle = async (): Promise<void> => {
  for (let tries = 0; tries < 50; tries++) await new Promise((resolve) => setTimeout(resolve, 0));
};

/** A git that tells which pushes were asked, with every argument of each, and which worktrees were read; `push` replaces the push of `inner`. */
function spyOn(inner: GitPort, changes: Partial<GitPort> = {}): { git: GitPort; pushed: unknown[][]; read: string[] } {
  const pushed: unknown[][] = [];
  const read: string[] = [];
  const git: GitPort = {
    ...inner,
    push: (...args: [string, string]) => (pushed.push(args), inner.push(...args)),
    readWorktreeStatus: (path) => (read.push(path), inner.readWorktreeStatus(path)),
    ...changes,
  };
  return { git, pushed, read };
}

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

/** Presses the button Push of the row and leaves the click going: it waits for the modal, which the test answers. */
async function pressPush(label: string): Promise<{ done: Promise<void> }> {
  const done = Promise.resolve(vscode.commands.executeCommand<void>(PUSH.command, await treeRow(VIEW, label)));
  await settle();
  // Boxed, because a promise returned from an async function would be waited for.
  return { done };
}

describe('the button Push, with the example data', () => {
  it('gives ACME-201, with ↑2, the button Push with the icon repo-push, between Update and Sync this repo, and gives ACME-101, with nothing to send, none', async () => {
    await open(createExampleGit('/workspace'));
    expect(await snapshot('201 web-app')).toMatchObject({ contextValue: 'subtask.update.push' });
    expect(await buttonsOf('201 web-app')).toEqual([
      [UPDATE.command, 'Update', 'git-merge'],
      [PUSH.command, 'Push', 'repo-push'],
      [SYNC_SUBTASK.command, 'Sync this repo', 'sync'],
    ]);
    expect((await buttonsOf('101 billing-api')).map(([command]) => command)).not.toContain(PUSH.command);
    expect((await buttonsOf('202 shared-types')).map(([command]) => command)).not.toContain(PUSH.command);
  });

  it('puts the button Push after Commit and Copy command, and before Sync this repo, as the order of the buttons of DESIGN.md C4 says', async () => {
    await open(createExampleGit('/workspace', changed('ACME-201/web-app', { localChanges: [{ path: 'src/invoices/list.tsx', oldPath: undefined, code: 'M ' }] })));
    expect((await buttonsOf('201 web-app')).map(([command]) => command)).toEqual([COMMIT.command, COPY_COMMIT_COMMAND.command, PUSH.command, SYNC_SUBTASK.command]);
  });

  it('gives a branch that is not on the remote, with no commit of its own, the button Push', async () => {
    await open(createExampleGit('/workspace', changed('ACME-201/web-app', { unpushed: 0, localOnly: true })));
    expect(await snapshot('201 web-app')).toMatchObject({ description: expect.stringContaining('local only') as string });
    expect((await buttonsOf('201 web-app')).map(([command]) => command)).toContain(PUSH.command);
  });

  it('takes the button Push out during a merge, which keeps the ↑2', async () => {
    await open(createExampleGit('/workspace', changed('ACME-201/web-app', { merging: true })));
    expect(await snapshot('201 web-app')).toMatchObject({ description: expect.stringContaining('↑2') as string });
    expect((await buttonsOf('201 web-app')).map(([command]) => command)).not.toContain(PUSH.command);
  });

  it('keeps the Install on the row that has Push too: the mark .install.push', async () => {
    await open(createExampleGit('/workspace', changed('ACME-201/web-app', { huskyCommitted: true, huskyGenerated: false })));
    expect(await snapshot('201 web-app')).toMatchObject({ contextValue: 'subtask.update.install.push' });
    expect((await buttonsOf('201 web-app')).map(([command]) => command)).toEqual([expect.stringContaining('install'), UPDATE.command, PUSH.command, SYNC_SUBTASK.command]);
  });

  it('keeps the buttons of the Pull, the Update and Sync this repo on the row, as they were, with the mark .push after them', async () => {
    await open(createExampleGit('/workspace', changed('ACME-201/web-app', { behindRemote: 1 })));
    expect(await snapshot('201 web-app')).toMatchObject({ contextValue: 'subtask.behindRemote.update.push' });
    expect((await buttonsOf('201 web-app')).map(([command]) => command)).toEqual([PULL.command, UPDATE.command, PUSH.command, SYNC_SUBTASK.command]);
  });

  it('keeps the button of the row out of the command palette, because the command needs the row', async () => {
    await open(createExampleGit('/workspace'));
    expect(paletteCommands(manifest, host.contextKeyValues()).map(({ command }) => command)).not.toContain(PUSH.command);
  });

  it('asks with a modal: the title Push ACME-201-invoice-filters to origin?, the count of commits, and the button Push', async () => {
    await open(createExampleGit('/workspace'));
    await pressPush('201 web-app');
    expect(modals()).toEqual([['warning', TITLE, '2 commits not on the remote yet.', true, ['Push']]]);
  });

  it('says 1 commit, in the singular', async () => {
    await open(createExampleGit('/workspace', changed('ACME-201/web-app', { unpushed: 1 })));
    await pressPush('201 web-app');
    expect(modals()[0]?.[2]).toBe('1 commit not on the remote yet.');
  });

  it('says only that it creates the branch for a new branch with no commit, and the count and then the line of the branch for one with commits', async () => {
    await open(createExampleGit('/workspace', changed('ACME-201/web-app', { unpushed: 0, localOnly: true })));
    await pressPush('201 web-app');
    expect(modals()[0]?.[2]).toBe('Creates the branch on the remote.');
    answerModal(undefined);
    await settle();
    host.reset();
    host.loadConfigurationDefaults(manifest);
    await open(createExampleGit('/workspace', changed('ACME-201/web-app', { unpushed: 2, localOnly: true })));
    await pressPush('201 web-app');
    expect(modals()[0]?.[2]).toBe('2 commits not on the remote yet.\nCreates the branch on the remote.');
  });

  describe('the alpha line, from the package.json of the last commit', () => {
    const ALPHA_LINE = 'Version 1.4.0-alpha.2 contains "alpha": this push may publish a package.';

    /** The example worktrees, with this `package.json` in the last commit of the worktree of ACME-201. */
    const withManifest = (text: string): ExampleWorktree[] => EXAMPLE_WORKTREES.map((worktree) => (worktree.path.endsWith('ACME-201/web-app') ? { ...worktree, committed: { 'package.json': text } } : worktree));

    it('ends the detail with the line of the alpha version, as it is written, and nothing in the channel', async () => {
      await open(createExampleGit('/workspace', withManifest('{"name":"web-app","version":"1.4.0-alpha.2"}')));
      await pressPush('201 web-app');
      expect(modals()).toEqual([['warning', TITLE, `2 commits not on the remote yet.\n${ALPHA_LINE}`, true, ['Push']]]);
      expect(host.outputLines('Ticketree')).toEqual([]);
    });

    it('has the line for 1.4.0-ALPHA.2, with the version as it is written, and none for 1.4.0', async () => {
      await open(createExampleGit('/workspace', withManifest('{"version":"1.4.0-ALPHA.2"}')));
      await pressPush('201 web-app');
      expect(modals()[0]?.[2]).toBe('2 commits not on the remote yet.\nVersion 1.4.0-ALPHA.2 contains "alpha": this push may publish a package.');
      answerModal(undefined);
      await settle();
      host.reset();
      host.loadConfigurationDefaults(manifest);
      await open(createExampleGit('/workspace', withManifest('{"version":"1.4.0"}')));
      await pressPush('201 web-app');
      expect(modals()[0]?.[2]).toBe('2 commits not on the remote yet.');
    });

    it('asks the usual question, with no error and nothing in the channel, for a worktree with no package.json in the last commit', async () => {
      await open(createExampleGit('/workspace'));
      await pressPush('201 web-app');
      expect(modals()).toEqual([['warning', TITLE, '2 commits not on the remote yet.', true, ['Push']]]);
      expect(notices()).toEqual([]);
      expect(host.outputLines('Ticketree')).toEqual([]);
    });

    it.each([
      ['a package.json that is not JSON', '{"version": "1.4.0-alpha.2",}', /^\/workspace\/z-tickets\/ACME-200\/ACME-201\/web-app: package\.json: \S/],
      ['a version that is not text', '{"version": 14}', /^\/workspace\/z-tickets\/ACME-200\/ACME-201\/web-app: package\.json: version is not text$/],
      ['no version', '{"name":"web-app"}', /^\/workspace\/z-tickets\/ACME-200\/ACME-201\/web-app: package\.json: version is missing$/],
    ])('asks the usual question and writes {folder}: package.json: {error} in the channel for %s', async (_name, text, line) => {
      await open(createExampleGit('/workspace', withManifest(text)));
      await pressPush('201 web-app');
      expect(modals()).toEqual([['warning', TITLE, '2 commits not on the remote yet.', true, ['Push']]]);
      expect(notices()).toEqual([]);
      expect(host.outputLines('Ticketree')).toEqual([expect.stringMatching(line)]);
    });
  });

  it('changes nothing when the modal is cancelled: no push, no notice, and the row as it was, with its button', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    const { done } = await pressPush('201 web-app');
    answerModal(undefined);
    await done;
    expect(spy.pushed).toEqual([]);
    expect(notices()).toEqual([]);
    expect(await snapshot('201 web-app')).toMatchObject({ icon: 'repo', contextValue: 'subtask.update.push' });
  });

  it('pushes the worktree of the row, and only it, to the branch the modal showed, with nothing else in the call, once confirmed: the row loses ↑2, with no notice', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    expect(await snapshot('201 web-app')).toMatchObject({ description: '↓5 · conflict in 2 files ↑2' });
    const { done } = await pressPush('201 web-app');
    spy.read.length = 0;
    answerModal('Push');
    await done;
    expect(spy.pushed).toEqual([[ACME_201, BRANCH]]);
    expect(spy.read).toEqual([ACME_201]);
    const row = await snapshot('201 web-app');
    expect(row).toMatchObject({ icon: 'repo', contextValue: 'subtask.update', description: '↓5 · conflict in 2 files' });
    expect((await buttonsOf('201 web-app')).map(([command]) => command)).not.toContain(PUSH.command);
    expect(host.messages.filter((message) => !message.modal)).toEqual([]);
  });

  it('loses the local only of a new branch once pushed, with no notice', async () => {
    const spy = spyOn(createExampleGit('/workspace', changed('ACME-201/web-app', { unpushed: 0, localOnly: true })));
    await open(spy.git);
    const { done } = await pressPush('201 web-app');
    answerModal('Push');
    await done;
    expect((await snapshot('201 web-app')).description).not.toContain('local only');
    expect(notices()).toEqual([]);
  });

  it('reads the worktree again at the click, and opens no modal, pushes nothing and shows no notice when there was nothing to send by then; the row shows that reading', async () => {
    const sending = createExampleGit('/workspace');
    const sent = createExampleGit('/workspace', changed('ACME-201/web-app', { unpushed: 0 }));
    const now = { git: sending };
    const spy = spyOn(sending, { readWorktreeStatus: (path) => now.git.readWorktreeStatus(path) });
    await open(spy.git);
    expect((await buttonsOf('201 web-app')).map(([command]) => command)).toContain(PUSH.command);
    now.git = sent;
    const { done } = await pressPush('201 web-app');
    await done;
    expect(host.messages).toEqual([]);
    expect(spy.pushed).toEqual([]);
    expect((await snapshot('201 web-app')).description).toBe('↓5 · conflict in 2 files');
    expect((await buttonsOf('201 web-app')).map(([command]) => command)).not.toContain(PUSH.command);
  });

  it('does nothing for a button pressed with a row that has nothing to send, or with no row', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    spy.read.length = 0;
    await vscode.commands.executeCommand(PUSH.command);
    await vscode.commands.executeCommand(PUSH.command, await treeRow(VIEW, '101 billing-api'));
    expect(spy.pushed).toEqual([]);
    expect(spy.read).toEqual([]);
    expect(host.messages).toEqual([]);
  });

  describe('when git refuses', () => {
    const REJECTED = [
      `To /workspace/remotes/web-app.git`,
      ` ! [rejected]        ${BRANCH} -> ${BRANCH} (fetch first)`,
      "error: failed to push some refs to '/workspace/remotes/web-app.git'",
      'hint: Updates were rejected because the remote contains work that you do',
    ].join('\n');

    it('shows Push rejected: the remote has commits you do not have. with Show output when the remote is ahead, writes the folder, the line and the whole error to the channel, and the row is as it was', async () => {
      const spy = spyOn(createExampleGit('/workspace'), { push: () => Promise.resolve<PushResult>({ kind: 'failed', output: REJECTED }) });
      await open(spy.git);
      const { done } = await pressPush('201 web-app');
      spy.read.length = 0;
      answerModal('Push');
      await done;
      expect(spy.read).toEqual([ACME_201]);
      expect(notices()).toEqual([['error', 'Push rejected: the remote has commits you do not have.', ['Show output']]]);
      expect(host.outputLines('Ticketree').slice(-4)).toEqual([
        `${ACME_201}: To /workspace/remotes/web-app.git`,
        'To /workspace/remotes/web-app.git',
        ` ! [rejected]        ${BRANCH} -> ${BRANCH} (fetch first)`,
        "error: failed to push some refs to '/workspace/remotes/web-app.git'",
      ]);
      expect(await snapshot('201 web-app')).toMatchObject({ icon: 'repo', contextValue: 'subtask.update.push', description: '↓5 · conflict in 2 files ↑2' });
    });

    it('shows Push failed in web-app (201). with the first line of the error, and Show output, for any other failure, with no password in the notice or the channel', async () => {
      const output = "remote: Permission to acme/web-app.git denied.\nfatal: unable to access 'https://usuario:segredo@github.example/acme/web-app.git/': The requested URL returned error: 403";
      const spy = spyOn(createExampleGit('/workspace'), { push: () => Promise.resolve<PushResult>({ kind: 'failed', output }) });
      await open(spy.git);
      const { done } = await pressPush('201 web-app');
      answerModal('Push');
      await done;
      expect(notices()).toEqual([['error', 'Push failed in web-app (201). remote: Permission to acme/web-app.git denied.', ['Show output']]]);
      expect(host.outputLines('Ticketree').slice(-3)).toEqual([
        `${ACME_201}: remote: Permission to acme/web-app.git denied.`,
        'remote: Permission to acme/web-app.git denied.',
        "fatal: unable to access 'https://github.example/acme/web-app.git/': The requested URL returned error: 403",
      ]);
      expect(JSON.stringify([host.messages, host.outputLines('Ticketree')])).not.toMatch(/usuario|segredo/);
    });
  });

  it('writes the line of the notice to the output channel, and pushes nothing, when VS Code does not show the modal', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    host.failNotices('no window');
    const { done } = await pressPush('201 web-app');
    await done;
    expect(spy.pushed).toEqual([]);
    expect(host.outputLines('Ticketree')).toContain('Could not show a notice: no window');
  });
});

describe('the button Push, on the rows of a Sub-task with an extra worktree', () => {
  it('pushes only the worktree of the extra, with the branch of the extra in the title', async () => {
    const extra: ExampleWorktree = { ...EXTRA_WORKTREE_101, status: { ...(EXTRA_WORKTREE_101.status as Read), unpushed: 1 } };
    const extraBranch = (extra.status as Read).branch.kind === 'branch' ? ((extra.status as Read).branch as { name: string }).name : '';
    const spy = spyOn(createExampleGit('/workspace', [...EXAMPLE_WORKTREES, extra]));
    await open(spy.git, { [`${EXTRA}/${EXTRA_WORKTREE_101.file}`]: '' });
    expect((await buttonsOf('101 web-app')).map(([command]) => command)).toContain(PUSH.command);
    expect((await buttonsOf('101 billing-api')).map(([command]) => command)).not.toContain(PUSH.command);
    const { done } = await pressPush('101 web-app');
    expect(modals()[0]?.slice(0, 3)).toEqual(['warning', `Push ${extraBranch} to origin?`, '1 commit not on the remote yet.']);
    answerModal('Push');
    await done;
    expect(spy.pushed.map(([folder]) => folder)).toEqual([EXTRA]);
  });
});

describe('the row of the Sub-task while its Push runs', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** A git whose Push ends only when the test says so, with the result it says, and that tells which pushes were asked and which worktrees were read; a reading of the worktree held by the test waits until it lets go. */
  function stalled(): { git: GitPort; finish: (result?: PushResult) => void; pushed: string[]; read: string[]; readsHeld: { hold: boolean; release: () => void } } {
    const inner = createExampleGit('/workspace');
    const pushed: string[] = [];
    const read: string[] = [];
    let finish: (result?: PushResult) => void = () => undefined;
    const waiting: (() => void)[] = [];
    const readsHeld = { hold: false, release: () => void waiting.splice(0).forEach((resume) => resume()) };
    const git: GitPort = {
      ...inner,
      push(folder, branch) {
        pushed.push(folder);
        // A Push that works puts the commits on the remote in the imitation, as the git of the sandbox does; a refusal changes nothing.
        return new Promise((resolve) => (finish = (result) => resolve(result ?? inner.push(folder, branch))));
      },
      async readWorktreeStatus(path) {
        read.push(path);
        if (readsHeld.hold && path === ACME_201) await new Promise<void>((resume) => waiting.push(resume));
        return inner.readWorktreeStatus(path);
      },
    };
    return { git, finish: (result) => finish(result), pushed, read, readsHeld };
  }

  async function opened(git: GitPort): Promise<void> {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
    start(host.createContext(), { disk: createExampleDisk('/workspace'), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await vi.advanceTimersByTimeAsync(10_000);
  }

  /** Clicks Push on the row and confirms: the Push then runs until the test finishes it. */
  async function clickAndConfirm(label = '201 web-app'): Promise<{ done: Promise<void> }> {
    const done = Promise.resolve(vscode.commands.executeCommand<void>(PUSH.command, await treeRow(VIEW, label)));
    await vi.advanceTimersByTimeAsync(0);
    answerModal('Push');
    await vi.advanceTimersByTimeAsync(0);
    return { done };
  }

  const fileItemText = async (): Promise<string | undefined> => {
    await vi.advanceTimersByTimeAsync(0);
    return host.statusBarItems.find((item) => item.visible && item.alignment === StatusBarAlignment.Left)?.text;
  };

  it('shows the icon loading~spin and the description pushing…, with no button, from the confirmed modal until the reading of the end, and then the row with no ↑2', async () => {
    const push = stalled();
    await opened(push.git);
    const { done } = await clickAndConfirm();
    expect(push.pushed).toEqual([ACME_201]);
    expect(await snapshot('201 web-app')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'pushing…', contextValue: 'subtask.running' });
    expect(await buttonsOf('201 web-app')).toEqual([]);

    // The Push is over for git, and the reading that follows it has not come.
    push.readsHeld.hold = true;
    push.finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(await snapshot('201 web-app')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'pushing…' });

    push.readsHeld.release();
    push.readsHeld.hold = false;
    await done;
    expect(await snapshot('201 web-app')).toMatchObject({ icon: 'repo', iconSpin: false, contextValue: 'subtask.update', description: '↓5 · conflict in 2 files' });
  });

  it('keeps the label, the color of the label and the tooltip of the reading on the row in pushing…', async () => {
    const push = stalled();
    await opened(push.git);
    const { label, labelColor, tooltip } = await snapshot('201 web-app');
    await clickAndConfirm();
    expect(await snapshot('201 web-app')).toMatchObject({ label, labelColor, tooltip });
  });

  it('does nothing for a second click with the row of before while the Push runs: no modal, no push, no reading', async () => {
    const push = stalled();
    await opened(push.git);
    const row = await treeRow(VIEW, '201 web-app');
    const { done } = await clickAndConfirm();
    const before = host.messages.length;
    const reads = push.read.length;
    await vscode.commands.executeCommand(PUSH.command, row);
    expect(host.messages).toHaveLength(before);
    expect(push.pushed).toEqual([ACME_201]);
    expect(push.read).toHaveLength(reads);
    push.finish();
    await done;
  });

  it('does nothing for a second click with the row of before while the modal of the first is open: no second modal', async () => {
    const push = stalled();
    await opened(push.git);
    const row = await treeRow(VIEW, '201 web-app');
    const first = Promise.resolve(vscode.commands.executeCommand<void>(PUSH.command, row));
    await vi.advanceTimersByTimeAsync(0);
    const reads = push.read.length;
    await vscode.commands.executeCommand(PUSH.command, row);
    expect(host.openMessages.filter((message) => message.modal)).toHaveLength(1);
    expect(push.read).toHaveLength(reads);
    answerModal(undefined);
    await first;
    expect(push.pushed).toEqual([]);
  });

  it('goes back to the icon repo after a refusal, with ↑2 and the button as they were, and shows the error notice', async () => {
    const push = stalled();
    await opened(push.git);
    const { done } = await clickAndConfirm();
    push.finish({ kind: 'failed', output: 'fatal: nope' });
    await done;
    expect(await snapshot('201 web-app')).toMatchObject({ icon: 'repo', contextValue: 'subtask.update.push', description: '↓5 · conflict in 2 files ↑2' });
    expect(host.messages.filter((message) => !message.modal).map((message) => message.text)).toEqual(['Push failed in web-app (201). fatal: nope']);
  });

  it('keeps the file item as it was at the click during the Push, and changes it with the row at the end', async () => {
    const push = stalled();
    host.openTab(new vscode.TabInputText(vscode.Uri.file(`${ACME_201}/src/invoices/list.tsx`)));
    await opened(push.git);
    const atClick = await fileItemText();
    expect(atClick).toContain('201 · web-app · ↓5 · conflict in 2 files ↑2');

    const { done } = await clickAndConfirm();
    expect(await fileItemText()).toBe(atClick);

    push.finish();
    await done;
    const after = await fileItemText();
    expect(after).not.toContain('↑2');
    expect(after).toContain(`201 · web-app · ${(await snapshot('201 web-app')).description}`);
  });
});

describe('the button Push while the Unshallow of web-app waits in the queue behind the fetch of a Sync', () => {
  const REFERENCE = 'ticketree.reference';

  it('does nothing for a click with the row of before the Unshallow: no modal, no push, no reading, and the row stays in unshallowing…', async () => {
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
    await vscode.commands.executeCommand(PUSH.command, row);
    expect(spy.pushed).toEqual([]);
    expect(spy.read).toEqual([]);
    expect(host.messages).toEqual([]);
  });
});
