import { beforeEach, describe, expect, it } from 'vitest';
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
import { createMemoryInstall, type MemoryInstall } from '../../sim/ports/memory-install.ts';
import { host } from '../../sim/vscode/host.ts';
import { StatusBarAlignment } from '../../sim/vscode/types.ts';
import { COMMIT, COPY_COMMIT_COMMAND } from '../core/commit.ts';
import type { CommitResult, GitPort, WorktreeStatus } from '../core/ports.ts';
import { SYNC_SUBTASK } from '../core/sync-repos.ts';
import { UNSHALLOW } from '../core/unshallow.ts';
import { start } from './start.ts';

const VIEW = 'ticketree.stories';
const ACME_101 = '/workspace/z-tickets/ACME-100/ACME-101/billing-api';
const EXTRA = `/workspace/${EXTRA_WORKTREE_101.path}`;
const MESSAGE = 'ACME-101: calculate the late fee';

type Read = Extract<WorktreeStatus, { kind: 'read' }>;

/** The example worktrees, with the reading of the worktree whose path ends with `ending` changed. */
function changed(ending: string, changes: Partial<Read>, worktrees: readonly ExampleWorktree[] = EXAMPLE_WORKTREES): ExampleWorktree[] {
  return worktrees.map((worktree) => (worktree.path.endsWith(ending) && worktree.status.kind === 'read' ? { ...worktree, status: { ...worktree.status, ...changes } } : worktree));
}

/** The example data with the generated folder of the hooks taken out of the worktree of ACME-101: `↓3 ●2 hooks missing`. */
const HOOKS_MISSING = changed('ACME-101/billing-api', { huskyGenerated: false });

/** The worktree of web-app in ACME-101, with one file staged. */
const EXTRA_STAGED: ExampleWorktree = { ...EXTRA_WORKTREE_101, status: { ...(EXTRA_WORKTREE_101.status as Read), localChanges: [{ path: 'src/invoice.tsx', oldPath: undefined, code: 'M ' }] } };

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

/** Answers the modal of the Commit, with its button or with Cancel (undefined). */
function answerModal(choice: string | undefined): void {
  const modal = host.openMessages.find((message) => message.modal);
  if (!modal) throw new Error('no modal open');
  host.answer(modal, choice);
}

/** Lets the window do what waits on the promises and the timers, as it does between two things the user does. */
const settle = async (): Promise<void> => {
  for (let tries = 0; tries < 50; tries++) await new Promise((resolve) => setTimeout(resolve, 0));
};

/**
 * A git that tells which worktrees were committed, with which message, and which were read; a commit that works takes what is staged out of the reading and adds one commit not pushed, as the
 * git of the sandbox does. `commit` replaces it.
 */
function spyOn(inner: GitPort, changes: Partial<GitPort> = {}): { git: GitPort; committed: [string, string][]; read: string[]; committedWorktrees: Set<string> } {
  const committed: [string, string][] = [];
  const committedWorktrees = new Set<string>();
  const read: string[] = [];
  const git: GitPort = {
    ...inner,
    commit: (folder, message) => (committed.push([folder, message]), committedWorktrees.add(folder), Promise.resolve<CommitResult>({ kind: 'committed' })),
    async readWorktreeStatus(path) {
      read.push(path);
      const status = await inner.readWorktreeStatus(path);
      if (!committedWorktrees.has(path) || status.kind !== 'read') return status;
      return { ...status, localChanges: status.localChanges.filter(({ code }) => code.charAt(1) !== ' ' && code.charAt(0) === ' '), unpushed: status.unpushed + 1 };
    },
    ...changes,
  };
  return { git, committed, read, committedWorktrees };
}

beforeEach(() => {
  host.reset();
  host.loadConfigurationDefaults(manifest);
});

async function open(git: GitPort, install: MemoryInstall = createMemoryInstall(), files: Record<string, string> = {}): Promise<void> {
  host.setWorkspaceFolders(['/workspace']);
  host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
  const api = start(host.createContext(), { disk: createExampleDisk('/workspace', files), git, gh: createExampleGh(), install, claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  await api.statusesRead();
  await api.referencesWritten();
}

/** Presses the button Commit of the row and leaves the click going: it waits for the box and the modal, which the test answers. */
async function pressCommit(label: string): Promise<{ done: Promise<void> }> {
  const done = Promise.resolve(vscode.commands.executeCommand<void>(COMMIT.command, await treeRow(VIEW, label)));
  await settle();
  // Boxed, because a promise returned from an async function would be waited for.
  return { done };
}

/** A click with the message typed and the confirmation picked, which is over when the Commit is. */
async function commitIt(label = '101 billing-api', message = MESSAGE): Promise<void> {
  host.answerInputBoxes(message);
  const { done } = await pressCommit(label);
  answerModal('Commit');
  await done;
}

describe('the button Commit, with the example data', () => {
  it('gives the row of ACME-101, with 2 files staged, the buttons Commit with the icon git-commit and Copy command with copy, in this order, before Sync this repo', async () => {
    await open(createExampleGit('/workspace'));
    expect(await snapshot('101 billing-api')).toMatchObject({ contextValue: 'subtask.commit', description: '↓3 ●2' });
    expect(await buttonsOf('101 billing-api')).toEqual([
      [COMMIT.command, 'Commit', 'git-commit'],
      [COPY_COMMIT_COMMAND.command, 'Copy command', 'copy'],
      [SYNC_SUBTASK.command, 'Sync this repo', 'sync'],
    ]);
  });

  it('gives the rows of ACME-201 and ACME-202, with nothing staged, neither the button Commit nor Copy command', async () => {
    await open(createExampleGit('/workspace'));
    for (const label of ['201 web-app', '202 shared-types']) {
      const commands = (await buttonsOf(label)).map(([command]) => command);
      expect(commands, label).not.toContain(COMMIT.command);
      expect(commands, label).not.toContain(COPY_COMMIT_COMMAND.command);
    }
  });

  it('keeps the button of the row out of the command palette, because the command needs the row', async () => {
    await open(createExampleGit('/workspace'));
    expect(paletteCommands(manifest, host.contextKeyValues()).map(({ command }) => command)).not.toContain(COMMIT.command);
  });

  it('keeps the button on the row when the hooks are missing, before Copy command, and takes it off a detached HEAD', async () => {
    await open(createExampleGit('/workspace', HOOKS_MISSING));
    expect((await buttonsOf('101 billing-api')).map(([command]) => command)).toEqual(['ticketree.install', COMMIT.command, COPY_COMMIT_COMMAND.command, SYNC_SUBTASK.command]);
    host.reset();
    host.loadConfigurationDefaults(manifest);
    await open(createExampleGit('/workspace', changed('ACME-101/billing-api', { branch: { kind: 'detachedHead' } })));
    expect((await buttonsOf('101 billing-api')).map(([command]) => command)).not.toContain(COMMIT.command);
  });
});

describe('the box of the message of the Commit', () => {
  it('opens with the title Commit 101 in billing-api, the help text Commit message and the suggestion as the value, with the cursor at its end and nothing selected', async () => {
    await open(spyOn(createExampleGit('/workspace')).git);
    host.answerInputBoxes(undefined);
    await pressCommit('101 billing-api');
    expect(host.inputBoxes).toHaveLength(1);
    expect(host.inputBoxes[0]).toMatchObject({ title: 'Commit 101 in billing-api', prompt: 'Commit message', value: 'ACME-101: ', valueSelection: [10, 10], placeHolder: undefined });
  });

  it('opens with the message of the done line of the plan, with the cursor at its end', async () => {
    await open(spyOn(createExampleGit('/workspace', changed('ACME-201/web-app', { localChanges: [{ path: 'src/invoices/filters.tsx', oldPath: undefined, code: 'M ' }] }))).git);
    host.answerInputBoxes(undefined);
    await pressCommit('201 web-app');
    expect(host.inputBoxes[0]).toMatchObject({ title: 'Commit 201 in web-app', value: 'ACME-201: add status filter to the invoice list', valueSelection: [47, 47] });
  });

  it('opens with the format of ticketree.commitMessageTemplate when the plan has no done line', async () => {
    host.setConfiguration({ 'ticketree.commitMessageTemplate': '[{subtaskKey}] {message}' });
    await open(spyOn(createExampleGit('/workspace')).git);
    host.answerInputBoxes(undefined);
    await pressCommit('101 billing-api');
    expect(host.inputBoxes[0]).toMatchObject({ value: '[ACME-101] ', valueSelection: [11, 11] });
  });

  it('names the repo of an extra worktree: Commit 101 in web-app', async () => {
    await open(spyOn(createExampleGit('/workspace', [...EXAMPLE_WORKTREES, EXTRA_STAGED])).git, createMemoryInstall(), { [`${EXTRA}/${EXTRA_WORKTREE_101.file}`]: '' });
    host.answerInputBoxes(undefined);
    await pressCommit('101 web-app');
    expect(host.inputBoxes[0]).toMatchObject({ title: 'Commit 101 in web-app', value: 'ACME-101: ' });
  });

  it('refuses a message that is empty or only spaces with Type a commit message. and does not close, and takes ACME-101: alone', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    host.answerInputBoxes('', '   ', 'ACME-101:');
    const { done } = await pressCommit('101 billing-api');
    expect(host.inputBoxes[0]?.rejected).toEqual([
      { value: '', message: 'Type a commit message.' },
      { value: '   ', message: 'Type a commit message.' },
    ]);
    expect(host.inputBoxes[0]).toMatchObject({ answer: 'ACME-101:', open: false });
    expect(modals().map(([, , detail]) => detail?.split('\n')[0])).toEqual(['ACME-101:']);
    answerModal(undefined);
    await done;
    expect(spy.committed).toEqual([]);
  });

  it('commits nothing, opens no modal and shows no notice for Esc, and leaves the row as it was', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    const before = await snapshot('101 billing-api');
    host.answerInputBoxes(undefined);
    const { done } = await pressCommit('101 billing-api');
    await done;
    expect(modals()).toEqual([]);
    expect(host.messages).toEqual([]);
    expect(spy.committed).toEqual([]);
    expect(await snapshot('101 billing-api')).toEqual(before);
  });
});

describe('the confirmation of the Commit', () => {
  it('asks a modal Commit 2 files in billing-api?, with the message and then the two staged files, and the button Commit', async () => {
    await open(spyOn(createExampleGit('/workspace')).git);
    host.answerInputBoxes(MESSAGE);
    await pressCommit('101 billing-api');
    expect(modals()).toEqual([['warning', 'Commit 2 files in billing-api?', `${MESSAGE}\nsrc/late-fee.test.ts\nsrc/late-fee.ts`, true, ['Commit']]]);
  });

  it('says Commit 1 file with one file staged, and counts the files out of the stage as left out', async () => {
    const localChanges = [
      { path: 'src/late-fee.ts', oldPath: undefined, code: 'M ' },
      { path: 'src/invoice.ts', oldPath: undefined, code: ' M' },
      { path: 'notes.txt', oldPath: undefined, code: '??' },
    ];
    await open(spyOn(createExampleGit('/workspace', changed('ACME-101/billing-api', { localChanges }))).git);
    host.answerInputBoxes(MESSAGE);
    await pressCommit('101 billing-api');
    expect(modals()).toEqual([['warning', 'Commit 1 file in billing-api?', `${MESSAGE}\nsrc/late-fee.ts\n2 files with unstaged changes are not included.`, true, ['Commit']]]);
  });

  it('commits nothing and leaves the stage and the row as they were when it is cancelled', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    const before = await snapshot('101 billing-api');
    host.answerInputBoxes(MESSAGE);
    const { done } = await pressCommit('101 billing-api');
    answerModal(undefined);
    await done;
    expect(spy.committed).toEqual([]);
    expect(notices()).toEqual([]);
    expect(await snapshot('101 billing-api')).toEqual(before);
  });
});

describe('a click on the button Commit that goes on to the end', () => {
  it('commits the worktree of the row, and only it, with the message as typed, and reads it again', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    spy.read.length = 0;
    await commitIt('101 billing-api', '  ACME-101: fix  it  ');
    expect(spy.committed).toEqual([[ACME_101, '  ACME-101: fix  it  ']]);
    expect(spy.read).toEqual([ACME_101, ACME_101]);
  });

  it('shows no notice at all when it works, and the row shows the reading: no ●, and one more commit not pushed', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    expect(await snapshot('101 billing-api')).toMatchObject({ description: '↓3 ●2' });
    await commitIt();
    expect(host.messages.filter((message) => !message.modal)).toEqual([]);
    expect(host.openMessages).toEqual([]);
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', iconSpin: false, contextValue: 'subtask.update', description: '↓3 · no conflicts ↑1' });
    expect((await buttonsOf('101 billing-api')).map(([command]) => command)).not.toContain(COMMIT.command);
  });

  it('reads the worktree again at the click, and opens nothing and shows no notice when nothing is staged by then; the row shows that reading', async () => {
    const then = { staged: true };
    const spy = spyOn(createExampleGit('/workspace'), {});
    const git: GitPort = {
      ...spy.git,
      async readWorktreeStatus(path) {
        const status = await spy.git.readWorktreeStatus(path);
        return !then.staged && path === ACME_101 && status.kind === 'read' ? { ...status, localChanges: [] } : status;
      },
    };
    await open(git);
    expect((await buttonsOf('101 billing-api')).map(([command]) => command)).toContain(COMMIT.command);
    then.staged = false;
    await pressCommit('101 billing-api');
    expect(host.inputBoxes).toEqual([]);
    expect(host.messages).toEqual([]);
    expect(spy.committed).toEqual([]);
    expect(await snapshot('101 billing-api')).toMatchObject({ contextValue: 'subtask.update', description: '↓3 · no conflicts' });
  });

  it.each([
    ['a merge in progress', { merging: true }],
    ['a detached HEAD', { branch: { kind: 'detachedHead' as const } }],
  ])('opens nothing and shows no notice when the reading of the click says %s', async (_name, change) => {
    const then = { now: false };
    const spy = spyOn(createExampleGit('/workspace'));
    const git: GitPort = {
      ...spy.git,
      async readWorktreeStatus(path) {
        const status = await spy.git.readWorktreeStatus(path);
        return then.now && path === ACME_101 && status.kind === 'read' ? { ...status, ...change } : status;
      },
    };
    await open(git);
    then.now = true;
    await pressCommit('101 billing-api');
    expect(host.inputBoxes).toEqual([]);
    expect(host.messages).toEqual([]);
    expect(spy.committed).toEqual([]);
  });

  it('does nothing for a button pressed with a row that has no Commit, or with no row', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    await vscode.commands.executeCommand(COMMIT.command, await treeRow(VIEW, '202 shared-types'));
    await vscode.commands.executeCommand(COMMIT.command);
    expect(host.inputBoxes).toEqual([]);
    expect(host.messages).toEqual([]);
    expect(spy.committed).toEqual([]);
  });
});

describe('a Commit that git refuses', () => {
  const HOOK = 'husky - pre-commit script failed (code 1)\nlint found 2 errors in src/late-fee.ts';

  it('shows the error notice Commit failed in billing-api (101). with the first line and the button Show output, reads the worktree again, and the row is as it was', async () => {
    const spy = spyOn(createExampleGit('/workspace'), { commit: () => Promise.resolve({ kind: 'failed', output: `hint: advice\n${HOOK}` }) });
    await open(spy.git);
    const before = await snapshot('101 billing-api');
    spy.read.length = 0;
    await commitIt();
    expect(spy.read).toEqual([ACME_101, ACME_101]);
    expect(notices()).toEqual([['error', 'Commit failed in billing-api (101). husky - pre-commit script failed (code 1)', ['Show output']]]);
    expect(await snapshot('101 billing-api')).toEqual(before);
  });

  it('writes the folder and the first line to the output channel, and then the whole error with no hint', async () => {
    await open(spyOn(createExampleGit('/workspace'), { commit: () => Promise.resolve({ kind: 'failed', output: `hint: advice\n${HOOK}` }) }).git);
    await commitIt();
    const lines = host.outputLines('Ticketree');
    const at = lines.indexOf(`${ACME_101}: husky - pre-commit script failed (code 1)`);
    expect(at).toBeGreaterThanOrEqual(0);
    expect(lines.slice(at)).toEqual([`${ACME_101}: husky - pre-commit script failed (code 1)`, 'husky - pre-commit script failed (code 1)', 'lint found 2 errors in src/late-fee.ts']);
  });

  it('opens the output channel when the user picks Show output', async () => {
    await open(spyOn(createExampleGit('/workspace'), { commit: () => Promise.resolve({ kind: 'failed', output: HOOK }) }).git);
    await commitIt();
    const message = host.openMessages.find((item) => !item.modal);
    if (!message) throw new Error('no notice');
    expect(host.outputShown('Ticketree')).toBe(false);
    host.answer(message, 'Show output');
    await Promise.resolve();
    expect(host.outputShown('Ticketree')).toBe(true);
  });
});

describe('the hooks missing at the click on the button Commit', () => {
  const NOTICE = 'Commit hooks are missing in billing-api (101). Install them first.';

  it('opens no box, commits nothing, and shows the error notice with the button Install', async () => {
    const spy = spyOn(createExampleGit('/workspace', HOOKS_MISSING));
    await open(spy.git);
    await pressCommit('101 billing-api');
    expect(host.inputBoxes).toEqual([]);
    expect(modals()).toEqual([['error', NOTICE, undefined, false, ['Install']]]);
    expect(spy.committed).toEqual([]);
  });

  it('runs the install of the button of the row when Install is picked, and goes on with nothing: no box, no commit', async () => {
    const git = createExampleGit('/workspace', HOOKS_MISSING);
    const install = createMemoryInstall(git);
    const spy = spyOn(git);
    await open(spy.git, install);
    await pressCommit('101 billing-api');
    const [message] = host.openMessages;
    if (!message) throw new Error('no notice');
    host.answer(message, 'Install');
    await settle();
    expect(install.runs).toEqual([{ folder: ACME_101, command: 'yarn install --frozen-lockfile' }]);
    expect(await snapshot('101 billing-api')).toMatchObject({ description: '↓3 ●2', contextValue: 'subtask.commit' });
    expect(host.inputBoxes).toEqual([]);
    expect(spy.committed).toEqual([]);
    expect(host.messages.map((item) => item.text)).toEqual([NOTICE]);
  });

  it('shows the same text with no button when the repo has no install command', async () => {
    host.setConfiguration({ 'ticketree.installCommands': { 'billing-api': '' } });
    await open(spyOn(createExampleGit('/workspace', HOOKS_MISSING)).git);
    await pressCommit('101 billing-api');
    expect(host.inputBoxes).toEqual([]);
    expect(modals()).toEqual([['error', NOTICE, undefined, false, []]]);
  });
});

describe('the row of the Sub-task while its Commit runs', () => {
  /** A git whose commit ends only when the test says so, with the result it says. */
  function stalled(worktrees: readonly ExampleWorktree[] = EXAMPLE_WORKTREES): { git: GitPort; finish: (result?: CommitResult) => void; committed: [string, string][]; spy: ReturnType<typeof spyOn> } {
    const spy = spyOn(createExampleGit('/workspace', worktrees));
    let finish: (result?: CommitResult) => void = () => undefined;
    const git: GitPort = {
      ...spy.git,
      commit(folder, message) {
        spy.committed.push([folder, message]);
        return new Promise((resolve) => {
          finish = (result) => {
            if ((result ?? { kind: 'committed' }).kind === 'committed') spy.committedWorktrees.add(folder);
            resolve(result ?? { kind: 'committed' });
          };
        });
      },
    };
    return { git, finish: (result) => finish(result), committed: spy.committed, spy };
  }

  /** Types the message and picks the button of the confirmation, and leaves the click going: the commit does not end until the test says so. */
  async function confirmed(label = '101 billing-api'): Promise<{ done: Promise<void> }> {
    host.answerInputBoxes(MESSAGE);
    const { done } = await pressCommit(label);
    answerModal('Commit');
    await settle();
    return { done };
  }

  it('shows the icon loading~spin and the description committing…, with no button, from the confirmation until the reading of the end, and then the row with no ●, with no notice', async () => {
    const commit = stalled();
    await open(commit.git);
    const { done } = await confirmed();
    expect(commit.committed).toEqual([[ACME_101, MESSAGE]]);
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'committing…', contextValue: 'subtask.running' });
    expect(await buttonsOf('101 billing-api')).toEqual([]);

    commit.finish();
    await done;
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', iconSpin: false, description: '↓3 · no conflicts ↑1' });
    expect(notices()).toEqual([]);
  });

  it('keeps the label, the color of the label and the tooltip of the reading on the row in committing…', async () => {
    const commit = stalled();
    await open(commit.git);
    const { label, labelColor, tooltip } = await snapshot('101 billing-api');
    await confirmed();
    expect(await snapshot('101 billing-api')).toMatchObject({ label, labelColor, tooltip });
  });

  it('does nothing for a second click with the row of before while the box is open: no second box, no reading', async () => {
    const commit = stalled();
    await open(commit.git);
    const row = await treeRow(VIEW, '101 billing-api');
    // The box stays open: the test gave it no answer.
    const first = Promise.resolve(vscode.commands.executeCommand<void>(COMMIT.command, row));
    await settle();
    expect(host.inputBoxes).toHaveLength(1);
    const reads = commit.spy.read.length;
    await vscode.commands.executeCommand(COMMIT.command, row);
    expect(host.inputBoxes).toHaveLength(1);
    expect(commit.spy.read).toHaveLength(reads);
    expect(commit.committed).toEqual([]);
    void first;
  });

  it('does nothing for a second click with the row of before while the modal is open, and while the commit runs: no second box, no second modal, no second commit', async () => {
    const commit = stalled();
    await open(commit.git);
    const row = await treeRow(VIEW, '101 billing-api');
    host.answerInputBoxes(MESSAGE);
    const first = Promise.resolve(vscode.commands.executeCommand<void>(COMMIT.command, row));
    await settle();
    expect(host.openMessages.filter((message) => message.modal)).toHaveLength(1);
    await vscode.commands.executeCommand(COMMIT.command, row);
    expect(host.inputBoxes).toHaveLength(1);
    expect(host.openMessages.filter((message) => message.modal)).toHaveLength(1);

    answerModal('Commit');
    await settle();
    expect(commit.committed).toHaveLength(1);
    const reads = commit.spy.read.length;
    await vscode.commands.executeCommand(COMMIT.command, row);
    expect(host.inputBoxes).toHaveLength(1);
    expect(commit.committed).toHaveLength(1);
    expect(commit.spy.read).toHaveLength(reads);

    commit.finish();
    await first;
  });

  it('keeps the file item as it was at the click while the commit runs, and changes it when the commit is over', async () => {
    const commit = stalled();
    host.openTab(new vscode.TabInputText(vscode.Uri.file(`${ACME_101}/src/late-fee.ts`)));
    await open(commit.git);
    const fileItemText = async (): Promise<string | undefined> => {
      await settle();
      return host.statusBarItems.find((item) => item.visible && item.alignment === StatusBarAlignment.Left)?.text;
    };
    const before = await fileItemText();
    expect(before).toContain('101 · billing-api');
    expect(before).toContain('●2');
    const { done } = await confirmed();
    // A reading of the worktree that arrives in the middle does not change the item either.
    host.fireWatchers('changed', `${ACME_101}/src/late-fee.ts`);
    await settle();
    expect(await fileItemText()).toBe(before);

    commit.finish();
    await done;
    const after = await fileItemText();
    expect(after).not.toBe(before);
    expect(after).not.toContain('●');
  });

  it('puts only the row of the extra in committing… while its Commit runs, and leaves the row of the primary with its buttons', async () => {
    const commit = stalled([...EXAMPLE_WORKTREES, EXTRA_STAGED]);
    await open(commit.git, createMemoryInstall(), { [`${EXTRA}/${EXTRA_WORKTREE_101.file}`]: '' });
    await confirmed('101 web-app');
    expect(commit.committed).toEqual([[EXTRA, MESSAGE]]);
    expect(await snapshot('101 web-app')).toMatchObject({ icon: 'loading', description: 'committing…', contextValue: 'subtask.running' });
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', description: '↓3 ●2' });
    expect((await buttonsOf('101 billing-api')).map(([command]) => command)).toEqual([COMMIT.command, COPY_COMMIT_COMMAND.command, SYNC_SUBTASK.command]);
    commit.finish();
    await settle();
  });

  it('goes back to the row as it was after a refusal, and shows the error notice', async () => {
    const commit = stalled();
    await open(commit.git);
    const before = await snapshot('101 billing-api');
    const { done } = await confirmed();
    commit.finish({ kind: 'failed', output: 'husky - pre-commit script failed (code 1)' });
    await done;
    expect(await snapshot('101 billing-api')).toEqual(before);
    expect(notices()).toEqual([['error', 'Commit failed in billing-api (101). husky - pre-commit script failed (code 1)', ['Show output']]]);
  });
});

describe('the button Commit while the Unshallow of its repo waits in the queue behind the fetch of a Sync', () => {
  const REFERENCE = 'ticketree.reference';

  it('does nothing for a click with the row of before the Unshallow of billing-api: no reading, no box, no notice, and the row stays in unshallowing…', async () => {
    let fetching: () => void = () => undefined;
    const fetchStarted = new Promise<void>((resolve) => (fetching = resolve));
    const inner = createExampleGit('/workspace');
    const spy = spyOn(inner, {
      fetch: () => (fetching(), new Promise(() => undefined)),
      async readReference(path) {
        const reading = await inner.readReference(path);
        return path === '/workspace/billing-api' && reading.kind === 'repo' ? { ...reading, shallow: true } : reading;
      },
    });
    await open(spy.git);
    void vscode.commands.executeCommand('ticketree.syncSubtask', await treeRow(VIEW, '202 shared-types'));
    await fetchStarted;
    const row = await treeRow(VIEW, '101 billing-api');
    const reference = async (): Promise<RowSnapshot | undefined> => findRow((await readView(REFERENCE, manifest)).rows, 'billing-api');
    void vscode.commands.executeCommand(UNSHALLOW.command, await treeRow(REFERENCE, 'billing-api'));
    for (let tries = 0; tries < 200 && (await reference())?.description !== 'unshallowing…'; tries++) await new Promise((resolve) => setTimeout(resolve, 0));
    expect(await snapshot('101 billing-api')).toMatchObject({ description: 'unshallowing…' });
    spy.read.length = 0;
    await vscode.commands.executeCommand(COMMIT.command, row);
    expect(spy.read).toEqual([]);
    expect(host.inputBoxes).toEqual([]);
    expect(host.messages).toEqual([]);
    expect(spy.committed).toEqual([]);
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'unshallowing…', contextValue: 'subtask.running' });
  });
});
