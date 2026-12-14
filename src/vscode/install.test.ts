import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
import { createMemoryInstall, type MemoryInstall } from '../../sim/ports/memory-install.ts';
import { host } from '../../sim/vscode/host.ts';
import { INSTALL } from '../core/install.ts';
import type { GitPort, WorktreeStatus } from '../core/ports.ts';
import { PULL } from '../core/pull.ts';
import { SYNC_SUBTASK } from '../core/sync-repos.ts';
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
  const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git, gh: createExampleGh(), install, clock: createManualClock() });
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
    expect(await snapshot('101 billing-api')).toMatchObject({ description: '↓3 ●2 hooks missing', labelColor: 'list.warningForeground', contextValue: 'subtask.install' });
    expect(await buttonsOf('101 billing-api')).toEqual([
      [INSTALL.command, 'Install', 'desktop-download'],
      [SYNC_SUBTASK.command, 'Sync this repo', 'sync'],
    ]);
  });

  it('gives no row the button Install with the example data as it is, whose hooks are installed', async () => {
    await openWith(EXAMPLE_WORKTREES);
    const walk = (list: RowSnapshot[]): RowSnapshot[] => list.flatMap((row) => [row, ...walk(row.children)]);
    expect(walk((await readView(VIEW, manifest)).rows).filter((row) => row.actions.some(({ command }) => command === INSTALL.command))).toEqual([]);
    expect((await snapshot('101 billing-api')).contextValue).toBe('subtask');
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
    expect(await snapshot('101 billing-api')).toMatchObject({ description: '●2 shallow hooks missing', contextValue: 'subtask.shallow.install' });
    expect((await buttonsOf('101 billing-api')).map(([command]) => command)).toEqual([INSTALL.command, SYNC_SUBTASK.command]);
  });

  it('gives a row with hooks missing and no install command no button Install, and says why in its tooltip, under the line of the indicator', async () => {
    await openWith(changed('ACME-101/billing-api', { huskyGenerated: false, lockfiles: [] }));
    expect((await snapshot('101 billing-api')).contextValue).toBe('subtask');
    expect((await buttonsOf('101 billing-api')).map(([command]) => command)).toEqual([SYNC_SUBTASK.command]);
    expect((await snapshot('101 billing-api')).tooltip.split('\n').slice(-2)).toEqual(['Commit hooks are not installed in this worktree', 'Install unavailable: no install command for billing-api']);
  });

  it('gives a row with hooks missing no button Install when ticketree.installCommands has the command of its repo empty, and says why in its tooltip', async () => {
    host.setConfiguration({ 'ticketree.installCommands': { 'billing-api': '' } });
    await openWith();
    expect(await snapshot('101 billing-api')).toMatchObject({ description: '↓3 ●2 hooks missing', contextValue: 'subtask' });
    expect((await buttonsOf('101 billing-api')).map(([command]) => command)).toEqual([SYNC_SUBTASK.command]);
    expect((await snapshot('101 billing-api')).tooltip.split('\n').slice(-2)).toEqual(['Commit hooks are not installed in this worktree', 'Install unavailable: no install command for billing-api']);
  });

  it('gives a row with hooks missing in a repo whose dependencies are committed no button Install, even with a command in ticketree.installCommands, and says why in its tooltip', async () => {
    host.setConfiguration({ 'ticketree.installCommands': { 'billing-api': 'make deps' } });
    await openWith(changed('ACME-101/billing-api', { huskyGenerated: false, dependenciesCommitted: true }));
    expect((await snapshot('101 billing-api')).contextValue).toBe('subtask');
    expect((await buttonsOf('101 billing-api')).map(([command]) => command)).toEqual([SYNC_SUBTASK.command]);
    expect((await snapshot('101 billing-api')).tooltip.split('\n').slice(-2)).toEqual(['Commit hooks are not installed in this worktree', 'Install unavailable: dependencies are committed']);
  });

  it('takes the button Install off at once when ticketree.installCommands turns the install of the repo off, and puts it back when it turns it on', async () => {
    await openWith();
    host.setConfiguration({ 'ticketree.installCommands': { 'billing-api': ' ' } });
    await settled();
    expect((await snapshot('101 billing-api')).contextValue).toBe('subtask');
    host.setConfiguration({ 'ticketree.installCommands': {} });
    await settled();
    expect((await snapshot('101 billing-api')).contextValue).toBe('subtask.install');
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
    expect(await snapshot('101 billing-api')).toMatchObject({ description: '↓3 ●2', contextValue: 'subtask', icon: 'repo' });
    expect(await buttonsOf('101 billing-api')).toEqual([[SYNC_SUBTASK.command, 'Sync this repo', 'sync']]);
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
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', iconSpin: false, description: '↓3 ●2', contextValue: 'subtask' });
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
    expect(await snapshot('101 billing-api')).toMatchObject({ description: '↓3 ●2 hooks missing', contextValue: 'subtask' });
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
    expect(await snapshot('101 billing-api')).toMatchObject({ description: '↓3 ●2 hooks missing', contextValue: 'subtask' });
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
    start(host.createContext(), { disk: createExampleDisk('/workspace'), git: held, gh: createExampleGh(), install, clock: createManualClock() });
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
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', description: '↓3 ●2', contextValue: 'subtask' });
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
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', description: '↓3 ●2 hooks missing', contextValue: 'subtask.install' });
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
    await openWith(HOOKS_MISSING, { lines: ['[2/4] Fetching packages...'], result: { kind: 'timedOut' } });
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
