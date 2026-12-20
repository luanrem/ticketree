import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../../package.json';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { findRow, readView } from '../../sim/host/snapshot.ts';
import { changedFiles } from '../../sim/ports/changed-files.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createTurnedOn } from '../../sim/turned-on.ts';
import { host } from '../../sim/vscode/host.ts';
import type { GitPort, WorktreeStatus } from '../core/ports.ts';
import { createNodeDisk } from '../node/disk.ts';
import { createNodeGit } from '../node/git.ts';
import { start } from './start.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';

const VIEW = 'ticketree.stories';
const ACME_101 = '/workspace/z-tickets/ACME-100/ACME-101/billing-api';
const ACME_201 = '/workspace/z-tickets/ACME-200/ACME-201/web-app';

const subtask = async (label: string) => findRow((await readView(VIEW, manifest)).rows, label);

describe('the preview of a conflict on the rows of the Sub-tasks, with the example data', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** Lets what is waiting on the timers and on the promises run, as the window does between two things the user does. */
  const settle = async (): Promise<void> => {
    await vi.advanceTimersByTimeAsync(10_000);
  };

  function open(git: GitPort): void {
    host.setWorkspaceFolders(['/workspace']);
    start(host.createContext(), { disk: createExampleDisk('/workspace'), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  }

  const read = (changes: Partial<Extract<WorktreeStatus, { kind: 'read' }>>): WorktreeStatus => ({
    kind: 'read',
    branch: { kind: 'branch', name: 'ACME-101-late-fee' },
    defaultBranch: 'main',
    commit: '5e1a9c3b7d2f4a6c8e0b1d3f5a7c9e2b4d6f8a01',
    defaultCommit: '6f2b0d4c8e3a5b7d9f1c2e4a6b8d0f3c5e7a9b12',
    behindDefault: 3,
    behindRemote: 0,
    unpushed: 0,
    localOnly: false,
    localChanges: [],
    shallow: false,
    merging: false,
    huskyCommitted: false,
    huskyGenerated: false,
    hooksPath: undefined,
    lockfiles: [],
    dependenciesCommitted: false,
    ...changes,
  });

  it('goes from ↓3 ●2 straight to ↓3 · no conflicts ↑1 on ACME-101 when its files are committed, and no change of the tree shows ↓3 ↑1 in between', async () => {
    let answer = read({ localChanges: changedFiles(2) });
    const example = createExampleGit('/workspace');
    open({ ...example, readWorktreeStatus: (path) => (path === ACME_101 ? Promise.resolve(answer) : example.readWorktreeStatus(path)) });
    await settle();
    expect((await subtask('101 billing-api'))?.description).toBe('↓3 ●2');

    const shown: Promise<string | undefined>[] = [];
    host.view(VIEW)?.provider.onDidChangeTreeData?.(() => shown.push(subtask('101 billing-api').then((row) => row?.description)));
    answer = read({ unpushed: 1 });
    host.setWindowFocused(false);
    host.setWindowFocused(true);
    await settle();

    expect(await Promise.all(shown)).not.toContain('↓3 ↑1');
    expect(await Promise.all(shown)).toContain('↓3 · no conflicts ↑1');
    expect((await subtask('101 billing-api'))?.description).toBe('↓3 · no conflicts ↑1');
  });

  it('shows ↓5 ↑2, in the color of attention, and no message, on ACME-201 when the calculation of the preview fails', async () => {
    const example = createExampleGit('/workspace');
    open({ ...example, previewConflicts: () => Promise.resolve({ kind: 'failed', detail: 'fatal: refusing to merge unrelated histories' }) });
    await settle();
    expect(await subtask('201 web-app')).toMatchObject({ description: '↓5 ↑2', labelColor: 'list.warningForeground' });
    expect(host.messages).toEqual([]);
  });

  it('writes the failure of the calculation to the output channel, with the path of the worktree and the first line of the error, and shows ↓5 ↑2 and no message', async () => {
    const example = createExampleGit('/workspace');
    open({ ...example, previewConflicts: () => Promise.resolve({ kind: 'failed', detail: 'fatal: refusing to merge unrelated histories' }) });
    await settle();
    expect(host.outputLines('Ticketree')).toContain(`${ACME_201}: fatal: refusing to merge unrelated histories`);
    expect((await subtask('201 web-app'))?.description).toBe('↓5 ↑2');
    expect(host.messages).toEqual([]);
  });

  it('writes the failure with no user and no password of an address in it', async () => {
    const example = createExampleGit('/workspace');
    open({ ...example, previewConflicts: () => Promise.resolve({ kind: 'failed', detail: "fatal: unable to access 'https://user:token@example.test/web-app.git/': Could not resolve host" }) });
    await settle();
    expect(host.outputLines('Ticketree')).toContain(`${ACME_201}: fatal: unable to access 'https://example.test/web-app.git/': Could not resolve host`);
    expect(host.outputLines('Ticketree').join('\n')).not.toContain('token');
  });

  it('writes the reading of a worktree that failed in one line, with the first line of the error and no user and no password of an address in it', async () => {
    const example = createExampleGit('/workspace');
    open({ ...example, readWorktreeStatus: (path) => (path === ACME_201 ? Promise.reject(new Error("fatal: unable to access 'https://user:token@example.test/web-app.git/'\nhint: second line")) : example.readWorktreeStatus(path)) });
    await settle();
    expect(host.outputLines('Ticketree')).toContain(`${ACME_201}: fatal: unable to access 'https://example.test/web-app.git/'`);
    expect(host.outputLines('Ticketree').join('\n')).not.toContain('token');
    expect(host.outputLines('Ticketree').join('\n')).not.toContain('second line');
  });

  it('writes one line for each reading in which the calculation failed', async () => {
    const example = createExampleGit('/workspace');
    open({ ...example, previewConflicts: () => Promise.resolve({ kind: 'failed', detail: 'fatal: broken' }) });
    await settle();
    const lines = (): string[] => host.outputLines('Ticketree').filter((line) => line.endsWith(': fatal: broken'));
    expect(lines()).toEqual([`${ACME_201}: fatal: broken`]);
    host.setWindowFocused(false);
    host.setWindowFocused(true);
    await settle();
    expect(lines()).toEqual([`${ACME_201}: fatal: broken`, `${ACME_201}: fatal: broken`]);
  });

  it('writes the failure of a git of the port that throws in the calculation too', async () => {
    const example = createExampleGit('/workspace');
    open({ ...example, previewConflicts: () => Promise.reject(new Error('spawn git ENOENT')) });
    await settle();
    expect(host.outputLines('Ticketree')).toContain(`${ACME_201}: spawn git ENOENT`);
  });

  it('shows ↓5 ↑2 on ACME-201 when the git of the port throws in the calculation of the preview, with the rest of the row as it is', async () => {
    const example = createExampleGit('/workspace');
    open({ ...example, previewConflicts: () => Promise.reject(new Error('spawn git ENOENT')) });
    await settle();
    expect(await subtask('201 web-app')).toMatchObject({ description: '↓5 ↑2' });
    expect(host.messages).toEqual([]);
  });
});

describe('the preview of a conflict on the tooltip of the rows of the Sub-tasks, with the sandbox', () => {
  const turnedOn = createTurnedOn();
  let folder: string;
  let sandbox: Sandbox;
  // The machine's git configuration never counts (CODING_STANDARDS.md 15).
  const git = createNodeGit({ env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' } });

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-preview-tooltip-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await turnedOn.turnOff();
    await rm(folder, { recursive: true, force: true });
  });

  // The window of each test is off, with its work ended, before the next test cleans the imitation and opens its own.
  afterEach(async () => {
    await turnedOn.turnOff();
  });

  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  const tooltipOf = async (label: string): Promise<string[]> => ((await subtask(label))?.tooltip ?? '').split('\n');

  it('lists the two files of ACME-201 in conflict below its line, in the order of git and with the whole path, and the line of what is not pushed after them', async () => {
    host.setWorkspaceFolders([sandbox.workspace]);
    const api = turnedOn.start(host.createContext(), { disk: createNodeDisk(), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    const lines = await tooltipOf('201 web-app');
    expect(lines.slice(lines.indexOf('5 commits behind main, conflict in 2 files:'))).toEqual([
      '5 commits behind main, conflict in 2 files:',
      'src/invoices/filters.tsx',
      'src/invoices/list.tsx',
      '2 commits not pushed',
    ]);
  });

  it('says 3 commits behind main, no conflicts expected on the tooltip of ACME-101 after its two files are committed, and the line has no list of files', async () => {
    host.setWorkspaceFolders([sandbox.workspace]);
    const api = turnedOn.start(host.createContext(), { disk: createNodeDisk(), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    expect(await tooltipOf('101 billing-api')).toContain('3 commits behind main');
    const tree = sandbox.worktree('ACME-100', 'ACME-101', 'billing-api');
    await sandbox.git(tree, 'commit', '--quiet', '-m', 'Add the late fee');
    // The window getting the focus back reads every worktree again.
    host.setWindowFocused(false);
    host.setWindowFocused(true);
    await vi.waitFor(async () => expect(await tooltipOf('101 billing-api')).toContain('3 commits behind main, no conflicts expected'), { timeout: 30_000, interval: 100 });
    const lines = await tooltipOf('101 billing-api');
    expect(lines.slice(lines.indexOf('3 commits behind main, no conflicts expected'))).toEqual(['3 commits behind main, no conflicts expected', '1 commit not pushed']);
  });
});
