import * as vscode from 'vscode';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../../package.json';
import { findRow, readView, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { changedFiles } from '../../sim/ports/changed-files.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { createMemoryGit } from '../../sim/ports/memory-git.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { askDecorations, listenToChangedAddresses } from '../../sim/vscode/decorations.ts';
import { host } from '../../sim/vscode/host.ts';
import type { DiskPort, GitPort, WorktreeStatus } from '../core/ports.ts';
import { start } from './start.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';

const VIEW = 'ticketree.stories';
const ACME_101 = '/workspace/z-tickets/ACME-100/ACME-101/billing-api';
const ACME_202 = '/workspace/z-tickets/ACME-200/ACME-202/shared-types';

type Read = Extract<WorktreeStatus, { kind: 'read' }>;

function read(changes: Partial<Read> = {}): WorktreeStatus {
  return {
    kind: 'read',
    branch: { kind: 'branch', name: 'ACME-101-late-fee' },
    defaultBranch: 'main',
    commit: '5e1a9c3b7d2f4a6c8e0b1d3f5a7c9e2b4d6f8a01',
    defaultCommit: '6f2b0d4c8e3a5b7d9f1c2e4a6b8d0f3c5e7a9b12',
    behindDefault: 0,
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
  };
}

/** The git of the example, with what it says about some worktrees changed, and what each reading was asked, waiting for the test if it wants. */
function gitWith(statuses: Record<string, WorktreeStatus | (() => Promise<WorktreeStatus>)>, base: GitPort = createExampleGit('/workspace')): GitPort {
  return {
    ...base,
    readWorktreeStatus(path) {
      const given = statuses[path];
      if (given === undefined) return base.readWorktreeStatus(path);
      return typeof given === 'function' ? given() : Promise.resolve(given);
    },
  };
}

function open(git: GitPort, disk: DiskPort = createExampleDisk('/workspace')): void {
  host.setWorkspaceFolders(['/workspace']);
  start(host.createContext(), { disk, git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
}

/** Lets what is waiting on the timers and on the promises run, as the window does between two things the user does. Needs fake timers. */
async function settle(): Promise<void> {
  await vi.advanceTimersByTimeAsync(10_000);
}

async function subtask(label: string): Promise<RowSnapshot | undefined> {
  return findRow((await readView(VIEW, manifest)).rows, label);
}

/** A reading that waits for the test to give its result. */
function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe('the indicators on the rows of the Sub-tasks', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows ↓3 ●2 on ACME-101, ↓5 · conflict in 2 files ↑2 on ACME-201 and ⇣4 from remote on ACME-202, and nothing on ACME-102, which has no worktree but says so', async () => {
    open(createExampleGit('/workspace'));
    await settle();
    expect((await subtask('101 billing-api'))?.description).toBe('↓3 ●2');
    expect((await subtask('201 web-app'))?.description).toBe('↓5 · conflict in 2 files ↑2');
    expect((await subtask('202 shared-types'))?.description).toBe('⇣4 from remote');
    expect((await subtask('102 web-app'))?.description).toBe('no worktree');
  });

  it('shows no mark on a worktree that is level with everything', async () => {
    open(gitWith({ [ACME_101]: read() }));
    await settle();
    expect(await subtask('101 billing-api')).toMatchObject({ description: '', labelColor: '' });
  });

  it('puts the attention color on the label of ACME-101 and of ACME-202, which are behind, and on no other label', async () => {
    open(createExampleGit('/workspace'));
    await settle();
    const view = await readView(VIEW, manifest);
    expect(findRow(view.rows, '101 billing-api')?.labelColor).toBe('list.warningForeground');
    expect(findRow(view.rows, '202 shared-types')?.labelColor).toBe('list.warningForeground');
    expect(findRow(view.rows, '102 web-app')?.labelColor).toBe('');
    expect(findRow(view.rows, '100 Late fees on invoices')?.labelColor).toBe('');
    expect(findRow(view.rows, 'ACME-101-late-fee')?.labelColor).toBe('');
  });

  it('puts no color on the label of a row that only has ↑2 ●1', async () => {
    open(gitWith({ [ACME_101]: read({ unpushed: 2, localChanges: changedFiles(1) }) }));
    await settle();
    expect(await subtask('101 billing-api')).toMatchObject({ description: '↑2 ●1', labelColor: '' });
  });

  it('gives the tooltip of ACME-101 the lines 3 commits behind main and 2 files with local changes, in that order, after the status, and then why the Update does not apply', async () => {
    open(createExampleGit('/workspace'));
    await settle();
    expect((await subtask('101 billing-api'))?.tooltip.split('\n')).toEqual([
      'ACME-101 [billing-api] Calculate late fees',
      'In Progress, as of 2026-11-20',
      '3 commits behind main',
      '2 files with local changes',
      'Update unavailable: local changes',
    ]);
  });

  describe('while the reading comes', () => {
    it('shows the row with no indicators, no color and the tooltip as it was, until the first reading arrives, and with no loading icon', async () => {
      const waiting = deferred<WorktreeStatus>();
      open(gitWith({ [ACME_101]: () => waiting.promise }));
      await settle();
      expect(await subtask('101 billing-api')).toMatchObject({
        description: '',
        labelColor: '',
        icon: 'repo',
        tooltip: 'ACME-101 [billing-api] Calculate late fees\nIn Progress, as of 2026-11-20',
      });

      waiting.resolve(read({ behindDefault: 3, localChanges: changedFiles(2) }));
      await settle();
      expect(await subtask('101 billing-api')).toMatchObject({ description: '↓3 ●2', labelColor: 'list.warningForeground', icon: 'repo' });
    });

    it('keeps the value it had while a new reading comes, with no loading icon, and shows the new one when it arrives', async () => {
      let answer: () => Promise<WorktreeStatus> = () => Promise.resolve(read({ behindDefault: 3, localChanges: changedFiles(2) }));
      open(gitWith({ [ACME_101]: () => answer() }));
      await settle();
      expect((await subtask('101 billing-api'))?.description).toBe('↓3 ●2');

      const waiting = deferred<WorktreeStatus>();
      answer = () => waiting.promise;
      host.setWindowFocused(false);
      host.setWindowFocused(true);
      await settle();
      expect(await subtask('101 billing-api')).toMatchObject({ description: '↓3 ●2', labelColor: 'list.warningForeground', icon: 'repo' });

      waiting.resolve(read({ behindDefault: 3, localChanges: changedFiles(3) }));
      await settle();
      expect((await subtask('101 billing-api'))?.description).toBe('↓3 ●3');
    });

    it('takes the indicators off a row whose worktree left the Stories folder, and reads it as a first reading when it is back', async () => {
      const files: Record<string, string> = { '/workspace/z-tickets/ACME-100/ACME-101/notes.md': '', '/workspace/z-tickets/ACME-100/ACME-101/billing-api/x': '' };
      const disk: DiskPort = { ...createMemoryDisk({}), list: (path) => createMemoryDisk(files).list(path), isDirectory: (path) => createMemoryDisk(files).isDirectory(path), readText: (path) => createMemoryDisk(files).readText(path), tryReadText: (path) => createMemoryDisk(files).tryReadText(path) };
      let answer: () => Promise<WorktreeStatus> = () => Promise.resolve(read({ localChanges: changedFiles(1) }));
      const worktrees = { [ACME_101]: { kind: 'branch', name: 'ACME-101-late-fee' } } as const;
      open(gitWith({ [ACME_101]: () => answer() }, createMemoryGit(worktrees)), disk);
      await settle();
      expect((await subtask('101 billing-api'))?.description).toBe('●1');

      delete files['/workspace/z-tickets/ACME-100/ACME-101/billing-api/x'];
      host.setWindowFocused(false);
      host.setWindowFocused(true);
      await settle();
      expect(await subtask('101')).toMatchObject({ description: 'no worktree' });

      const waiting = deferred<WorktreeStatus>();
      answer = () => waiting.promise;
      files['/workspace/z-tickets/ACME-100/ACME-101/billing-api/x'] = '';
      host.setWindowFocused(false);
      host.setWindowFocused(true);
      await settle();
      expect((await subtask('101 billing-api'))?.description).toBe('');
      waiting.resolve(read({ localChanges: changedFiles(4) }));
      await settle();
      expect((await subtask('101 billing-api'))?.description).toBe('●4');
    });
  });

  describe('reading all the worktrees', () => {
    /** A Stories folder with this many Sub-tasks that each have a worktree, and a git that holds each reading until the test lets it go. */
    function manyWorktrees(count: number): { git: GitPort; disk: DiskPort; started: string[]; running: () => number; most: () => number; finish: (path: string) => void } {
      const files: Record<string, string> = {};
      const worktrees: Record<string, { kind: 'branch'; name: string }> = {};
      for (let n = 1; n <= count; n++) {
        const path = `/workspace/z-tickets/ACME-100/ACME-1${String(n).padStart(2, '0')}/billing-api`;
        files[`${path}/x`] = '';
        worktrees[path] = { kind: 'branch', name: `ACME-1${String(n).padStart(2, '0')}-work` };
      }
      const waiting = new Map<string, () => void>();
      const started: string[] = [];
      let running = 0;
      let most = 0;
      const base = createMemoryGit(worktrees);
      const git: GitPort = {
        ...base,
        readWorktreeStatus: async (path) => {
          started.push(path);
          running++;
          most = Math.max(most, running);
          await new Promise<void>((resolve) => waiting.set(path, resolve));
          running--;
          return read({ localChanges: changedFiles(1) });
        },
      };
      return { git, disk: createMemoryDisk(files), started, running: () => running, most: () => most, finish: (path) => waiting.get(path)?.() };
    }

    it('has no more than 4 readings going at the same time when it reads 10 worktrees, and reads them all', async () => {
      const many = manyWorktrees(10);
      open(many.git, many.disk);
      await settle();
      expect(many.running()).toBe(4);

      // The slots free one at a time; another worktree takes each, until none is left.
      for (let round = 0; round < 40 && (many.running() > 0 || many.started.length < 10); round++) {
        for (const path of many.started) many.finish(path);
        await settle();
        expect(many.running()).toBeLessThanOrEqual(4);
      }
      expect(many.started).toHaveLength(10);
      expect(many.most()).toBe(4);
      const view = await readView(VIEW, manifest);
      expect(view.rows[0]?.children.map((row) => row.description)).toEqual(['not set', ...Array<string>(10).fill('●1')]);
    });

    it('never has two readings of the same worktree at the same time, and shows the newest reading when the window gets the focus back twice', async () => {
      const first = deferred<WorktreeStatus>();
      const second = deferred<WorktreeStatus>();
      let calls = 0;
      let running = 0;
      let most = 0;
      const answers = [first, second];
      open(
        gitWith({
          [ACME_101]: async () => {
            const answer = answers[calls++] ?? deferred<WorktreeStatus>();
            running++;
            most = Math.max(most, running);
            const status = await answer.promise;
            running--;
            return status;
          },
        }),
      );
      await settle();
      host.setWindowFocused(false);
      host.setWindowFocused(true);
      await settle();
      expect(calls).toBe(1);

      // The newer reading answers first in time, as it is asked after the old one is done; the old one cannot win over it.
      first.resolve(read({ localChanges: changedFiles(1) }));
      await settle();
      second.resolve(read({ localChanges: changedFiles(2) }));
      await settle();
      expect(most).toBe(1);
      expect((await subtask('101 billing-api'))?.description).toBe('●2');
    });
  });

  describe('the decoration of the label', () => {
    it('decorates the address of a row with the attention color, and no address of a row with no color or of no row', async () => {
      open(createExampleGit('/workspace'));
      await settle();
      await readView(VIEW, manifest);
      const decorated = async (path: string): Promise<number> => (await askDecorations(vscode.Uri.from({ scheme: 'ticketree', path }))).filter((decoration) => decoration !== undefined).length;
      expect(await decorated('/subtask:ACME-100/ACME-101')).toBe(1);
      expect(await decorated('/subtask:ACME-100/ACME-102')).toBe(0);
      expect(await decorated('/subtask:ACME-100/missing')).toBe(0);
    });

    it('says the address of a row changed color when its reading arrives, and says nothing about a row whose color stayed the same', async () => {
      let answer = read({ unpushed: 1 });
      open(gitWith({ [ACME_101]: () => Promise.resolve(answer), [ACME_202]: read({ behindRemote: 4 }) }));
      await settle();
      const asked = listenToChangedAddresses();

      answer = read({ behindDefault: 1 });
      host.setWindowFocused(false);
      host.setWindowFocused(true);
      await settle();

      expect(asked).toContain(vscode.Uri.from({ scheme: 'ticketree', path: '/subtask:ACME-100/ACME-101' }).toString());
      expect(asked).not.toContain(vscode.Uri.from({ scheme: 'ticketree', path: '/subtask:ACME-200/ACME-202' }).toString());
    });
  });

  describe('the cases that the sandbox does not have', () => {
    it('shows ●1 shallow on the row of a shallow clone, with the label in the attention color, and the shallow line and why the Update does not apply in the tooltip', async () => {
      open(gitWith({ [ACME_101]: read({ shallow: true, behindDefault: 3, unpushed: 2, localOnly: true, localChanges: changedFiles(1) }) }));
      await settle();
      const row = await subtask('101 billing-api');
      expect(row).toMatchObject({ description: '●1 shallow', labelColor: 'list.warningForeground' });
      expect(row?.tooltip.split('\n').slice(2)).toEqual(['1 file with local changes', 'Shallow clone: behind counts unavailable', 'Update unavailable: shallow clone']);
    });

    it('shows ↓3 ●2 hooks missing on the row of ACME-101 without its hooks installed, with the label in the attention color and the hooks line last of the indicators in the tooltip', async () => {
      open(gitWith({ [ACME_101]: read({ behindDefault: 3, localChanges: changedFiles(2), huskyCommitted: true, huskyGenerated: false, hooksPath: '.husky/_', lockfiles: ['yarn.lock'] }) }));
      await settle();
      const row = await subtask('101 billing-api');
      expect(row).toMatchObject({ description: '↓3 ●2 hooks missing', labelColor: 'list.warningForeground' });
      expect(row?.tooltip.split('\n').slice(2)).toEqual(['3 commits behind main', '2 files with local changes', 'Commit hooks are not installed in this worktree', 'Update unavailable: local changes']);
    });

    it('shows local only with no ↑ and no color on the row of a branch that was never pushed', async () => {
      open(gitWith({ [ACME_101]: read({ localOnly: true, unpushed: 2 }) }));
      await settle();
      expect(await subtask('101 billing-api')).toMatchObject({ description: 'local only', labelColor: '' });
    });

    it('says behind master on the tooltip of a repo whose default is master', async () => {
      open(gitWith({ [ACME_101]: read({ defaultBranch: 'master', behindDefault: 2 }) }));
      await settle();
      expect((await subtask('101 billing-api'))?.tooltip.split('\n')).toContain('2 commits behind master, no conflicts expected');
    });

    it('shows no ↓, no color for it, and the unknown default line in the tooltip, for a repo with no known default', async () => {
      open(gitWith({ [ACME_101]: read({ defaultBranch: undefined, unpushed: 1 }) }));
      await settle();
      const row = await subtask('101 billing-api');
      expect(row).toMatchObject({ description: '↑1', labelColor: '' });
      expect(row?.tooltip.split('\n').slice(2)).toEqual(['Default branch unknown: behind count unavailable', '1 commit not pushed']);
    });

    it('keeps the unknown default line in the tooltip of a row with a merge in progress, after the merge and its files, with the description and the color of the merge', async () => {
      const conflicted = (path: string) => ({ path, oldPath: undefined, code: 'UU' });
      open(gitWith({ [ACME_101]: read({ defaultBranch: undefined, merging: true, unpushed: 1, localChanges: [conflicted('src/filters.ts'), conflicted('src/list.ts')] }) }));
      await settle();
      const row = await subtask('101 billing-api');
      expect(row).toMatchObject({ description: 'merging · conflict in 2 files ↑1', labelColor: 'list.errorForeground' });
      expect(row?.tooltip.split('\n').slice(2)).toEqual([
        'Update in progress: 2 files in conflict',
        'src/filters.ts',
        'src/list.ts',
        'Default branch unknown: behind count unavailable',
        '1 commit not pushed',
      ]);
    });

    it('shows ↓, ↑ and ● on a detached HEAD, and the warning about the detached HEAD goes on', async () => {
      open(gitWith({ [ACME_101]: read({ branch: { kind: 'detachedHead' }, behindDefault: 3, behindRemote: 4, localOnly: true, unpushed: 1, localChanges: changedFiles(2) }) }));
      await settle();
      expect(await subtask('101 billing-api')).toMatchObject({ description: '↓3 ↑1 ●2', labelColor: 'list.warningForeground' });
    });
  });

  describe('a reading that failed', () => {
    const broken: WorktreeStatus = { kind: 'failed', detail: 'fatal: index file smaller than expected' };

    it('shows the row with no indicators and writes the path of the worktree and the first line of the error to the output channel, with no notice', async () => {
      open(gitWith({ [ACME_101]: broken }));
      await settle();
      expect(await subtask('101 billing-api')).toMatchObject({ description: '', labelColor: '' });
      expect(host.outputLines('Ticketree')).toContain(`${ACME_101}: fatal: index file smaller than expected`);
      expect(host.messages).toEqual([]);
    });

    it('leaves the tooltip with no line of indicators, and the other worktrees with theirs', async () => {
      open(gitWith({ [ACME_101]: broken }));
      await settle();
      expect((await subtask('101 billing-api'))?.tooltip.split('\n')).toEqual(['ACME-101 [billing-api] Calculate late fees', 'In Progress, as of 2026-11-20']);
      expect((await subtask('201 web-app'))?.description).toBe('↓5 · conflict in 2 files ↑2');
      expect((await subtask('202 shared-types'))?.description).toBe('⇣4 from remote');
      expect(host.outputLines('Ticketree').filter((line) => line.includes('fatal:'))).toHaveLength(1);
    });

    it('takes the indicators and the color off a row that had them when the reading starts to fail', async () => {
      let answer: WorktreeStatus = read({ behindDefault: 3, localChanges: changedFiles(2) });
      open(gitWith({ [ACME_101]: () => Promise.resolve(answer) }));
      await settle();
      expect(await subtask('101 billing-api')).toMatchObject({ description: '↓3 ●2', labelColor: 'list.warningForeground' });

      answer = broken;
      host.setWindowFocused(false);
      host.setWindowFocused(true);
      await settle();
      expect(await subtask('101 billing-api')).toMatchObject({ description: '', labelColor: '' });
    });

    it('writes the line again at each reading while the failure lasts, and stops when the reading works', async () => {
      let answer: WorktreeStatus = broken;
      open(gitWith({ [ACME_101]: () => Promise.resolve(answer) }));
      await settle();
      host.setWindowFocused(false);
      host.setWindowFocused(true);
      await settle();
      const lines = (): string[] => host.outputLines('Ticketree').filter((line) => line === `${ACME_101}: fatal: index file smaller than expected`);
      expect(lines()).toHaveLength(2);

      answer = read({ behindDefault: 3 });
      host.setWindowFocused(false);
      host.setWindowFocused(true);
      await settle();
      expect(lines()).toHaveLength(2);
      expect(await subtask('101 billing-api')).toMatchObject({ description: '↓3 · no conflicts' });
      expect(host.messages).toEqual([]);
    });
  });

  describe('keeping up to date by itself', () => {
    const ACME_201 = '/workspace/z-tickets/ACME-200/ACME-201/web-app';
    const BILLING_GIT = '/workspace/billing-api/.git';
    const WEB_APP_GIT = '/workspace/web-app/.git';

    /** The example git, with the answers the test sets for each worktree, and the paths of each reading in the order they started. */
    function watched(answers: Record<string, WorktreeStatus> = {}, base: GitPort = createExampleGit('/workspace')): { git: GitPort; reads: string[]; answers: Record<string, WorktreeStatus> } {
      const reads: string[] = [];
      const git: GitPort = {
        ...base,
        readWorktreeStatus(path) {
          reads.push(path);
          return answers[path] ? Promise.resolve(answers[path]) : base.readWorktreeStatus(path);
        },
      };
      return { git, reads, answers };
    }

    /** Two Sub-tasks of the same clone of billing-api, and one of the clone of web-app, as when a Story has two Sub-tasks in one repo. */
    function sharedClone(): GitPort {
      const example = createExampleGit('/workspace');
      return {
        ...example,
        worktreeGitFolders: (path) =>
          Promise.resolve(
            path === ACME_202
              ? { kind: 'folders', gitDir: `${BILLING_GIT}/worktrees/shared-types`, commonDir: BILLING_GIT }
              : path === ACME_101
                ? { kind: 'folders', gitDir: `${BILLING_GIT}/worktrees/billing-api`, commonDir: BILLING_GIT }
                : { kind: 'folders', gitDir: `${WEB_APP_GIT}/worktrees/web-app`, commonDir: WEB_APP_GIT },
          ),
      };
    }

    /** Starts the window, reads everything once, and forgets what that read. */
    async function opened(git: GitPort, disk: DiskPort = createExampleDisk('/workspace')): Promise<void> {
      open(git, disk);
      await settle();
    }

    // The watcher of the Stories folder hears all of it, the worktrees in it too; what is counted here is the watchers of the worktrees.
    const touch = (path: string): number => {
      const storiesWatchers = path.startsWith('/workspace/z-tickets/') ? host.watcherPatterns.filter((pattern) => pattern === 'z-tickets/**').length : 0;
      return host.fireWatchers('changed', path) - storiesWatchers;
    };
    const after = async (ms: number): Promise<void> => {
      await vi.advanceTimersByTimeAsync(ms);
    };

    beforeEach(() => {
      vi.useFakeTimers();
      host.reset();
      host.loadConfigurationDefaults(manifest);
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('goes from ↓3 ●2 to ↓3 ●3 on the row of ACME-101 when a third file changes and the watcher says so, with no command', async () => {
      const seen = watched({ [ACME_101]: read({ behindDefault: 3, localChanges: changedFiles(2) }) });
      await opened(seen.git);
      expect((await subtask('101 billing-api'))?.description).toBe('↓3 ●2');

      seen.answers[ACME_101] = read({ behindDefault: 3, localChanges: changedFiles(3) });
      touch(`${ACME_101}/src/third.ts`);
      await after(1000);
      expect((await subtask('101 billing-api'))?.description).toBe('↓3 ●3');
    });

    it('adds the row of a new file under ACME-101, in its place in the order, when the watcher says it changed, with no command', async () => {
      const [first, second] = [
        { path: 'src/late-fee.test.ts', oldPath: undefined, code: 'A ' },
        { path: 'src/late-fee.ts', oldPath: undefined, code: 'M ' },
      ];
      const seen = watched({ [ACME_101]: read({ behindDefault: 3, localChanges: [first, second] }) });
      await opened(seen.git);
      const labels = async (): Promise<string[]> => (await subtask('101 billing-api'))?.children.map((row) => row.label) ?? [];
      expect(await labels()).toEqual(['ACME-101-late-fee', 'PR #220', 'Plan', 'src/late-fee.test.ts', 'src/late-fee.ts']);

      seen.answers[ACME_101] = read({ behindDefault: 3, localChanges: [first, { path: 'README.md', oldPath: undefined, code: '??' }, second] });
      touch(`${ACME_101}/README.md`);
      await after(1000);
      expect(await labels()).toEqual(['ACME-101-late-fee', 'PR #220', 'Plan', 'README.md', 'src/late-fee.test.ts', 'src/late-fee.ts']);
    });

    it('takes the rows of the files away from ACME-101 when the watcher says the last change was committed, with no command', async () => {
      const seen = watched({ [ACME_101]: read({ behindDefault: 3, localChanges: changedFiles(2) }) });
      await opened(seen.git);
      expect((await subtask('101 billing-api'))?.children.map((row) => row.contextValue)).toEqual(['branch', 'pr', 'plan', 'changedFile', 'changedFile']);

      seen.answers[ACME_101] = read({ behindDefault: 3 });
      touch(`${ACME_101}/src/file-1.ts`);
      await after(1000);
      expect((await subtask('101 billing-api'))?.children.map((row) => row.contextValue)).toEqual(['branch', 'pr', 'plan']);
    });

    it('shows the new count in the file item of the status bar, with no change of tab', async () => {
      const seen = watched({ [ACME_101]: read({ behindDefault: 3, localChanges: changedFiles(2) }) });
      host.openTab(new vscode.TabInputText(vscode.Uri.file(`${ACME_101}/src/late-fee.ts`)));
      await opened(seen.git);
      const item = (): string[] => host.statusBarItems.filter((entry) => entry.visible && Number(entry.alignment) === Number(vscode.StatusBarAlignment.Left)).map((entry) => entry.text);
      expect(item()).toEqual(['$(circle-filled) 101 · billing-api · ↓3 ●2 · PR #220 open']);

      seen.answers[ACME_101] = read({ behindDefault: 3, localChanges: changedFiles(3) });
      touch(`${ACME_101}/src/third.ts`);
      await after(1000);
      expect(item()).toEqual(['$(circle-filled) 101 · billing-api · ↓3 ●3 · PR #220 open']);
    });

    it('reads a worktree when the watcher says a file of it changed, and only that worktree', async () => {
      const seen = watched();
      await opened(seen.git);
      seen.reads.length = 0;
      touch(`${ACME_101}/src/late-fee.ts`);
      await after(1000);
      expect(seen.reads).toEqual([ACME_101]);
    });

    it('turns a burst of notices of one worktree into one reading, 1 second after the last notice', async () => {
      const seen = watched();
      await opened(seen.git);
      seen.reads.length = 0;
      touch(`${ACME_101}/src/a.ts`);
      await after(600);
      touch(`${ACME_101}/src/b.ts`);
      await after(900);
      touch(`${ACME_101}/src/c.ts`);
      await after(999);
      expect(seen.reads, '999 ms after the last notice').toEqual([]);
      await after(1);
      expect(seen.reads, '1 second after the last notice').toEqual([ACME_101]);
      await after(5000);
      expect(seen.reads).toEqual([ACME_101]);
    });

    it('does not let the burst of one worktree delay the reading of another', async () => {
      const seen = watched();
      await opened(seen.git);
      seen.reads.length = 0;
      touch(`${ACME_101}/src/a.ts`);
      await after(400);
      touch(`${ACME_201}/src/a.ts`);
      touch(`${ACME_101}/src/b.ts`);
      await after(400);
      touch(`${ACME_101}/src/c.ts`);
      await after(200);
      expect(seen.reads, '1 second after the first notice of ACME-101, which its burst delays').toEqual([]);
      await after(400);
      expect(seen.reads, '1 second after the notice of ACME-201, while ACME-101 is still being delayed').toEqual([ACME_201]);
      await after(400);
      expect(seen.reads, '1 second after the last notice of ACME-101').toEqual([ACME_201, ACME_101]);
    });

    it('reads only ACME-101 for a notice on its own git folder, which is where a commit writes the index and the log', async () => {
      const seen = watched();
      await opened(seen.git);
      seen.reads.length = 0;
      expect(touch(`${BILLING_GIT}/worktrees/billing-api/index`)).toBeGreaterThan(0);
      expect(touch(`${BILLING_GIT}/worktrees/billing-api/logs/HEAD`)).toBeGreaterThan(0);
      await after(1000);
      expect(seen.reads).toEqual([ACME_101]);
    });

    it('reads every worktree of the clone for a notice on its shared refs, and no worktree of another clone', async () => {
      const seen = watched({}, sharedClone());
      await opened(seen.git);
      seen.reads.length = 0;
      expect(touch(`${BILLING_GIT}/refs/remotes/origin/main`)).toBeGreaterThan(0);
      await after(1000);
      expect([...seen.reads].sort()).toEqual([ACME_101, ACME_202]);
      seen.reads.length = 0;
      expect(touch(`${BILLING_GIT}/packed-refs`)).toBeGreaterThan(0);
      await after(1000);
      expect([...seen.reads].sort()).toEqual([ACME_101, ACME_202]);
    });

    it('reads nothing for a notice on the objects of git, and nothing for a path outside every worktree', async () => {
      const seen = watched({}, sharedClone());
      await opened(seen.git);
      seen.reads.length = 0;
      expect(touch(`${BILLING_GIT}/objects/ab/cdef`)).toBe(0);
      expect(touch('/workspace/src/index.ts')).toBe(0);
      await after(5000);
      expect(seen.reads).toEqual([]);
    });

    it('reads again every worktree, at most 4 at the same time, when the window gets the focus back', async () => {
      const seen = watched();
      await opened(seen.git);
      seen.reads.length = 0;
      host.setWindowFocused(false);
      host.setWindowFocused(true);
      await after(10_000);
      expect([...seen.reads].sort()).toEqual([ACME_101, ACME_201, ACME_202]);
    });

    it('does not read the Stories folder again when a code file of a worktree is saved', async () => {
      const disk = createExampleDisk('/workspace');
      let listings = 0;
      await opened(watched().git, { ...disk, list: (path) => (listings++, disk.list(path)) });
      const before = listings;
      expect(before).toBeGreaterThan(0);
      touch(`${ACME_101}/src/late-fee.ts`);
      touch(`${ACME_101}/package.json`);
      await after(10_000);
      expect(listings).toBe(before);
    });

    it('reads each worktree once, and only once, for a change of the Stories folder, which is what a worktree that came or left needs', async () => {
      const seen = watched();
      await opened(seen.git);
      seen.reads.length = 0;
      host.fireWatchers('changed', '/workspace/z-tickets/ACME-100/ticket.md');
      await after(10_000);
      // The Stories folder is read once, and that reads each worktree once.
      expect([...seen.reads].sort()).toEqual([ACME_101, ACME_201, ACME_202]);
    });

    describe('while a reading goes on', () => {
      it('asks for one more reading after it, never two readings of the same worktree at the same time, and lets the old result never replace the new', async () => {
        const first = deferred<WorktreeStatus>();
        const second = deferred<WorktreeStatus>();
        const answers = [first, second];
        let calls = 0;
        let running = 0;
        let most = 0;
        await opened(
          gitWith({
            [ACME_101]: async () => {
              const answer = answers[calls++];
              if (!answer) return read({ behindDefault: 3, localChanges: changedFiles(9) });
              running++;
              most = Math.max(most, running);
              const status = await answer.promise;
              running--;
              return status;
            },
          }),
        );
        expect(calls).toBe(1);

        touch(`${ACME_101}/src/a.ts`);
        await after(1000);
        touch(`${ACME_101}/src/b.ts`);
        await after(1000);
        expect(calls, 'the notices wait for the reading that goes on').toBe(1);

        first.resolve(read({ behindDefault: 3, localChanges: changedFiles(1) }));
        await after(0);
        expect(calls, 'both notices ask for one more reading').toBe(2);
        second.resolve(read({ behindDefault: 3, localChanges: changedFiles(2) }));
        await after(10_000);
        expect(calls).toBe(2);
        expect(most).toBe(1);
        expect((await subtask('101 billing-api'))?.description).toBe('↓3 ●2');
      });

      it('shows the newest result when a notice comes while an old reading is still slow, even if the old one comes last', async () => {
        const slow = deferred<WorktreeStatus>();
        let calls = 0;
        await opened(
          gitWith({
            [ACME_101]: () => {
              calls++;
              return calls === 2 ? slow.promise : Promise.resolve(read({ behindDefault: 3, localChanges: changedFiles(calls === 1 ? 2 : 5) }));
            },
          }),
        );
        touch(`${ACME_101}/src/a.ts`);
        await after(1000);
        touch(`${ACME_101}/src/b.ts`);
        await after(1000);
        expect(calls, 'the second reading is slow and the notice waits for it').toBe(2);
        slow.resolve(read({ behindDefault: 3, localChanges: changedFiles(4) }));
        await after(10_000);
        expect(calls).toBe(3);
        expect((await subtask('101 billing-api'))?.description).toBe('↓3 ●5');
      });
    });

    describe('following the list of worktrees', () => {
      /** A Stories folder with the worktree of ACME-101, to which the test adds and takes away a file. */
      function liveFolder(): { disk: DiskPort; files: Record<string, string> } {
        const files: Record<string, string> = { '/workspace/z-tickets/ACME-100/ACME-101/notes.md': '', [`${ACME_101}/x`]: '' };
        const now = (): DiskPort => createMemoryDisk(files);
        return { files, disk: { ...now(), list: (path) => now().list(path), isDirectory: (path) => now().isDirectory(path), readText: (path) => now().readText(path), tryReadText: (path) => now().tryReadText(path) } };
      }
      const worktrees = { [ACME_101]: { kind: 'branch', name: 'ACME-101-late-fee' }, [ACME_201]: { kind: 'branch', name: 'ACME-201-work' } } as const;

      it('stops hearing a worktree that left the Stories folder, and hears one that came', async () => {
        const { disk, files } = liveFolder();
        await opened(watched({}, createMemoryGit(worktrees)).git, disk);
        expect(touch(`${ACME_101}/src/a.ts`)).toBeGreaterThan(0);
        expect(touch(`${ACME_201}/src/a.ts`)).toBe(0);

        delete files[`${ACME_101}/x`];
        files[`${ACME_201}/x`] = '';
        files['/workspace/z-tickets/ACME-200/ACME-201/notes.md'] = '';
        host.setWindowFocused(false);
        host.setWindowFocused(true);
        await settle();
        expect(touch(`${ACME_101}/src/a.ts`)).toBe(0);
        expect(touch(`${ACME_201}/src/a.ts`)).toBeGreaterThan(0);
      });
    });

    describe('when git cannot say where its folders are', () => {
      it('writes the path and the first line of the error to the output channel, and still hears the files of the worktree', async () => {
        const base = createExampleGit('/workspace');
        const seen = watched({ [ACME_101]: read({ behindDefault: 3, localChanges: changedFiles(2) }) }, { ...base, worktreeGitFolders: (path) => (path === ACME_101 ? Promise.resolve({ kind: 'failed', detail: 'fatal: broken' }) : base.worktreeGitFolders(path)) });
        await opened(seen.git);
        expect(host.outputLines('Ticketree')).toContain(`${ACME_101}: fatal: broken`);
        expect(host.messages).toEqual([]);

        seen.answers[ACME_101] = read({ behindDefault: 3, localChanges: changedFiles(3) });
        expect(touch(`${ACME_101}/src/a.ts`)).toBeGreaterThan(0);
        await after(1000);
        expect((await subtask('101 billing-api'))?.description).toBe('↓3 ●3');
        expect(touch(`${BILLING_GIT}/refs/heads/main`), 'its git folders are not known, so they are not heard').toBe(0);
      });

      describe('with the address of a remote in the error', () => {
        const ADDRESS = 'https://user:token@example.test/web-app.git';
        const LINE = `${ACME_101}: fatal: unable to access 'https://example.test/web-app.git/'`;

        function failingWith(answer: () => ReturnType<GitPort['worktreeGitFolders']>): GitPort {
          const base = createExampleGit('/workspace');
          return { ...base, worktreeGitFolders: (path) => (path === ACME_101 ? answer() : base.worktreeGitFolders(path)) };
        }

        it('writes one line with no user and no password when git throws an error of two lines', async () => {
          await opened(failingWith(() => Promise.reject(new Error(`fatal: unable to access '${ADDRESS}/'\nhint: second line`))));
          const lines = host.outputLines('Ticketree').filter((line) => line.startsWith(`${ACME_101}:`));
          expect(lines).toEqual([LINE]);
          expect(host.outputLines('Ticketree').join('\n')).not.toContain('token');
          expect(host.messages).toEqual([]);
        });

        it('writes the same line with no user and no password when git answers that it failed', async () => {
          await opened(failingWith(() => Promise.resolve({ kind: 'failed', detail: `fatal: unable to access '${ADDRESS}/'` })));
          const lines = host.outputLines('Ticketree').filter((line) => line.startsWith(`${ACME_101}:`));
          expect(lines).toEqual([LINE]);
          expect(host.outputLines('Ticketree').join('\n')).not.toContain('token');
        });
      });
    });

    describe('when git throws instead of answering, with the address of a remote in the error of two lines', () => {
      const TWO_LINES = "fatal: unable to access 'https://user:token@example.test/web-app.git/'\nhint: check the address";
      const CLEAN = "fatal: unable to access 'https://example.test/web-app.git/'";
      const throwing = (): never => {
        throw new Error(TWO_LINES);
      };
      /** A worktree that is behind the default branch with no local change, which is when the preview of a conflict is asked. */
      const behind = read({ behindDefault: 3 });

      it('writes one line with no user and no password when the first reading of the worktrees throws', async () => {
        const seen = watched({ [ACME_101]: behind });
        await opened({ ...seen.git, previewConflicts: throwing });
        const lines = host.outputLines('Ticketree').filter((line) => line.startsWith('Could not read the worktrees'));
        expect(lines).toEqual([`Could not read the worktrees: ${CLEAN}`]);
        expect(host.outputLines('Ticketree').join('\n')).not.toContain('token');
      });

      it('writes one line with no user and no password when the reading of a worktree that changed throws', async () => {
        let preview = false;
        const seen = watched({ [ACME_101]: read({ behindDefault: 3, localChanges: changedFiles(2) }) });
        await opened({ ...seen.git, previewConflicts: (...asked) => (preview ? throwing() : createExampleGit('/workspace').previewConflicts(...asked)) });
        preview = true;
        seen.answers[ACME_101] = behind;
        touch(`${ACME_101}/src/a.ts`);
        await after(1000);
        const lines = host.outputLines('Ticketree').filter((line) => line.startsWith('Could not read the worktree '));
        expect(lines).toEqual([`Could not read the worktree ${ACME_101}: ${CLEAN}`]);
        expect(host.outputLines('Ticketree').join('\n')).not.toContain('token');
      });

      it('writes one line with no user and no password when the watching of the worktrees throws', async () => {
        const base = createExampleGit('/workspace');
        await opened({ ...base, worktreeGitFolders: throwing });
        const lines = host.outputLines('Ticketree').filter((line) => line.startsWith('Could not watch the worktrees'));
        expect(lines).toEqual([`Could not watch the worktrees: ${CLEAN}`]);
        expect(host.outputLines('Ticketree').join('\n')).not.toContain('token');
      });
    });

    describe('when a reading of a worktree throws while another of the same worktree is asked', () => {
      const FAILURE = 'fatal: the preview could not be calculated';
      const NOT_READ = 'Could not read the worktree ';

      /**
       * The git of the example in which the reading of ACME-101 that comes after the window opened waits for the test, and then throws, because
       * its preview is asked and git throws instead of answering. The ones after it ask for no preview.
       */
      async function withFailingFirstReading(): Promise<{ seen: ReturnType<typeof watched>; release: () => void }> {
        const gate = deferred<void>();
        const seen = watched({ [ACME_101]: read({ behindDefault: 3, localChanges: changedFiles(2) }) });
        let holding = false;
        let holds = 0;
        await opened({
          ...seen.git,
          async readWorktreeStatus(path) {
            // What git says is what it said when the reading started, however long the reading waits.
            const said = seen.git.readWorktreeStatus(path);
            if (path === ACME_101 && holding) {
              holding = false;
              holds++;
              await gate.promise;
            }
            return said;
          },
          previewConflicts(path, pair) {
            if (path !== ACME_101) return createExampleGit('/workspace').previewConflicts(path, pair);
            throw new Error(FAILURE);
          },
        });
        expect((await subtask('101 billing-api'))?.description).toBe('↓3 ●2');
        // Behind with no local change is when the preview is asked.
        seen.answers[ACME_101] = read({ behindDefault: 3 });
        holding = true;
        touch(`${ACME_101}/src/a.ts`);
        await after(1000);
        expect(holds, 'the first reading is running, waiting for the test').toBe(1);
        return { seen, release: () => gate.resolve() };
      }

      const failures = (): string[] => host.outputLines('Ticketree').filter((line) => line.startsWith(NOT_READ));

      it('reads the second one when the first throws, and the row goes to what git said', async () => {
        const { seen, release } = await withFailingFirstReading();
        seen.answers[ACME_101] = read({ behindDefault: 3, localChanges: changedFiles(1) });
        touch(`${ACME_101}/src/b.ts`);
        await after(1000);
        release();
        await after(1000);
        expect((await subtask('101 billing-api'))?.description).toBe('↓3 ●1');
        expect(failures()).toEqual([`${NOT_READ}${ACME_101}: ${FAILURE}`]);
      });

      it('reads a third one asked after the second is done, with no other line of failure', async () => {
        const { seen, release } = await withFailingFirstReading();
        seen.answers[ACME_101] = read({ behindDefault: 3, localChanges: changedFiles(1) });
        touch(`${ACME_101}/src/b.ts`);
        await after(1000);
        release();
        await after(1000);
        seen.answers[ACME_101] = read({ behindDefault: 3, localChanges: changedFiles(3) });
        touch(`${ACME_101}/src/c.ts`);
        await after(1000);
        expect((await subtask('101 billing-api'))?.description).toBe('↓3 ●3');
        expect(failures()).toEqual([`${NOT_READ}${ACME_101}: ${FAILURE}`]);
      });
    });

    it('stops hearing everything when the extension is disposed', async () => {
      const context = host.createContext();
      host.setWorkspaceFolders(['/workspace']);
      start(context, { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
      await settle();
      expect(touch(`${ACME_101}/src/a.ts`)).toBeGreaterThan(0);
      for (const item of context.subscriptions) item.dispose();
      expect(touch(`${ACME_101}/src/a.ts`)).toBe(0);
    });
  });
});
