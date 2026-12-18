import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import manifest from '../../package.json';
import { REFERENCE_REPOS } from '../../scripts/sandbox.ts';
import { paletteCommands } from '../../sim/host/manifest.ts';
import { findRow, readView, treeRow, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { EXAMPLE_WORKTREES, mergingInConflict, type ExampleWorktree } from '../../sim/ports/example-worktrees.ts';
import { createManualClock, type ManualClock } from '../../sim/ports/manual-clock.ts';
import type { MemoryGit } from '../../sim/ports/memory-git.ts';
import { createMemoryInstall, type MemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';
import { host } from '../../sim/vscode/host.ts';
import { COMMIT, COPY_COMMIT_COMMAND } from '../core/commit.ts';
import { INSTALL } from '../core/install.ts';
import type { GitPort, WorktreeStatus } from '../core/ports.ts';
import { PULL } from '../core/pull.ts';
import type { Row } from '../core/row.ts';
import { START } from '../core/start-subtask.ts';
import { ABORT_UPDATE } from '../core/update.ts';
import { SYNC_ALL, SYNC_SUBTASK } from '../core/sync-repos.ts';
import { UNSHALLOW } from '../core/unshallow.ts';
import { start } from './start.ts';

const VIEW = 'ticketree.stories';
const ACME_101 = '/workspace/z-tickets/ACME-100/ACME-101/billing-api';
const ACME_202 = '/workspace/z-tickets/ACME-200/ACME-202/shared-types';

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

/** The first row with this label, at any depth, of the rows the view gives. */
function rowIn(rows: Row[], label: string): Row | undefined {
  for (const row of rows) {
    if (row.label === label) return row;
    const inside = rowIn(row.children, label);
    if (inside) return inside;
  }
  return undefined;
}

const buttonsOf = async (label: string): Promise<string[][]> => (await snapshot(label)).actions.map(({ command, title, icon }) => [command, title, icon]);

/** Lets the promises and the timers that are due run, until the condition holds. */
async function until(condition: () => boolean): Promise<void> {
  for (let tries = 0; tries < 200 && !condition(); tries++) await new Promise((resolve) => setTimeout(resolve, 0));
  expect(condition()).toBe(true);
}

/** Lets the promises and the timers that are due run, as the window does between two things the user does. */
async function settled(): Promise<void> {
  for (let tries = 0; tries < 50; tries++) await new Promise((resolve) => setTimeout(resolve, 0));
}

/** A git that tells which worktrees were read, and gives everything else to `inner`. */
function spyOn(inner: MemoryGit, changes: Partial<GitPort> = {}): { git: GitPort; read: string[] } {
  const read: string[] = [];
  return { git: { ...inner, readWorktreeStatus: (path) => (read.push(path), inner.readWorktreeStatus(path)), ...changes }, read };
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
async function openWith(worktrees: readonly ExampleWorktree[] = HOOKS_MISSING, given: Parameters<typeof createMemoryInstall>[1] = {}): Promise<{ git: MemoryGit; install: MemoryInstall }> {
  const git = createExampleGit('/workspace', worktrees);
  const install = createMemoryInstall(git, given);
  await open(git, install);
  return { git, install };
}

/** Acts as the user pressing the button Install of the row, and waits for the end of the click. */
async function pressInstall(label: string): Promise<void> {
  await vscode.commands.executeCommand(INSTALL.command, await treeRow(VIEW, label));
}

describe('the button Install', () => {
  it('gives the row 101 billing-api ↓3 ●2 hooks missing the button Install with the icon desktop-download, before Sync this repo, and the kind subtask.install', async () => {
    await openWith();
    expect(await snapshot('101 billing-api')).toMatchObject({ description: '↓3 ●2 hooks missing', labelColor: 'list.warningForeground', contextValue: 'subtask.commit.install' });
    expect(await buttonsOf('101 billing-api')).toEqual([
      [INSTALL.command, 'Install', 'desktop-download'],
      [COMMIT.command, 'Commit', 'git-commit'],
      [COPY_COMMIT_COMMAND.command, 'Copy command', 'copy'],
      [SYNC_SUBTASK.command, 'Sync this repo', 'sync'],
    ]);
  });

  it('gives no row the button Install with the example data as it is, whose hooks are installed', async () => {
    await openWith(EXAMPLE_WORKTREES);
    const walk = (list: RowSnapshot[]): RowSnapshot[] => list.flatMap((row) => [row, ...walk(row.children)]);
    expect(walk((await readView(VIEW, manifest)).rows).filter((row) => row.actions.some(({ command }) => command === INSTALL.command))).toEqual([]);
    expect((await snapshot('101 billing-api')).contextValue).toBe('subtask.commit');
  });

  it('puts Install before Pull on a row behind its remote branch with hooks missing, of the kind subtask.behindRemote.install', async () => {
    await openWith(changed('ACME-202/shared-types', { huskyCommitted: true }));
    expect(await snapshot('202 shared-types')).toMatchObject({ description: '⇣4 from remote hooks missing', contextValue: 'subtask.behindRemote.install' });
    expect(await buttonsOf('202 shared-types')).toEqual([
      [INSTALL.command, 'Install', 'desktop-download'],
      [PULL.command, 'Pull', 'repo-pull'],
      [SYNC_SUBTASK.command, 'Sync this repo', 'sync'],
    ]);
  });

  it('gives a row of a shallow clone with hooks missing the kind subtask.shallow.install, the button Install and Sync this repo', async () => {
    await openWith(changed('ACME-101/billing-api', { huskyGenerated: false, shallow: true }));
    expect(await snapshot('101 billing-api')).toMatchObject({ description: '●2 shallow hooks missing', contextValue: 'subtask.shallow.commit.install' });
    expect((await buttonsOf('101 billing-api')).map(([command]) => command)).toEqual([INSTALL.command, COMMIT.command, COPY_COMMIT_COMMAND.command, SYNC_SUBTASK.command]);
  });

  it('keeps the button Install, before Abort update, on a row with a merge in progress, hooks missing and no access, and shows the three pieces in its description', async () => {
    const worktrees = EXAMPLE_WORKTREES.map((worktree) =>
      worktree.path.endsWith('ACME-101/billing-api') && worktree.status.kind === 'read' ? { ...worktree, status: mergingInConflict({ ...worktree.status, huskyGenerated: false }) } : worktree,
    );
    const example = createExampleGit('/workspace', worktrees);
    const git: GitPort = { ...example, fetch: () => Promise.resolve({ kind: 'failed', detail: 'fatal: nope', output: 'fatal: nope' }) };
    await open(git, createMemoryInstall(example));
    await vscode.commands.executeCommand(SYNC_SUBTASK.command, await treeRow(VIEW, '101 billing-api'));
    expect(await snapshot('101 billing-api')).toMatchObject({
      description: 'merging · conflict in 2 files hooks missing no access',
      labelColor: 'list.errorForeground',
      contextValue: 'subtask.merging.install',
    });
    expect(await buttonsOf('101 billing-api')).toEqual([
      [INSTALL.command, 'Install', 'desktop-download'],
      [ABORT_UPDATE.command, 'Abort update', 'close'],
      [SYNC_SUBTASK.command, 'Sync this repo', 'sync'],
    ]);
  });

  it('gives a row with hooks missing and no install command no button Install, and says why in its tooltip, under the line of the indicator', async () => {
    await openWith(changed('ACME-101/billing-api', { huskyGenerated: false, lockfiles: [] }));
    expect((await snapshot('101 billing-api')).contextValue).toBe('subtask.commit');
    expect((await buttonsOf('101 billing-api')).map(([command]) => command)).toEqual([COMMIT.command, COPY_COMMIT_COMMAND.command, SYNC_SUBTASK.command]);
    expect((await snapshot('101 billing-api')).tooltip.split('\n').slice(-3)).toEqual(['Commit hooks are not installed in this worktree', 'Install unavailable: no install command for billing-api', 'Update unavailable: local changes']);
  });

  it('gives a row with hooks missing no button Install when ticketree.installCommands has the command of its repo empty, and says why in its tooltip', async () => {
    host.setConfiguration({ 'ticketree.installCommands': { 'billing-api': '' } });
    await openWith();
    expect(await snapshot('101 billing-api')).toMatchObject({ description: '↓3 ●2 hooks missing', contextValue: 'subtask.commit' });
    expect((await buttonsOf('101 billing-api')).map(([command]) => command)).toEqual([COMMIT.command, COPY_COMMIT_COMMAND.command, SYNC_SUBTASK.command]);
    expect((await snapshot('101 billing-api')).tooltip.split('\n').slice(-3)).toEqual(['Commit hooks are not installed in this worktree', 'Install unavailable: no install command for billing-api', 'Update unavailable: local changes']);
  });

  it('gives a row with hooks missing in a repo whose dependencies are committed no button Install, even with a command in ticketree.installCommands, and says why in its tooltip', async () => {
    host.setConfiguration({ 'ticketree.installCommands': { 'billing-api': 'make deps' } });
    await openWith(changed('ACME-101/billing-api', { huskyGenerated: false, dependenciesCommitted: true }));
    expect((await snapshot('101 billing-api')).contextValue).toBe('subtask.commit');
    expect((await buttonsOf('101 billing-api')).map(([command]) => command)).toEqual([COMMIT.command, COPY_COMMIT_COMMAND.command, SYNC_SUBTASK.command]);
    expect((await snapshot('101 billing-api')).tooltip.split('\n').slice(-3)).toEqual(['Commit hooks are not installed in this worktree', 'Install unavailable: dependencies are committed', 'Update unavailable: local changes']);
  });

  it('takes the button Install off at once when ticketree.installCommands turns the install of the repo off, and puts it back when it turns it on', async () => {
    await openWith();
    host.setConfiguration({ 'ticketree.installCommands': { 'billing-api': ' ' } });
    await settled();
    expect((await snapshot('101 billing-api')).contextValue).toBe('subtask.commit');
    host.setConfiguration({ 'ticketree.installCommands': {} });
    await settled();
    expect((await snapshot('101 billing-api')).contextValue).toBe('subtask.commit.install');
  });

  it('keeps the button of the row out of the command palette, because the command needs the row', async () => {
    await openWith();
    expect(paletteCommands(manifest, host.contextKeyValues()).map(({ command }) => command)).not.toContain(INSTALL.command);
  });
});

describe('a click on the button Install', () => {
  it('runs yarn install --frozen-lockfile in the worktree of ACME-101, once, and the row is then level with no hooks missing, with no button Install and no notice', async () => {
    const { install } = await openWith();
    await pressInstall('101 billing-api');
    expect(install.runs).toEqual([{ folder: ACME_101, command: 'yarn install --frozen-lockfile' }]);
    expect(await snapshot('101 billing-api')).toMatchObject({ description: '↓3 ●2', contextValue: 'subtask.commit', icon: 'repo' });
    expect(await buttonsOf('101 billing-api')).toEqual([
      [COMMIT.command, 'Commit', 'git-commit'],
      [COPY_COMMIT_COMMAND.command, 'Copy command', 'copy'],
      [SYNC_SUBTASK.command, 'Sync this repo', 'sync'],
    ]);
    expect(host.messages).toEqual([]);
  });

  it('shows the row in installing…, with the icon loading~spin, the kind subtask.running and no button, until the reading the end of the install asks for', async () => {
    const { install } = await openWith();
    install.hold();
    const { label, labelColor, tooltip } = await snapshot('101 billing-api');
    const done = Promise.resolve(vscode.commands.executeCommand<void>(INSTALL.command, await treeRow(VIEW, '101 billing-api')));
    await until(() => install.runs.length === 1);
    await until(() => host.outputLines('Ticketree').length > 0);
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'installing…', contextValue: 'subtask.running', label, labelColor, tooltip });
    expect(await buttonsOf('101 billing-api')).toEqual([]);
    install.release();
    await done;
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', iconSpin: false, description: '↓3 ●2', contextValue: 'subtask.commit' });
  });

  it('does nothing for a second click on the same Sub-task while its install runs', async () => {
    const { install } = await openWith();
    install.hold();
    const row = await treeRow(VIEW, '101 billing-api');
    const done = Promise.resolve(vscode.commands.executeCommand<void>(INSTALL.command, row));
    await until(() => install.runs.length === 1);
    await vscode.commands.executeCommand(INSTALL.command, row);
    install.release();
    await done;
    expect(install.runs).toHaveLength(1);
  });

  it('does nothing for a button pressed with a row that has nothing to install, or with no row', async () => {
    const { install } = await openWith();
    await vscode.commands.executeCommand(INSTALL.command);
    await vscode.commands.executeCommand(INSTALL.command, await treeRow(VIEW, '201 web-app'));
    await vscode.commands.executeCommand(INSTALL.command, await treeRow(VIEW, '102 web-app'));
    await vscode.commands.executeCommand(INSTALL.command, await treeRow(VIEW, '100 Late fees on invoices'));
    expect(install.runs).toEqual([]);
    expect(host.messages).toEqual([]);
  });

  it('reads the worktree again at the click and runs the command of that reading, which may differ from the one of the row', async () => {
    const inner = createExampleGit('/workspace', HOOKS_MISSING);
    const install = createMemoryInstall(inner);
    const now = { lockfiles: ['yarn.lock'] };
    const { git } = spyOn(inner, { readWorktreeStatus: async (path) => ({ ...(await inner.readWorktreeStatus(path)), ...(path === ACME_101 && now) }) });
    await open(git, install);
    now.lockfiles = ['pnpm-lock.yaml'];
    await pressInstall('101 billing-api');
    expect(install.runs).toEqual([{ folder: ACME_101, command: 'pnpm install --frozen-lockfile' }]);
  });

  it('runs nothing when the reading at the click has no install command any more, and only reads the worktree again, which then has no button', async () => {
    const inner = createExampleGit('/workspace', HOOKS_MISSING);
    const install = createMemoryInstall(inner);
    const now = { lockfiles: ['yarn.lock'] };
    const spy = spyOn(inner, { readWorktreeStatus: async (path) => (spy.read.push(path), { ...(await inner.readWorktreeStatus(path)), ...(path === ACME_101 && now) }) });
    await open(spy.git, install);
    now.lockfiles = [];
    spy.read.length = 0;
    await pressInstall('101 billing-api');
    expect(install.runs).toEqual([]);
    expect(spy.read).toEqual([ACME_101, ACME_101]);
    expect(host.messages).toEqual([]);
    expect(await snapshot('101 billing-api')).toMatchObject({ description: '↓3 ●2 hooks missing', contextValue: 'subtask.commit' });
  });

  it('runs the command of ticketree.installCommands for the repo, as the setting is at the click', async () => {
    const { install } = await openWith();
    host.setConfiguration({ 'ticketree.installCommands': { 'billing-api': 'yarn install --frozen-lockfile && yarn build' } });
    await pressInstall('101 billing-api');
    expect(install.runs).toEqual([{ folder: ACME_101, command: 'yarn install --frozen-lockfile && yarn build' }]);
  });

  it('runs nothing when ticketree.installCommands has the command of the repo empty at the click, and only reads the worktree again', async () => {
    const { install } = await openWith();
    const row = await treeRow(VIEW, '101 billing-api');
    host.setConfiguration({ 'ticketree.installCommands': { 'billing-api': '' } });
    await vscode.commands.executeCommand(INSTALL.command, row);
    expect(install.runs).toEqual([]);
    expect(host.messages).toEqual([]);
    expect(await snapshot('101 billing-api')).toMatchObject({ description: '↓3 ●2 hooks missing', contextValue: 'subtask.commit' });
  });

  it('reads only the worktree of the row again, at the click and at the end', async () => {
    const inner = createExampleGit('/workspace', HOOKS_MISSING);
    const spy = spyOn(inner);
    await open(spy.git, createMemoryInstall(inner));
    spy.read.length = 0;
    await pressInstall('101 billing-api');
    expect(spy.read).toEqual([ACME_101, ACME_101]);
    expect(spy.read).not.toContain(ACME_202);
  });
});

describe('the row of the Sub-task while its install runs', () => {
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

  /** The example data with hooks missing in ACME-101, an install that waits until the test lets it go, and a git whose readings of ACME-101 the test can hold. */
  async function stalled(): Promise<{ git: MemoryGit; install: MemoryInstall; readsHeld: { hold: boolean; release: () => void } }> {
    const git = createExampleGit('/workspace', HOOKS_MISSING);
    const install = createMemoryInstall(git);
    install.hold();
    const readsHeld = { hold: false, release: () => undefined as void };
    const waiting: (() => void)[] = [];
    readsHeld.release = () => waiting.splice(0).forEach((resume) => resume());
    const held: GitPort = {
      ...git,
      async readWorktreeStatus(path) {
        if (readsHeld.hold && path === ACME_101) await new Promise<void>((resume) => waiting.push(resume));
        return git.readWorktreeStatus(path);
      },
    };
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
    start(host.createContext(), { disk: createExampleDisk('/workspace'), git: held, gh: createExampleGh(), install, claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await settle();
    return { git, install, readsHeld };
  }

  /** The click on the button Install, which is not waited for: the click is over when the install is. */
  async function click(): Promise<{ done: Promise<void> }> {
    const row = await treeRow(VIEW, '101 billing-api');
    const done = Promise.resolve(vscode.commands.executeCommand<void>(INSTALL.command, row));
    await settle(0);
    // Boxed, because a promise returned from an async function would be waited for.
    return { done };
  }

  it('keeps the row in installing… when a reading of the worktree arrives during the install, even one that says the hooks are installed', async () => {
    const { git, install } = await stalled();
    const { done } = await click();
    expect(install.runs).toHaveLength(1);

    git.installHooks(ACME_101);
    host.fireWatchers('changed', `${ACME_101}/src/late-fee.ts`);
    await settle(1000);
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'installing…', contextValue: 'subtask.running' });

    install.release();
    await done;
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', description: '↓3 ●2', contextValue: 'subtask.commit' });
  });

  it('leaves installing… only after the worktree is read again: no change of the tree shows the icon repo with the hooks missing of before', async () => {
    const { install, readsHeld } = await stalled();
    const seen: Promise<RowSnapshot | undefined>[] = [];
    host.view(VIEW)?.provider.onDidChangeTreeData?.(() => seen.push(readView(VIEW, manifest).then(({ rows }) => findRow(rows, '101 billing-api'))));
    const { done } = await click();

    // The install is over for the port, and the reading that follows it has not come.
    readsHeld.hold = true;
    install.release();
    await settle(0);
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'installing…' });

    readsHeld.release();
    await settle(0);
    readsHeld.hold = false;
    await done;
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', description: '↓3 ●2' });
    for (const row of await Promise.all(seen)) {
      expect(row !== undefined && row.icon === 'repo' && row.description.includes('hooks missing'), JSON.stringify(row)).toBe(false);
    }
  });
});

describe('the output channel of an install', () => {
  it('gets the line of the start, each line of the output and the line of the end, and does not open', async () => {
    await openWith(HOOKS_MISSING, { lines: ['yarn install v1.22.22', 'Done in 3.21s.'] });
    await pressInstall('101 billing-api');
    const lines = host.outputLines('Ticketree');
    const at = lines.indexOf(`Installing in ${ACME_101}: yarn install --frozen-lockfile`);
    expect(at).toBeGreaterThanOrEqual(0);
    expect(lines.slice(at)).toEqual([`Installing in ${ACME_101}: yarn install --frozen-lockfile`, 'yarn install v1.22.22', 'Done in 3.21s.', `${ACME_101}: install finished`]);
    expect(host.outputShown('Ticketree')).toBe(false);
  });

  it('gets each line while the install still runs', async () => {
    const { install } = await openWith(HOOKS_MISSING, { lines: ['yarn install v1.22.22'] });
    install.hold();
    const done = Promise.resolve(vscode.commands.executeCommand<void>(INSTALL.command, await treeRow(VIEW, '101 billing-api')));
    await until(() => host.outputLines('Ticketree').includes('yarn install v1.22.22'));
    expect(host.outputLines('Ticketree')).not.toContain(`${ACME_101}: install finished`);
    install.release();
    await done;
  });

  it('gets the lines with no user and no password of an address', async () => {
    await openWith(HOOKS_MISSING, { lines: ['Fetching https://deploy:s3cr3t-token@registry.example/acme/left-pad'] });
    await pressInstall('101 billing-api');
    expect(host.outputLines('Ticketree')).toContain('Fetching https://registry.example/acme/left-pad');
    expect(host.outputLines('Ticketree').join('\n')).not.toContain('s3cr3t-token');
  });
});

describe('an install that fails', () => {
  it('shows the error notice Install failed in billing-api (101). with Show output, and the row goes back to hooks missing with its button Install', async () => {
    await openWith(HOOKS_MISSING, { result: { kind: 'failed', code: 1 } });
    await pressInstall('101 billing-api');
    expect(host.messages.map((message) => [message.severity, message.text, message.buttons, message.modal])).toEqual([['error', 'Install failed in billing-api (101).', ['Show output'], false]]);
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', description: '↓3 ●2 hooks missing', contextValue: 'subtask.commit.install' });
    expect((await buttonsOf('101 billing-api'))[0]).toEqual([INSTALL.command, 'Install', 'desktop-download']);
  });

  it('writes the line of the end with the exit code to the output channel, once', async () => {
    await openWith(HOOKS_MISSING, { lines: ['error An unexpected error occurred.'], result: { kind: 'failed', code: 1 } });
    await pressInstall('101 billing-api');
    const lines = host.outputLines('Ticketree');
    expect(lines.slice(lines.indexOf(`Installing in ${ACME_101}: yarn install --frozen-lockfile`))).toEqual([
      `Installing in ${ACME_101}: yarn install --frozen-lockfile`,
      'error An unexpected error occurred.',
      `${ACME_101}: install failed with exit code 1`,
    ]);
  });

  it('writes that the install timed out after 10 minutes when it passed the limit of time, once, and shows the error notice', async () => {
    await openWith(HOOKS_MISSING, { lines: ['[2/4] Fetching packages...'], result: { kind: 'timedOut', detail: 'timed out after 10 minutes' } });
    await pressInstall('101 billing-api');
    const lines = host.outputLines('Ticketree');
    expect(lines.slice(lines.indexOf(`Installing in ${ACME_101}: yarn install --frozen-lockfile`))).toEqual([
      `Installing in ${ACME_101}: yarn install --frozen-lockfile`,
      '[2/4] Fetching packages...',
      `${ACME_101}: timed out after 10 minutes`,
    ]);
    expect(host.messages.map((message) => [message.severity, message.text, message.buttons])).toEqual([['error', 'Install failed in billing-api (101).', ['Show output']]]);
  });

  it('writes the first line of the error of the system when the command does not start', async () => {
    await openWith(HOOKS_MISSING, { result: { kind: 'notStarted', detail: 'spawn /bin/sh ENOENT' } });
    await pressInstall('101 billing-api');
    expect(host.outputLines('Ticketree').at(-1)).toBe(`${ACME_101}: spawn /bin/sh ENOENT`);
    expect(host.messages.map((message) => message.text)).toEqual(['Install failed in billing-api (101).']);
  });

  it('opens the output channel when the user picks Show output', async () => {
    await openWith(HOOKS_MISSING, { result: { kind: 'failed', code: 1 } });
    await pressInstall('101 billing-api');
    const [message] = host.openMessages;
    if (!message) throw new Error('no notice');
    expect(host.outputShown('Ticketree')).toBe(false);
    host.answer(message, 'Show output');
    await Promise.resolve();
    expect(host.outputShown('Ticketree')).toBe(true);
  });

  it('shows one notice for each install that failed', async () => {
    await openWith(HOOKS_MISSING, { result: { kind: 'failed', code: 1 } });
    await pressInstall('101 billing-api');
    await pressInstall('101 billing-api');
    expect(host.messages.map((message) => message.text)).toEqual(Array(2).fill('Install failed in billing-api (101).'));
  });
});

const ACME_102 = '/workspace/z-tickets/ACME-100/ACME-102/web-app';

/**
 * Opens the window with the example data whose worktrees are these, a git that, when it creates a worktree, makes its folder on the disk, as git does, and an install in memory on
 * that git, and gives the git, the install and the clock.
 */
async function openForStart(worktrees: readonly ExampleWorktree[] = EXAMPLE_WORKTREES, given: Parameters<typeof createMemoryInstall>[1] = {}): Promise<{ git: MemoryGit; install: MemoryInstall; clock: ManualClock }> {
  const disk = createExampleDisk('/workspace');
  const inner = createExampleGit('/workspace', worktrees);
  const git: MemoryGit = {
    ...inner,
    async addWorktreeOnNewBranch(clone, folder, branch, defaultBranch) {
      const result = await inner.addWorktreeOnNewBranch(clone, folder, branch, defaultBranch);
      if (result.kind === 'added') await disk.writeText(`${folder}/src/index.ts`, '');
      return result;
    },
  };
  const install = createMemoryInstall(inner, given);
  const clock = createManualClock();
  host.setWorkspaceFolders(['/workspace']);
  host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
  const api = start(host.createContext(), { disk, git, gh: createExampleGh(), install, claudeCli: createMemoryClaudeCli(), clock });
  await api.statusesRead();
  await api.referencesWritten();
  return { git: inner, install, clock };
}

/** Acts as the user pressing the button Start of 102 web-app, picking web-app and confirming ACME-102-show-late-fee; the click is not waited for. */
async function pressStartOf102(): Promise<{ done: Promise<void> }> {
  host.answerQuickPicks('web-app');
  host.answerInputBoxes('ACME-102-show-late-fee');
  const done = Promise.resolve(vscode.commands.executeCommand<void>(START.command, await treeRow(VIEW, '102 web-app')));
  // Boxed, because a promise returned from an async function would be waited for.
  return { done };
}

describe('the install after a Start', () => {
  it('runs npm ci once, in the new worktree of web-app of ACME-102, after the Start of 102 web-app', async () => {
    const { install } = await openForStart();
    await (await pressStartOf102()).done;
    expect(install.runs).toEqual([{ folder: ACME_102, command: 'npm ci' }]);
  });

  it('runs the command of ticketree.installCommands for web-app after the Start', async () => {
    host.setConfiguration({ 'ticketree.installCommands': { 'web-app': 'npm ci && npm run build' } });
    const { install } = await openForStart();
    await (await pressStartOf102()).done;
    expect(install.runs).toEqual([{ folder: ACME_102, command: 'npm ci && npm run build' }]);
  });

  it('turns the row from starting… straight to installing…, with the branch below it, and it never shows the row of the worktree until the reading the end of the install asks for', async () => {
    const { install } = await openForStart();
    install.hold();
    // The tree is drawn again at the moment of each event of the window, as VS Code may at any time: the change of the action, before the Stories folder is read again, too.
    const seen: Promise<Row | undefined>[] = [];
    const fire = Reflect.get(vscode.EventEmitter.prototype, 'fire') as (this: vscode.EventEmitter<unknown>, data: unknown) => void;
    const drawn = vi.spyOn(vscode.EventEmitter.prototype, 'fire').mockImplementation(function (this: vscode.EventEmitter<unknown>, data: unknown) {
      fire.call(this, data);
      seen.push(Promise.resolve(host.view(VIEW)?.provider.getChildren(undefined)).then((rows) => rowIn((rows ?? []) as Row[], '102 web-app')));
    });
    let done: Promise<void>;
    // The spy is undone even when the test fails here: the tests after it read the window with the fire of the imitation.
    try {
      ({ done } = await pressStartOf102());
      await until(() => install.runs.length === 1);
      await settled();
    } finally {
      drawn.mockRestore();
    }
    const row = await snapshot('102 web-app');
    expect(row).toMatchObject({ icon: 'loading', iconSpin: true, description: 'installing…', contextValue: 'subtask.running', actions: [] });
    expect(row.children.map((child) => [child.contextValue, child.label])).toContainEqual(['branch', 'ACME-102-show-late-fee']);
    // Every drawing from the click until here, before the install is let go: once it spun, the row only spun, first starting… and then installing….
    const descriptions = (await Promise.all(seen)).map((seenRow) => seenRow?.description);
    const spinning = descriptions.slice(descriptions.indexOf('starting…'));
    expect(spinning.filter((description, index) => description !== spinning[index - 1])).toEqual(['starting…', 'installing…']);
    install.release();
    await done;
    expect(await snapshot('102 web-app')).toMatchObject({ icon: 'repo', iconSpin: false, description: 'local only', contextValue: 'subtask.push' });
    expect(host.messages).toEqual([]);
  });

  it('does nothing on a click on Start of a row of 102 drawn before the Start, while the install after the Start runs: no step, no notice, no second worktree', async () => {
    const { git, install } = await openForStart();
    install.hold();
    const before = await treeRow(VIEW, '102 web-app');
    const { done } = await pressStartOf102();
    await until(() => install.runs.length === 1);
    const pickers = host.quickPicks.length;
    host.answerQuickPicks('shared-types');
    host.answerInputBoxes('ACME-102-show-late-fee-types');
    const clicked = Promise.resolve(vscode.commands.executeCommand<void>(START.command, before));
    await settled();
    expect(host.quickPicks).toHaveLength(pickers);
    expect(host.messages).toEqual([]);
    expect(await git.isWorktreeRoot('/workspace/z-tickets/ACME-100/ACME-102/shared-types')).not.toEqual({ root: true });
    expect(await snapshot('102 web-app')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'installing…', contextValue: 'subtask.running' });
    install.release();
    await Promise.all([done, clicked]);
    expect(install.runs).toEqual([{ folder: ACME_102, command: 'npm ci' }]);
    expect(await snapshot('102 web-app')).toMatchObject({ icon: 'repo', iconSpin: false, description: 'local only', contextValue: 'subtask.push' });
    expect(host.messages).toEqual([]);
  });

  it('keeps the worktree and the branch when the install fails, shows Install failed in web-app (102)., and the row is 102 web-app as the reading gives it', async () => {
    const { git } = await openForStart(EXAMPLE_WORKTREES, { result: { kind: 'failed', code: 1 } });
    await (await pressStartOf102()).done;
    expect(host.messages.map((message) => [message.severity, message.text, message.buttons])).toEqual([['error', 'Install failed in web-app (102).', ['Show output']]]);
    expect(await git.isWorktreeRoot(ACME_102)).toEqual({ root: true });
    expect(await git.listLocalBranches('/workspace/web-app')).toMatchObject({ names: expect.arrayContaining(['ACME-102-show-late-fee']) as unknown });
    const row = await snapshot('102 web-app');
    expect(row).toMatchObject({ icon: 'repo', iconSpin: false, description: 'local only hooks missing', contextValue: 'subtask.install.push' });
    expect(row.children.map((child) => [child.contextValue, child.label])).toContainEqual(['branch', 'ACME-102-show-late-fee']);
  });

  it('runs no install after a Start in a repo with no install command, and shows no notice', async () => {
    host.setConfiguration({ 'ticketree.installCommands': { 'web-app': '' } });
    const { install } = await openForStart();
    await (await pressStartOf102()).done;
    expect(install.runs).toEqual([]);
    expect(host.messages).toEqual([]);
    expect(await snapshot('102 web-app')).toMatchObject({ icon: 'repo', description: 'local only hooks missing', contextValue: 'subtask.push' });
  });

  it('does nothing on a click on Install of the row while the install after its Start runs', async () => {
    const { install } = await openForStart();
    install.hold();
    const { done } = await pressStartOf102();
    await until(() => install.runs.length === 1);
    await vscode.commands.executeCommand(INSTALL.command, await treeRow(VIEW, '102 web-app'));
    install.release();
    await done;
    expect(install.runs).toHaveLength(1);
  });
});

describe('the queue of the installs of the window', () => {
  it('shows both rows in installing… while the Install of ACME-101 waits for the install of ACME-102, and runs it when that one is over', async () => {
    const { install } = await openForStart(HOOKS_MISSING);
    install.hold();
    const { done: started } = await pressStartOf102();
    await until(() => install.runs.length === 1);
    const installed = Promise.resolve(vscode.commands.executeCommand<void>(INSTALL.command, await treeRow(VIEW, '101 billing-api')));
    await settled();
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'installing…', contextValue: 'subtask.running' });
    expect(await snapshot('102 web-app')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'installing…', contextValue: 'subtask.running' });
    expect(install.runs).toEqual([{ folder: ACME_102, command: 'npm ci' }]);
    install.release();
    await Promise.all([started, installed]);
    expect(install.runs).toEqual([
      { folder: ACME_102, command: 'npm ci' },
      { folder: ACME_101, command: 'yarn install --frozen-lockfile' },
    ]);
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', description: '↓3 ●2' });
  });

  it('runs the waiting Install of ACME-101 when the install of ACME-102 fails, and shows the notice of each', async () => {
    const { install } = await openForStart(HOOKS_MISSING, { result: { kind: 'failed', code: 1 } });
    install.hold();
    const { done: started } = await pressStartOf102();
    await until(() => install.runs.length === 1);
    const installed = Promise.resolve(vscode.commands.executeCommand<void>(INSTALL.command, await treeRow(VIEW, '101 billing-api')));
    await settled();
    install.release();
    await Promise.all([started, installed]);
    expect(install.runs.map(({ folder }) => folder)).toEqual([ACME_102, ACME_101]);
    expect(host.messages.map((message) => message.text)).toEqual(['Install failed in web-app (102).', 'Install failed in billing-api (101).']);
  });
});

describe('no install without a click', () => {
  it('runs no install when the window opens, gets the focus, a file changes, a Sync runs or the automatic fetch runs, with a row in hooks missing', async () => {
    const { install, clock } = await openForStart(HOOKS_MISSING);
    host.setWindowFocused(false);
    host.setWindowFocused(true);
    host.fireWatchers('changed', `${ACME_101}/src/late-fee.ts`);
    await settled();
    await vscode.commands.executeCommand(SYNC_ALL.command);
    await clock.advance(15 * 60 * 1000);
    await settled();
    expect(await snapshot('101 billing-api')).toMatchObject({ description: '↓3 ●2 hooks missing' });
    expect(install.runs).toEqual([]);
  });
});

describe('the button Install while the Unshallow of a repo waits in the queue behind the fetch of a Sync', () => {
  const REFERENCE = 'ticketree.reference';

  /** Opens the window with the example data with hooks missing in ACME-101, a Sync stopped in the middle of the fetch of shared-types, and the Reference of billing-api read as a shallow clone, so that it has the button Unshallow. */
  async function openedWithSyncStopped(): Promise<{ install: MemoryInstall; read: string[] }> {
    let fetching: () => void = () => undefined;
    const fetchStarted = new Promise<void>((resolve) => (fetching = resolve));
    const inner = createExampleGit('/workspace', HOOKS_MISSING);
    const install = createMemoryInstall(inner);
    const spy = spyOn(inner, {
      fetch: () => (fetching(), new Promise(() => undefined)),
      async readReference(path) {
        const reading = await inner.readReference(path);
        return path === '/workspace/billing-api' && reading.kind === 'repo' ? { ...reading, shallow: true } : reading;
      },
    });
    await open(spy.git, install);
    void vscode.commands.executeCommand(SYNC_SUBTASK.command, await treeRow(VIEW, '202 shared-types'));
    await fetchStarted;
    return { install, read: spy.read };
  }

  /** Asks for the Unshallow of the repo by the button of its Reference, which waits in the queue, and waits for that row of the Reference to say unshallowing…; fails if it does not. */
  async function unshallowAndWaitForItsReference(repo: string): Promise<void> {
    const reference = async (): Promise<RowSnapshot | undefined> => findRow((await readView(REFERENCE, manifest)).rows, repo);
    void vscode.commands.executeCommand(UNSHALLOW.command, await treeRow(REFERENCE, repo));
    for (let tries = 0; tries < 200 && (await reference())?.description !== 'unshallowing…'; tries++) await new Promise((resolve) => setTimeout(resolve, 0));
    expect(await reference()).toMatchObject({ description: 'unshallowing…' });
  }

  it('does nothing for a click with the row of before the Unshallow of billing-api: no install, no reading, no notice, and the row stays in unshallowing…', async () => {
    const { install, read } = await openedWithSyncStopped();
    const row = await treeRow(VIEW, '101 billing-api');
    await unshallowAndWaitForItsReference('billing-api');
    expect(await snapshot('101 billing-api')).toMatchObject({ description: 'unshallowing…' });
    read.length = 0;
    await vscode.commands.executeCommand(INSTALL.command, row);
    expect(install.runs).toEqual([]);
    expect(read).toEqual([]);
    expect(host.messages).toEqual([]);
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'unshallowing…', contextValue: 'subtask.running' });
  });

  it('runs the install as always while the Unshallow of another repo waits', async () => {
    const { install } = await openedWithSyncStopped();
    const row = await treeRow(VIEW, '101 billing-api');
    await unshallowAndWaitForItsReference('docs-site');
    expect(await snapshot('101 billing-api')).toMatchObject({ description: '↓3 ●2 hooks missing' });
    await vscode.commands.executeCommand(INSTALL.command, row);
    expect(install.runs).toEqual([{ folder: ACME_101, command: 'yarn install --frozen-lockfile' }]);
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', description: '↓3 ●2' });
  });
});
