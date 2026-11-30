import * as vscode from 'vscode';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../../package.json';
import { findRow, readView, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { createMemoryGit } from '../../sim/ports/memory-git.ts';
import { host } from '../../sim/vscode/host.ts';
import type { DiskPort, GitPort, WorktreeStatus } from '../core/ports.ts';
import { start } from './start.ts';

const VIEW = 'ticketree.stories';
const ACME_101 = '/workspace/z-tickets/ACME-100/ACME-101/billing-api';
const ACME_202 = '/workspace/z-tickets/ACME-200/ACME-202/shared-types';

type Read = Extract<WorktreeStatus, { kind: 'read' }>;

function read(changes: Partial<Read> = {}): WorktreeStatus {
  return {
    kind: 'read',
    branch: { kind: 'branch', name: 'ACME-101-late-fee' },
    defaultBranch: 'main',
    behindDefault: 0,
    behindRemote: 0,
    unpushed: 0,
    localOnly: false,
    localChanges: 0,
    shallow: false,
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
  start(host.createContext(), { disk, git });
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

  it('shows ↓3 ●2 on ACME-101, ↓5 ↑2 on ACME-201 and ⇣4 from remote on ACME-202, and nothing on ACME-102, which has no worktree but says so', async () => {
    open(createExampleGit('/workspace'));
    await settle();
    expect((await subtask('101 billing-api'))?.description).toBe('↓3 ●2');
    expect((await subtask('201 web-app'))?.description).toBe('↓5 ↑2');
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
    open(gitWith({ [ACME_101]: read({ unpushed: 2, localChanges: 1 }) }));
    await settle();
    expect(await subtask('101 billing-api')).toMatchObject({ description: '↑2 ●1', labelColor: '' });
  });

  it('gives the tooltip of ACME-101 the lines 3 commits behind main and 2 files with local changes, in that order, after the status', async () => {
    open(createExampleGit('/workspace'));
    await settle();
    expect((await subtask('101 billing-api'))?.tooltip.split('\n')).toEqual([
      'ACME-101 [billing-api] Calculate late fees',
      'In Progress, as of 2026-11-20',
      '3 commits behind main',
      '2 files with local changes',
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

      waiting.resolve(read({ behindDefault: 3, localChanges: 2 }));
      await settle();
      expect(await subtask('101 billing-api')).toMatchObject({ description: '↓3 ●2', labelColor: 'list.warningForeground', icon: 'repo' });
    });

    it('keeps the value it had while a new reading comes, with no loading icon, and shows the new one when it arrives', async () => {
      let answer: () => Promise<WorktreeStatus> = () => Promise.resolve(read({ behindDefault: 3, localChanges: 2 }));
      open(gitWith({ [ACME_101]: () => answer() }));
      await settle();
      expect((await subtask('101 billing-api'))?.description).toBe('↓3 ●2');

      const waiting = deferred<WorktreeStatus>();
      answer = () => waiting.promise;
      host.setWindowFocused(true);
      await settle();
      expect(await subtask('101 billing-api')).toMatchObject({ description: '↓3 ●2', labelColor: 'list.warningForeground', icon: 'repo' });

      waiting.resolve(read({ behindDefault: 3, localChanges: 3 }));
      await settle();
      expect((await subtask('101 billing-api'))?.description).toBe('↓3 ●3');
    });

    it('takes the indicators off a row whose worktree left the Stories folder, and reads it as a first reading when it is back', async () => {
      const files: Record<string, string> = { '/workspace/z-tickets/ACME-100/ACME-101/notes.md': '', '/workspace/z-tickets/ACME-100/ACME-101/billing-api/x': '' };
      const disk: DiskPort = { ...createMemoryDisk({}), list: (path) => createMemoryDisk(files).list(path), isDirectory: (path) => createMemoryDisk(files).isDirectory(path), readText: (path) => createMemoryDisk(files).readText(path), tryReadText: (path) => createMemoryDisk(files).tryReadText(path) };
      let answer: () => Promise<WorktreeStatus> = () => Promise.resolve(read({ localChanges: 1 }));
      const worktrees = { [ACME_101]: { kind: 'branch', name: 'ACME-101-late-fee' } } as const;
      open(gitWith({ [ACME_101]: () => answer() }, createMemoryGit(worktrees)), disk);
      await settle();
      expect((await subtask('101 billing-api'))?.description).toBe('●1');

      delete files['/workspace/z-tickets/ACME-100/ACME-101/billing-api/x'];
      host.setWindowFocused(true);
      await settle();
      expect(await subtask('101')).toMatchObject({ description: 'no worktree' });

      const waiting = deferred<WorktreeStatus>();
      answer = () => waiting.promise;
      files['/workspace/z-tickets/ACME-100/ACME-101/billing-api/x'] = '';
      host.setWindowFocused(true);
      await settle();
      expect((await subtask('101 billing-api'))?.description).toBe('');
      waiting.resolve(read({ localChanges: 4 }));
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
          return read({ localChanges: 1 });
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
      expect(view.rows[0]?.children.map((row) => row.description)).toEqual(Array(10).fill('●1'));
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
      host.setWindowFocused(true);
      await settle();
      expect(calls).toBe(1);

      // The newer reading answers first in time, as it is asked after the old one is done; the old one cannot win over it.
      first.resolve(read({ localChanges: 1 }));
      await settle();
      second.resolve(read({ localChanges: 2 }));
      await settle();
      expect(most).toBe(1);
      expect((await subtask('101 billing-api'))?.description).toBe('●2');
    });
  });

  describe('the decoration of the label', () => {
    /** The addresses a decoration provider said changed, however it said them: one address or a list. */
    const askedAbout = (changes: unknown[]): string[] => changes.flatMap((change): unknown[] => (Array.isArray(change) ? (change as unknown[]) : [change])).map(String);

    it('decorates the address of a row with the attention color, and no address of a row with no color or of no row', async () => {
      open(createExampleGit('/workspace'));
      await settle();
      await readView(VIEW, manifest);
      const token = { isCancellationRequested: false, onCancellationRequested: () => ({ dispose: () => undefined }) } as unknown as vscode.CancellationToken;
      const decorated = async (path: string): Promise<number> => {
        const decorations = await Promise.all(host.decorationProviders.map(async (provider) => provider.provideFileDecoration(vscode.Uri.from({ scheme: 'ticketree', path }), token)));
        return decorations.filter((decoration) => decoration !== undefined).length;
      };
      expect(await decorated('/subtask:ACME-100/ACME-101')).toBe(1);
      expect(await decorated('/subtask:ACME-100/ACME-102')).toBe(0);
      expect(await decorated('/subtask:ACME-100/missing')).toBe(0);
    });

    it('says the address of a row changed color when its reading arrives, and says nothing about a row whose color stayed the same', async () => {
      let answer = read({ unpushed: 1 });
      open(gitWith({ [ACME_101]: () => Promise.resolve(answer), [ACME_202]: read({ behindRemote: 4 }) }));
      await settle();
      const changed: unknown[] = [];
      for (const provider of host.decorationProviders) provider.onDidChangeFileDecorations?.((change) => changed.push(change));

      answer = read({ behindDefault: 1 });
      host.setWindowFocused(true);
      await settle();

      const asked = askedAbout(changed);
      expect(asked).toContain(vscode.Uri.from({ scheme: 'ticketree', path: '/subtask:ACME-100/ACME-101' }).toString());
      expect(asked).not.toContain(vscode.Uri.from({ scheme: 'ticketree', path: '/subtask:ACME-200/ACME-202' }).toString());
    });
  });

  describe('the cases that the sandbox does not have', () => {
    it('shows ●1 shallow on the row of a shallow clone, with the label in the attention color and the shallow line in the tooltip', async () => {
      open(gitWith({ [ACME_101]: read({ shallow: true, behindDefault: 3, unpushed: 2, localOnly: true, localChanges: 1 }) }));
      await settle();
      const row = await subtask('101 billing-api');
      expect(row).toMatchObject({ description: '●1 shallow', labelColor: 'list.warningForeground' });
      expect(row?.tooltip.split('\n').slice(2)).toEqual(['1 file with local changes', 'Shallow clone: behind counts unavailable']);
    });

    it('shows local only with no ↑ and no color on the row of a branch that was never pushed', async () => {
      open(gitWith({ [ACME_101]: read({ localOnly: true, unpushed: 2 }) }));
      await settle();
      expect(await subtask('101 billing-api')).toMatchObject({ description: 'local only', labelColor: '' });
    });

    it('says behind master on the tooltip of a repo whose default is master', async () => {
      open(gitWith({ [ACME_101]: read({ defaultBranch: 'master', behindDefault: 2 }) }));
      await settle();
      expect((await subtask('101 billing-api'))?.tooltip.split('\n')).toContain('2 commits behind master');
    });

    it('shows no ↓, no color for it, and the unknown default line in the tooltip, for a repo with no known default', async () => {
      open(gitWith({ [ACME_101]: read({ defaultBranch: undefined, unpushed: 1 }) }));
      await settle();
      const row = await subtask('101 billing-api');
      expect(row).toMatchObject({ description: '↑1', labelColor: '' });
      expect(row?.tooltip.split('\n').slice(2)).toEqual(['Default branch unknown: behind count unavailable', '1 commit not pushed']);
    });

    it('shows ↓, ↑ and ● on a detached HEAD, and the warning about the detached HEAD goes on', async () => {
      open(gitWith({ [ACME_101]: read({ branch: { kind: 'detachedHead' }, behindDefault: 3, behindRemote: 4, localOnly: true, unpushed: 1, localChanges: 2 }) }));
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
      expect((await subtask('201 web-app'))?.description).toBe('↓5 ↑2');
      expect((await subtask('202 shared-types'))?.description).toBe('⇣4 from remote');
      expect(host.outputLines('Ticketree').filter((line) => line.includes('fatal:'))).toHaveLength(1);
    });

    it('takes the indicators and the color off a row that had them when the reading starts to fail', async () => {
      let answer: WorktreeStatus = read({ behindDefault: 3, localChanges: 2 });
      open(gitWith({ [ACME_101]: () => Promise.resolve(answer) }));
      await settle();
      expect(await subtask('101 billing-api')).toMatchObject({ description: '↓3 ●2', labelColor: 'list.warningForeground' });

      answer = broken;
      host.setWindowFocused(true);
      await settle();
      expect(await subtask('101 billing-api')).toMatchObject({ description: '', labelColor: '' });
    });

    it('writes the line again at each reading while the failure lasts, and stops when the reading works', async () => {
      let answer: WorktreeStatus = broken;
      open(gitWith({ [ACME_101]: () => Promise.resolve(answer) }));
      await settle();
      host.setWindowFocused(true);
      await settle();
      const lines = (): string[] => host.outputLines('Ticketree').filter((line) => line === `${ACME_101}: fatal: index file smaller than expected`);
      expect(lines()).toHaveLength(2);

      answer = read({ behindDefault: 3 });
      host.setWindowFocused(true);
      await settle();
      expect(lines()).toHaveLength(2);
      expect(await subtask('101 billing-api')).toMatchObject({ description: '↓3' });
      expect(host.messages).toEqual([]);
    });
  });
});
