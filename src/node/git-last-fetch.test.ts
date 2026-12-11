import { mkdtemp, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { GIT_FAILED } from '../core/first-line.ts';
import { createNodeGit } from './git.ts';

// The machine's git configuration never counts (CODING_STANDARDS.md 15).
const hermetic = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };

const sleep = (milliseconds: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, milliseconds));

describe('what the git adapter says of the last fetch of a repo', () => {
  let folder: string;
  let sandbox: Sandbox;
  const git = createNodeGit({ env: hermetic });
  let scratchCount = 0;

  /** A clone of the remote of the repo, of its own, so that what a test does to it is seen by no other. A clone has never been fetched. */
  async function ownClone(repo: string): Promise<string> {
    const clone = join(folder, `${repo}-own-${++scratchCount}`);
    await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, `${repo}.git`), clone);
    return clone;
  }

  /** Another person pushes a commit to the main branch of the remote of the repo, from a clone of their own. */
  async function pushToRemote(repo: string): Promise<void> {
    const other = await ownClone(repo);
    await writeFile(join(other, 'NOTE.md'), 'a note\n');
    await sandbox.git(other, 'add', '-A');
    await sandbox.git(other, 'commit', '--quiet', '-m', 'Add a note');
    await sandbox.git(other, 'push', '--quiet', 'origin', 'HEAD:main');
  }

  /** The moment before a fetch starts, for a test to say that the time read is not earlier. The wait is for the clock of the files, which can run a few milliseconds behind `Date.now()`. */
  async function beforeTheFetch(): Promise<number> {
    const started = Date.now();
    await sleep(50);
    return started;
  }

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-git-last-fetch-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it('says never for a clone just made, which has no FETCH_HEAD', async () => {
    expect(await git.readLastFetch(await ownClone('web-app'))).toEqual({ kind: 'never' });
  });

  it('says fetched, with a time that is not before the start of the fetch, after git fetch --prune origin', async () => {
    const clone = await ownClone('web-app');
    const started = await beforeTheFetch();
    await sandbox.git(clone, 'fetch', '--prune', 'origin');
    const reading = await git.readLastFetch(clone);
    if (reading.kind !== 'fetched') throw new Error(`the repo should have been fetched, and it said ${reading.kind}`);
    expect(reading.time).toBeGreaterThanOrEqual(started);
    expect(reading.time).toBeLessThanOrEqual(Date.now());
  });

  it('says fetched with a new time after another fetch that brought nothing new, because every fetch writes FETCH_HEAD again', async () => {
    const clone = await ownClone('shared-types');
    await sandbox.git(clone, 'fetch', '--prune', 'origin');
    const first = await git.readLastFetch(clone);
    const started = await beforeTheFetch();
    await sandbox.git(clone, 'fetch', '--prune', 'origin');
    const second = await git.readLastFetch(clone);
    if (first.kind !== 'fetched' || second.kind !== 'fetched') throw new Error('both fetches should have been read');
    expect(second.time).toBeGreaterThanOrEqual(started);
    expect(second.time).toBeGreaterThan(first.time);
  });

  it('changes the time read after a fetch done inside a worktree of the repo, because a worktree has a FETCH_HEAD of its own', async () => {
    const clone = await ownClone('billing-api');
    await sandbox.git(clone, 'fetch', '--prune', 'origin');
    const worktree = join(folder, `billing-api-worktree-${++scratchCount}`);
    await sandbox.git(clone, 'worktree', 'add', '--quiet', '--no-track', '-b', 'ACME-199-note', worktree, 'origin/main');
    const before = await git.readLastFetch(clone);
    const started = await beforeTheFetch();
    await sandbox.git(worktree, 'fetch', '--prune', 'origin');
    const after = await git.readLastFetch(clone);
    if (before.kind !== 'fetched' || after.kind !== 'fetched') throw new Error('both readings should be a fetch');
    expect(after.time).toBeGreaterThanOrEqual(started);
    expect(after.time).toBeGreaterThan(before.time);
    // The same repo read through the worktree gives the same time: they share one answer.
    expect(await git.readLastFetch(worktree)).toEqual(after);
  });

  it('counts a fetch done in a worktree even when the clone itself was never fetched', async () => {
    const clone = await ownClone('docs-site');
    const worktree = join(folder, `docs-site-worktree-${++scratchCount}`);
    await sandbox.git(clone, 'worktree', 'add', '--quiet', '--no-track', '-b', 'ACME-198-note', worktree, 'origin/main');
    expect(await git.readLastFetch(clone)).toEqual({ kind: 'never' });
    await sandbox.git(worktree, 'fetch', '--prune', 'origin');
    expect((await git.readLastFetch(clone)).kind).toBe('fetched');
  });

  it('takes the newest FETCH_HEAD between the folder the clone shares and the folder of each worktree', async () => {
    const clone = await ownClone('admin-tools');
    const worktree = join(folder, `admin-tools-worktree-${++scratchCount}`);
    await sandbox.git(clone, 'worktree', 'add', '--quiet', '--no-track', '-b', 'ACME-197-note', worktree, 'origin/master');
    await sandbox.git(clone, 'fetch', '--prune', 'origin');
    await sandbox.git(worktree, 'fetch', '--prune', 'origin');
    const common = join(clone, '.git', 'FETCH_HEAD');
    const own = join(clone, '.git', 'worktrees', worktree.split('/').at(-1) ?? '', 'FETCH_HEAD');
    // The clone was fetched an hour ago and the worktree two hours ago: the clone's is the newest. Then the other way round.
    const now = Date.now() / 1000;
    await utimes(common, now - 3600, now - 3600);
    await utimes(own, now - 7200, now - 7200);
    expect(await git.readLastFetch(clone)).toEqual({ kind: 'fetched', time: (await stat(common)).mtimeMs });
    await utimes(own, now - 600, now - 600);
    expect(await git.readLastFetch(clone)).toEqual({ kind: 'fetched', time: (await stat(own)).mtimeMs });
  });

  it('says failed, with the time of the attempt, for the repo whose fetch fails (legacy-reports), which leaves an empty FETCH_HEAD', async () => {
    const clone = await ownClone('shared-types');
    await sandbox.git(clone, 'fetch', '--prune', 'origin');
    await sandbox.git(clone, 'remote', 'set-url', 'origin', join(sandbox.remotes, 'missing.git'));
    const started = await beforeTheFetch();
    expect(await git.fetch(clone)).toMatchObject({ kind: 'failed' });
    const reading = await git.readLastFetch(clone);
    if (reading.kind !== 'failed') throw new Error(`the repo should have failed, and it said ${reading.kind}`);
    expect(reading.time).toBeGreaterThanOrEqual(started);
  });

  it('says failed for the Reference legacy-reports of the sandbox after the fetch of the Sync fails', async () => {
    const reference = sandbox.reference('legacy-reports');
    expect(await git.fetch(reference)).toMatchObject({ kind: 'failed' });
    expect((await git.readLastFetch(reference)).kind).toBe('failed');
  });

  it('says fetched, not failed, for a fetch that found the lock of another fetch, because git still wrote what it fetched in FETCH_HEAD', async () => {
    const clone = await ownClone('web-app');
    await sandbox.git(clone, 'fetch', '--prune', 'origin');
    const lock = join(clone, '.git', 'refs', 'remotes', 'origin', 'main.lock');
    await writeFile(lock, '');
    // The lock is in the way only when the fetch has a ref to update.
    await pushToRemote('web-app');
    try {
      const started = await beforeTheFetch();
      expect((await git.fetch(clone)).kind).toBe('locked');
      const reading = await git.readLastFetch(clone);
      if (reading.kind !== 'fetched') throw new Error(`the locked fetch should leave FETCH_HEAD with content, and it said ${reading.kind}`);
      expect(reading.time).toBeGreaterThanOrEqual(started);
    } finally {
      await rm(lock, { force: true });
    }
  });

  it('says unreadable, with the first line of the error, for a folder that is no repo, and does not throw', async () => {
    const reading = await git.readLastFetch(join(folder, 'no-repo-here'));
    expect(reading).toEqual({ kind: 'unreadable', detail: expect.stringMatching(/\S/) as string });
    if (reading.kind === 'unreadable') expect(reading.detail).not.toContain('\n');
  });

  it('says unreadable when git cannot run at all', async () => {
    const without = createNodeGit({ env: { ...hermetic, PATH: join(folder, 'no-git-here') } });
    const reading = await without.readLastFetch(sandbox.reference('billing-api'));
    expect(reading).toEqual({ kind: 'unreadable', detail: expect.stringMatching(/\S/) as string });
    // The message of the system says what happened, where git failed would say that git ran.
    expect(reading).not.toMatchObject({ detail: GIT_FAILED });
  });

  it('reads files only: it does not change the FETCH_HEAD it reads', async () => {
    const clone = await ownClone('web-app');
    await sandbox.git(clone, 'fetch', '--prune', 'origin');
    const before = (await stat(join(clone, '.git', 'FETCH_HEAD'))).mtimeMs;
    await sleep(30);
    await git.readLastFetch(clone);
    expect((await stat(join(clone, '.git', 'FETCH_HEAD'))).mtimeMs).toBe(before);
  });
});
