import { describe, expect, it } from 'vitest';
import type { MergeDefaultResult, WorktreeStatus } from './ports.ts';
import type { UpdatePoint } from './update-point.ts';
import { createUpdateQueue } from './update-queue.ts';
import type { UpdateTarget, UpdateTurnPorts } from './update.ts';

type Read = Extract<WorktreeStatus, { kind: 'read' }>;

/** The commits the worktrees of ACME-201 and ACME-101 are on before their Update, and the one of the merge the Update of ACME-101 makes. */
const BEFORE_201 = '2b9c4e7a1d3f5b8c0e2a4d6f8b1c3e5a7d9f0b21';
const BEFORE_101 = '3c0d5f8b2e4a6c9d1f3b5a7c9e0d2f4b6a8c1e32';
const MERGE_101 = '5d7f9b1c3e5a7c9e1b3d5f7a9c1e3b5d7f9a1c32';

const ACME_201: UpdateTarget = { worktree: '/workspace/z-tickets/ACME-200/ACME-201/web-app', repo: 'web-app', shortKey: '201', extra: false };
const ACME_101: UpdateTarget = { worktree: '/workspace/z-tickets/ACME-100/ACME-101/billing-api', repo: 'billing-api', shortKey: '101', extra: false };
const ACME_102: UpdateTarget = { worktree: '/workspace/z-tickets/ACME-100/ACME-102/web-app', repo: 'web-app', shortKey: '102', extra: false };

/** A worktree on its branch, 5 commits behind the default, with no merge in progress and no local change. */
function status(commit: string, changes: Partial<Read> = {}): WorktreeStatus {
  return {
    kind: 'read',
    branch: { kind: 'branch', name: 'ACME-201-invoice-filters' },
    defaultBranch: 'main',
    commit,
    defaultCommit: '7e3f5a1b2c4d6e8f0a9b1c3d5e7f2a4b6c8d0e02',
    behindDefault: 5,
    behindRemote: 0,
    unpushed: 2,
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

/** What the window would read of the worktree at the turn of the Update: the readings in order, the last one for any later reading. */
function window(...readings: WorktreeStatus[]): { ports: UpdateTurnPorts; points: (UpdatePoint | undefined)[]; reads: () => number } {
  const points: (UpdatePoint | undefined)[] = [];
  let reads = 0;
  return {
    ports: {
      read: () => Promise.resolve({ status: readings[Math.min(reads++, readings.length - 1)] as WorktreeStatus, preview: { kind: 'clean' } }),
      keepPoint: (point) => (points.push(point), Promise.resolve(true)),
    },
    points,
    reads: () => reads,
  };
}

/** A git whose merges each wait until the test ends them with the result it gives, and that tells in which folders it was asked to merge and how many merges ran at once at most. */
function heldGit(): { git: Parameters<typeof createUpdateQueue>[0]; merged: string[]; aborted: string[]; atOnce: () => number; end: (result?: MergeDefaultResult) => void } {
  const merged: string[] = [];
  const aborted: string[] = [];
  const ends: ((result: MergeDefaultResult) => void)[] = [];
  let running = 0;
  let most = 0;
  return {
    git: {
      mergeDefault: (folder) => {
        merged.push(folder);
        most = Math.max(most, ++running);
        return new Promise((resolve) => ends.push((result) => (running--, resolve(result))));
      },
      abortMerge: (folder) => (aborted.push(folder), Promise.resolve({ kind: 'aborted' })),
    },
    merged,
    aborted,
    atOnce: () => most,
    end: (result = { kind: 'merged' }) => ends.shift()?.(result),
  };
}

/** Lets the promises that are due run. */
const settled = async (): Promise<void> => {
  for (let tries = 0; tries < 10; tries++) await Promise.resolve();
};

const CONFLICT: MergeDefaultResult = { kind: 'failed', output: 'CONFLICT (content): Merge conflict in src/invoices/list.tsx', merging: true, conflicted: true };
const MODIFIED = [{ path: 'src/invoices/list.tsx', oldPath: undefined, code: ' M' }];

describe('the queue of the Updates of the window', () => {
  it('merges the default into the worktree it is asked for, keeps its Update point before the merge and its commit after, and gives nothing when it worked', async () => {
    const held = heldGit();
    const mine = window(status(BEFORE_101), status(MERGE_101, { behindDefault: 0 }));
    const request = createUpdateQueue(held.git).request(ACME_101, mine.ports);
    await settled();
    expect(held.merged).toEqual([ACME_101.worktree]);
    held.end();
    expect(await request).toBeUndefined();
    expect(mine.points).toEqual([
      { branch: 'ACME-201-invoice-filters', before: BEFORE_101, merge: undefined },
      { branch: 'ACME-201-invoice-filters', before: BEFORE_101, merge: MERGE_101 },
    ]);
  });

  it('runs one Update at a time, in the order they were asked for: the Update of ACME-101, asked while the one of ACME-201 runs, starts only when that one is over', async () => {
    const held = heldGit();
    const queue = createUpdateQueue(held.git);
    const first = queue.request(ACME_201, window(status(BEFORE_201)).ports);
    const second = queue.request(ACME_101, window(status(BEFORE_101)).ports);
    await settled();
    expect(held.merged).toEqual([ACME_201.worktree]);
    held.end();
    await first;
    await settled();
    expect(held.merged).toEqual([ACME_201.worktree, ACME_101.worktree]);
    held.end();
    await second;
    expect(held.atOnce()).toBe(1);
  });

  it('merges three worktrees in the order they were asked for, never two at once', async () => {
    const held = heldGit();
    const queue = createUpdateQueue(held.git);
    const requests = [ACME_102, ACME_201, ACME_101].map((target) => queue.request(target, window(status(BEFORE_101)).ports));
    for (let ended = 0; ended < 3; ended++) {
      await settled();
      held.end();
    }
    await Promise.all(requests);
    expect(held.merged).toEqual([ACME_102.worktree, ACME_201.worktree, ACME_101.worktree]);
    expect(held.atOnce()).toBe(1);
  });

  it('reads the worktree again when its turn comes, and not when it is asked for', async () => {
    const held = heldGit();
    const queue = createUpdateQueue(held.git);
    const first = queue.request(ACME_201, window(status(BEFORE_201)).ports);
    const second = window(status(BEFORE_101));
    const request = queue.request(ACME_101, second.ports);
    await settled();
    expect(second.reads()).toBe(0);
    held.end();
    await first;
    await settled();
    expect(second.reads()).toBe(1);
    held.end();
    await request;
  });

  it('updates the second worktree even when the first stops in conflict, and leaves the merge of the first in progress, with its point waiting for the Finish', async () => {
    const held = heldGit();
    const queue = createUpdateQueue(held.git);
    const conflicted = window(status(BEFORE_201), status(BEFORE_201, { merging: true }));
    const clean = window(status(BEFORE_101), status(MERGE_101, { behindDefault: 0 }));
    const first = queue.request(ACME_201, conflicted.ports);
    const second = queue.request(ACME_101, clean.ports);
    await settled();
    held.end(CONFLICT);
    expect(await first).toBeUndefined();
    await settled();
    held.end();
    expect(await second).toBeUndefined();
    expect(held.merged).toEqual([ACME_201.worktree, ACME_101.worktree]);
    expect(held.aborted).toEqual([]);
    expect(conflicted.points).toEqual([{ branch: 'ACME-201-invoice-filters', before: BEFORE_201, merge: undefined }]);
    expect(clean.points.at(-1)).toMatchObject({ before: BEFORE_101, merge: MERGE_101 });
  });

  it('gives the error notice of the Update that failed, with no merge left, and goes on to the next one', async () => {
    const held = heldGit();
    const queue = createUpdateQueue(held.git);
    const failed = window(status(BEFORE_201), status(BEFORE_201));
    const first = queue.request(ACME_201, failed.ports);
    const second = queue.request(ACME_101, window(status(BEFORE_101)).ports);
    await settled();
    held.end({ kind: 'failed', output: 'error: Your local changes would be overwritten by merge.', merging: false, conflicted: false });
    expect(await first).toEqual({
      text: 'Update failed in web-app (201). error: Your local changes would be overwritten by merge.',
      button: 'Show output',
      outputLine: `${ACME_201.worktree}: error: Your local changes would be overwritten by merge.`,
      moreOutputLines: ['error: Your local changes would be overwritten by merge.'],
    });
    expect(failed.points.at(-1)).toBeUndefined();
    await settled();
    expect(held.merged).toEqual([ACME_201.worktree, ACME_101.worktree]);
    held.end();
    expect(await second).toBeUndefined();
  });

  it('undoes the merge a hook stopped, gives the error notice, and goes on to the next one', async () => {
    const held = heldGit();
    const queue = createUpdateQueue(held.git);
    const first = queue.request(ACME_201, window(status(BEFORE_201)).ports);
    const second = queue.request(ACME_101, window(status(BEFORE_101)).ports);
    await settled();
    held.end({ kind: 'failed', output: 'commit-msg: the message must start with a key', merging: true, conflicted: false });
    expect((await first)?.text).toBe('Update failed in web-app (201). commit-msg: the message must start with a key');
    expect(held.aborted).toEqual([ACME_201.worktree]);
    await settled();
    expect(held.merged).toEqual([ACME_201.worktree, ACME_101.worktree]);
    held.end();
    await second;
  });

  it('goes on to the next Update when git throws, and rejects only the request of the one that threw', async () => {
    const merged: string[] = [];
    const queue = createUpdateQueue({
      mergeDefault: (folder) => (merged.push(folder), folder === ACME_201.worktree ? Promise.reject(new Error('spawn git ENOENT')) : Promise.resolve({ kind: 'merged' })),
      abortMerge: () => Promise.resolve({ kind: 'aborted' }),
    });
    const first = queue.request(ACME_201, window(status(BEFORE_201)).ports);
    const second = queue.request(ACME_101, window(status(BEFORE_101)).ports);
    await expect(first).rejects.toThrow('spawn git ENOENT');
    expect(await second).toBeUndefined();
    expect(merged).toEqual([ACME_201.worktree, ACME_101.worktree]);
  });

  it.each<[string, Partial<Read>, string]>([
    ['local changes', { localChanges: MODIFIED }, 'local changes'],
    ['a detached HEAD', { branch: { kind: 'detachedHead' } }, 'detached HEAD'],
    ['a shallow clone', { shallow: true }, 'shallow clone'],
    ['a merge in progress', { merging: true }, 'merging'],
    ['a detached HEAD and local changes, which counts the first of them', { branch: { kind: 'detachedHead' }, localChanges: MODIFIED }, 'detached HEAD'],
    ['local changes in a shallow clone, which counts only the shallow clone, as the row has no line for the changes', { shallow: true, localChanges: MODIFIED }, 'shallow clone'],
  ])('skips the worktree that got %s before its turn, with the notice of why, changes nothing, and goes on to the next one', async (_name, changes, reason) => {
    const held = heldGit();
    const queue = createUpdateQueue(held.git);
    const skipped = window(status(BEFORE_201, changes));
    const first = queue.request(ACME_201, skipped.ports);
    const second = queue.request(ACME_101, window(status(BEFORE_101)).ports);
    expect(await first).toEqual({ text: `Update skipped in web-app (201): ${reason}.` });
    await settled();
    expect(held.merged).toEqual([ACME_101.worktree]);
    expect(skipped.points).toEqual([]);
    held.end();
    expect(await second).toBeUndefined();
  });

  it('says Update skipped in web-app (102): local changes. for the worktree of ACME-102 that got a change not committed', async () => {
    const outcome = await createUpdateQueue(heldGit().git).request(ACME_102, window(status(BEFORE_101, { localChanges: MODIFIED })).ports);
    expect(outcome).toEqual({ text: 'Update skipped in web-app (102): local changes.' });
  });

  it('skips with no notice the worktree that is no longer behind the default before its turn, and merges nothing', async () => {
    const held = heldGit();
    const queue = createUpdateQueue(held.git);
    const level = window(status(BEFORE_201, { behindDefault: 0 }));
    const first = queue.request(ACME_201, level.ports);
    const second = queue.request(ACME_101, window(status(BEFORE_101)).ports);
    expect(await first).toBeUndefined();
    await settled();
    expect(held.merged).toEqual([ACME_101.worktree]);
    expect(level.points).toEqual([]);
    held.end();
    await second;
  });

  it.each<[string, WorktreeStatus | undefined]>([
    ['failed', { kind: 'failed', detail: 'fatal: index file corrupt' }],
    ['did not arrive', undefined],
  ])('skips with the notice that it could not read the worktree, and no merge, the worktree whose reading at its turn %s', async (_name, reading) => {
    const held = heldGit();
    const mine: UpdateTurnPorts = { read: () => Promise.resolve(reading && { status: reading, preview: undefined }), keepPoint: () => Promise.resolve(true) };
    expect(await createUpdateQueue(held.git).request(ACME_201, mine)).toEqual({ text: 'Update skipped in web-app (201): could not read the worktree.' });
    expect(held.merged).toEqual([]);
  });

  it('goes on with the next Update when the first is skipped for a reading that failed', async () => {
    const held = heldGit();
    const queue = createUpdateQueue(held.git);
    const unread: UpdateTurnPorts = { read: () => Promise.resolve({ status: { kind: 'failed', detail: 'fatal: not a git repository' }, preview: undefined }), keepPoint: () => Promise.resolve(true) };
    const first = queue.request(ACME_201, unread);
    const second = queue.request(ACME_101, window(status(BEFORE_101)).ports);
    expect(await first).toEqual({ text: 'Update skipped in web-app (201): could not read the worktree.' });
    await settled();
    expect(held.merged).toEqual([ACME_101.worktree]);
    held.end();
    expect(await second).toBeUndefined();
  });

  it('skips with no notice and no merge the worktree whose reading at its turn has no default branch', async () => {
    const held = heldGit();
    const mine = window(status(BEFORE_201, { defaultBranch: undefined }));
    expect(await createUpdateQueue(held.git).request(ACME_201, mine.ports)).toBeUndefined();
    expect(held.merged).toEqual([]);
  });

  it('starts an Update asked for after the queue emptied at once', async () => {
    const held = heldGit();
    const queue = createUpdateQueue(held.git);
    const first = queue.request(ACME_201, window(status(BEFORE_201)).ports);
    await settled();
    held.end();
    await first;
    const second = queue.request(ACME_101, window(status(BEFORE_101)).ports);
    await settled();
    expect(held.merged).toEqual([ACME_201.worktree, ACME_101.worktree]);
    held.end();
    await second;
  });
});
