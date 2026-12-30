import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import manifest from '../../package.json';
import { REFERENCE_REPOS } from '../../scripts/sandbox.ts';
import { paletteCommands } from '../../sim/host/manifest.ts';
import { findRow, readView, treeRow, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { EXAMPLE_WORKTREES, type ExampleWorktree } from '../../sim/ports/example-worktrees.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import type { MemoryGit } from '../../sim/ports/memory-git.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';
import { createMemoryInstall, type MemoryInstall } from '../../sim/ports/memory-install.ts';
import { host } from '../../sim/vscode/host.ts';
import { COMMIT, COPY_COMMIT_COMMAND } from '../core/commit.ts';
import type { GitPort, WorktreeStatus } from '../core/ports.ts';
import { SYNC_SUBTASK } from '../core/sync-repos.ts';
import { start } from './start.ts';

const VIEW = 'ticketree.stories';
const ACME_101 = '/workspace/z-tickets/ACME-100/ACME-101/billing-api';
const ACME_201 = '/workspace/z-tickets/ACME-200/ACME-201/web-app';

type Read = Extract<WorktreeStatus, { kind: 'read' }>;

/** The example worktrees, with the reading of the worktree whose path ends with `ending` changed. */
function changed(ending: string, changes: Partial<Read>): ExampleWorktree[] {
  return EXAMPLE_WORKTREES.map((worktree) => (worktree.path.endsWith(ending) && worktree.status.kind === 'read' ? { ...worktree, status: { ...worktree.status, ...changes } } : worktree));
}

/** The example data with the generated folder of the hooks taken out of the worktree of ACME-101: `↓3 ●2 hooks missing`. */
const HOOKS_MISSING = changed('ACME-101/billing-api', { huskyGenerated: false });

async function snapshot(label: string): Promise<RowSnapshot> {
  const row = findRow((await readView(VIEW, manifest)).rows, label);
  if (!row) throw new Error(`no row ${label}`);
  return row;
}

const buttonsOf = async (label: string): Promise<string[][]> => (await snapshot(label)).actions.map(({ command, title, icon }) => [command, title, icon]);

/** Lets the promises and the timers that are due run, as the window does between two things the user does. */
async function settled(): Promise<void> {
  for (let tries = 0; tries < 50; tries++) await new Promise((resolve) => setTimeout(resolve, 0));
}

beforeEach(() => {
  host.reset();
  host.loadConfigurationDefaults(manifest);
});

async function open(git: GitPort, install: MemoryInstall): Promise<void> {
  host.setWorkspaceFolders(['/workspace']);
  host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
  const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git, gh: createExampleGh(), install, claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  await api.statusesRead();
  await api.referencesWritten();
}

/** Opens the window with the example data whose worktrees are these, with an install in memory on its git, and gives both. */
async function openWith(worktrees: readonly ExampleWorktree[] = EXAMPLE_WORKTREES, wrap: (git: MemoryGit) => GitPort = (git) => git): Promise<{ git: MemoryGit; install: MemoryInstall }> {
  const git = createExampleGit('/workspace', worktrees);
  const install = createMemoryInstall(git);
  await open(wrap(git), install);
  return { git, install };
}

/** Acts as the user pressing the button Copy command of the row, and waits for the end of the click. */
async function pressCopyCommand(label: string): Promise<void> {
  await vscode.commands.executeCommand(COPY_COMMIT_COMMAND.command, await treeRow(VIEW, label));
}

const clipboard = (): Promise<string> => Promise.resolve(vscode.env.clipboard.readText());

describe('the button Copy command, with the example data', () => {
  it('gives the row of ACME-101, with 2 files staged, the button Copy command with the icon copy, before Sync this repo, and the kind subtask.commit', async () => {
    await openWith();
    expect(await snapshot('101 billing-api')).toMatchObject({ contextValue: 'subtask.commit', description: '↓3 ●2' });
    expect(await buttonsOf('101 billing-api')).toEqual([
      [COMMIT.command, 'Commit', 'git-commit'],
      [COPY_COMMIT_COMMAND.command, 'Copy command', 'copy'],
      [SYNC_SUBTASK.command, 'Sync this repo', 'sync'],
    ]);
  });

  it('gives the rows of ACME-201 and ACME-202, with nothing staged, no button Copy command', async () => {
    await openWith();
    for (const label of ['201 web-app', '202 shared-types']) {
      expect((await buttonsOf(label)).map(([command]) => command), label).not.toContain(COPY_COMMIT_COMMAND.command);
    }
  });

  it('puts the button Copy command on no other kind of row than the Sub-tasks with a file staged', async () => {
    await openWith();
    const walk = (list: RowSnapshot[]): RowSnapshot[] => list.flatMap((row) => [row, ...walk(row.children)]);
    const withButton = walk((await readView(VIEW, manifest)).rows).filter((row) => row.actions.some(({ command }) => command === COPY_COMMIT_COMMAND.command));
    expect(withButton.map((row) => [row.contextValue, row.label])).toEqual([['subtask.commit', '101 billing-api']]);
  });

  it('keeps the button on the row when the hooks are missing, with the marks .commit and .install together', async () => {
    await openWith(HOOKS_MISSING);
    expect(await snapshot('101 billing-api')).toMatchObject({ contextValue: 'subtask.commit.install', description: '↓3 ●2 hooks missing' });
    expect((await buttonsOf('101 billing-api')).map(([command]) => command)).toEqual(['ticketree.install', COMMIT.command, COPY_COMMIT_COMMAND.command, SYNC_SUBTASK.command]);
  });

  it('takes the button off the row of a detached HEAD with a file staged, and says why in its tooltip', async () => {
    await openWith(changed('ACME-101/billing-api', { branch: { kind: 'detachedHead' } }));
    expect((await buttonsOf('101 billing-api')).map(([command]) => command)).not.toContain(COPY_COMMIT_COMMAND.command);
    expect((await snapshot('101 billing-api')).tooltip.split('\n')).toContain('Commit unavailable: detached HEAD');
  });

  it('keeps the button of the row out of the command palette, because the command needs the row', async () => {
    await openWith();
    expect(paletteCommands(manifest, host.contextKeyValues()).map(({ command }) => command)).not.toContain(COPY_COMMIT_COMMAND.command);
  });
});

describe('a click on the button Copy command', () => {
  it('puts git -C with the folder of the worktree and the message of the key in the clipboard, and says Commit command copied. with no button', async () => {
    await openWith();
    await pressCopyCommand('101 billing-api');
    expect(await clipboard()).toBe(`git -C '${ACME_101}' commit -m 'ACME-101: '`);
    expect(host.messages.map((message) => [message.severity, message.text, message.buttons, message.modal])).toEqual([['info', 'Commit command copied.', [], false]]);
  });

  it('reads the worktree again, runs nothing else of git, and leaves the row as it was', async () => {
    const read: string[] = [];
    await openWith(EXAMPLE_WORKTREES, (git) => ({ ...git, readWorktreeStatus: (path) => (read.push(path), git.readWorktreeStatus(path)) }));
    const before = await snapshot('101 billing-api');
    read.length = 0;
    await pressCopyCommand('101 billing-api');
    expect(read).toEqual([ACME_101]);
    expect(await snapshot('101 billing-api')).toEqual(before);
  });

  it('copies the message of the done line of the plan, with no format over it', async () => {
    await openWith(changed('ACME-201/web-app', { localChanges: [{ path: 'src/invoices/filters.tsx', oldPath: undefined, code: 'M ' }] }));
    await pressCopyCommand('201 web-app');
    expect(await clipboard()).toBe(`git -C '${ACME_201}' commit -m 'ACME-201: add status filter to the invoice list'`);
  });

  it('copies the message in the format of ticketree.commitMessageTemplate when the plan has no done line', async () => {
    host.setConfiguration({ 'ticketree.commitMessageTemplate': '[{subtaskKey}] {message}' });
    await openWith();
    await pressCopyCommand('101 billing-api');
    expect(await clipboard()).toBe(`git -C '${ACME_101}' commit -m '[ACME-101] '`);
  });

  it('copies nothing and shows nothing when the reading of the click says nothing is staged any more', async () => {
    let staged = true;
    await openWith(EXAMPLE_WORKTREES, (git) => ({
      ...git,
      async readWorktreeStatus(path) {
        const status = await git.readWorktreeStatus(path);
        return !staged && path === ACME_101 && status.kind === 'read' ? { ...status, localChanges: [] } : status;
      },
    }));
    staged = false;
    await pressCopyCommand('101 billing-api');
    expect(await clipboard()).toBe('');
    expect(host.messages).toEqual([]);
    expect(await snapshot('101 billing-api')).toMatchObject({ contextValue: 'subtask.update', description: '↓3 · no conflicts' });
  });

  describe('the messages of the commits of the branch', () => {
    const STAGED_201 = changed('ACME-201/web-app', { localChanges: [{ path: 'src/invoices/filters.tsx', oldPath: undefined, code: 'M ' }] });
    const DONE_LINE_201 = 'ACME-201: add status filter to the invoice list';

    it('copies the command with only the key when a commit of the branch already has the message of the done line as its first line', async () => {
      await openWith(STAGED_201, (git) => ({ ...git, readBranchMessages: () => Promise.resolve({ kind: 'messages', messages: [`${DONE_LINE_201}\n`] }) }));
      await pressCopyCommand('201 web-app');
      expect(await clipboard()).toBe(`git -C '${ACME_201}' commit -m 'ACME-201: '`);
    });

    it('asks git for the messages of the worktree of the row, with the default branch of its reading', async () => {
      const asked: [string, string | undefined][] = [];
      await openWith(EXAMPLE_WORKTREES, (git) => ({ ...git, readBranchMessages: (folder, defaultBranch) => (asked.push([folder, defaultBranch]), git.readBranchMessages(folder, defaultBranch)) }));
      await pressCopyCommand('101 billing-api');
      expect(asked).toEqual([[ACME_101, 'main']]);
    });

    it('copies the message of the done line, with the first line of the error in the output channel and no notice of it, when the messages cannot be read', async () => {
      const failed = "fatal: ambiguous argument 'origin/main..HEAD': unknown revision or path not in the working tree.";
      await openWith(STAGED_201, (git) => ({ ...git, readBranchMessages: () => Promise.resolve({ kind: 'failed', detail: failed }) }));
      await pressCopyCommand('201 web-app');
      expect(await clipboard()).toBe(`git -C '${ACME_201}' commit -m '${DONE_LINE_201}'`);
      expect(host.outputLines('Ticketree')).toContain(`${ACME_201}: ${failed}`);
      expect(host.messages.map((message) => message.text)).toEqual(['Commit command copied.']);
    });

    it('reads no messages when the hooks are missing', async () => {
      const asked: string[] = [];
      await openWith(HOOKS_MISSING, (git) => ({ ...git, readBranchMessages: (folder, defaultBranch) => (asked.push(folder), git.readBranchMessages(folder, defaultBranch)) }));
      await pressCopyCommand('101 billing-api');
      expect(asked).toEqual([]);
    });
  });

  describe('with the hooks of the repo missing', () => {
    const NOTICE = 'Commit hooks are missing in billing-api (101). Install them first.';

    it('copies nothing and shows the error notice with the button Install', async () => {
      await openWith(HOOKS_MISSING);
      await pressCopyCommand('101 billing-api');
      expect(await clipboard()).toBe('');
      expect(host.messages.map((message) => [message.severity, message.text, message.buttons, message.modal])).toEqual([['error', NOTICE, ['Install'], false]]);
    });

    it('runs the install of the button of the row when Install is picked, and goes on with nothing', async () => {
      const { install } = await openWith(HOOKS_MISSING);
      await pressCopyCommand('101 billing-api');
      const [message] = host.messages;
      if (!message) throw new Error('no notice');
      host.answer(message, 'Install');
      await settled();
      expect(install.runs).toEqual([{ folder: ACME_101, command: 'yarn install --frozen-lockfile' }]);
      expect(await snapshot('101 billing-api')).toMatchObject({ description: '↓3 ●2', contextValue: 'subtask.commit' });
      expect(await clipboard()).toBe('');
      expect(host.messages.map((item) => item.text)).toEqual([NOTICE]);
    });

    it('shows the same text with no button when the repo has no install command', async () => {
      host.setConfiguration({ 'ticketree.installCommands': { 'billing-api': '' } });
      await openWith(HOOKS_MISSING);
      await pressCopyCommand('101 billing-api');
      expect(await clipboard()).toBe('');
      expect(host.messages.map((message) => [message.severity, message.text, message.buttons])).toEqual([['error', NOTICE, []]]);
    });
  });

  describe('when the clipboard fails', () => {
    it('shows the error Could not copy the commit command. with Show output, and the output channel gets the first line of the error, and not Commit command copied.', async () => {
      await openWith();
      host.failClipboard('The clipboard is locked.\nTry again.');
      await pressCopyCommand('101 billing-api');
      expect(host.messages.map((message) => [message.severity, message.text, message.buttons, message.modal])).toEqual([['error', 'Could not copy the commit command.', ['Show output'], false]]);
      expect(host.outputLines('Ticketree')).toContain('Could not copy the commit command: The clipboard is locked.');
      expect(await clipboard()).toBe('');
    });
  });

  it('does nothing for a row with no Commit, or no row', async () => {
    await openWith();
    await vscode.commands.executeCommand(COPY_COMMIT_COMMAND.command, await treeRow(VIEW, '202 shared-types'));
    await vscode.commands.executeCommand(COPY_COMMIT_COMMAND.command);
    expect(await clipboard()).toBe('');
    expect(host.messages).toEqual([]);
  });
});
