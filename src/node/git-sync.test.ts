import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { GIT_FAILED } from '../core/git-failed.ts';
import { fakeGit } from './fake-git.ts';
import { createNodeGit, DEFAULT_TIMEOUTS_MS } from './git.ts';

// The machine's git configuration never counts (CODING_STANDARDS.md 15).
const hermetic = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };

describe('what the git adapter does to fetch and to advance a Reference', () => {
  let folder: string;
  let sandbox: Sandbox;
  const git = createNodeGit({ env: hermetic });
  let scratchCount = 0;

  // More than 1 MB, the limit of output that Node puts on a child process unless it is told otherwise: a remote with thousands of new tags writes that much.
  const MORE_THAN_A_MEGABYTE = "head -c 2000000 /dev/zero | tr '\\0' x >&2";

  /**
   * Another person pushes a commit to the default branch of the remote of the repo, from a clone of their own. Resolves with the new commit.
   * Every test uses its own repo or leaves the remote as another test expects, because building the sandbox takes long.
   */
  async function pushToRemote(repo: string, branch: string, file: string, text: string): Promise<string> {
    const other = join(folder, `${repo}-other-${++scratchCount}`);
    await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, `${repo}.git`), other);
    await mkdir(dirname(join(other, file)), { recursive: true });
    await writeFile(join(other, file), text);
    await sandbox.git(other, 'add', '-A');
    await sandbox.git(other, 'commit', '--quiet', '-m', `Change ${file}`);
    await sandbox.git(other, 'push', '--quiet', 'origin', `HEAD:${branch}`);
    return sandbox.git(other, 'rev-parse', 'HEAD');
  }

  const refOf = (path: string, ref: string): Promise<string> => sandbox.git(path, 'rev-parse', ref);

  /** A clone of the remote of the repo, of its own, so that what a test does to it is seen by no other. */
  async function ownClone(repo: string): Promise<string> {
    const clone = join(folder, `${repo}-own-${++scratchCount}`);
    await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, `${repo}.git`), clone);
    return clone;
  }

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-git-sync-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  describe('fetch', () => {
    it('brings the new commit of the remote to the origin/main of a Reference, and leaves the branch where it was', async () => {
      const reference = sandbox.reference('billing-api');
      const before = await refOf(reference, 'HEAD');
      const pushed = await pushToRemote('billing-api', 'main', 'docs/NOTES.md', 'a new note\n');
      expect(await refOf(reference, 'origin/main')).toBe(before);
      expect(await git.fetch(reference)).toEqual({ kind: 'fetched' });
      expect(await refOf(reference, 'origin/main')).toBe(pushed);
      expect(await refOf(reference, 'HEAD')).toBe(before);
    });

    it('fetches from the folder of a worktree, and the clone and the other worktrees of the clone see the new refs', async () => {
      const reference = sandbox.reference('web-app');
      const acme201 = sandbox.worktree('ACME-200', 'ACME-201', 'web-app');
      const acme102 = sandbox.worktree('ACME-100', 'ACME-102', 'web-app');
      await sandbox.git(reference, 'worktree', 'add', '--quiet', '--no-track', '-b', 'ACME-102-late-fee-row', acme102, 'origin/main');
      const pushed = await pushToRemote('web-app', 'main', 'docs/NOTES.md', 'a new note\n');
      expect(await git.fetch(acme201)).toEqual({ kind: 'fetched' });
      expect(await refOf(reference, 'origin/main')).toBe(pushed);
      expect(await refOf(acme102, 'origin/main')).toBe(pushed);
      expect(await refOf(acme201, 'origin/main')).toBe(pushed);
    });

    it('prunes the branch that the remote lost', async () => {
      const reference = sandbox.reference('shared-types');
      const other = join(folder, 'shared-types-prune');
      await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, 'shared-types.git'), other);
      await sandbox.git(other, 'push', '--quiet', 'origin', 'HEAD:refs/heads/to-be-gone');
      expect(await git.fetch(reference)).toEqual({ kind: 'fetched' });
      expect(await refOf(reference, 'origin/to-be-gone')).toMatch(/^[0-9a-f]{40}$/);
      await sandbox.git(other, 'push', '--quiet', 'origin', '--delete', 'to-be-gone');
      expect(await git.fetch(reference)).toEqual({ kind: 'fetched' });
      await expect(refOf(reference, 'origin/to-be-gone')).rejects.toThrow();
    });

    it('fails, with the first line of the error and then all of it, for legacy-reports, whose remote is gone, and does not throw', async () => {
      const result = await git.fetch(sandbox.reference('legacy-reports'));
      if (result.kind !== 'failed') throw new Error('the fetch of legacy-reports should have failed');
      expect(result.detail).toMatch(/^fatal: '.*missing\.git' does not appear to be a git repository$/);
      expect(result.detail).not.toContain('\n');
      expect(result.output.split('\n')[0]).toBe(result.detail);
      expect(result.output.split('\n').length).toBeGreaterThan(1);
    });

    it('stops a fetch that does not end, after the limit of time, and fails with timed out after 2 minutes, in the first line and in all of it', async () => {
      const clone = await ownClone('shared-types');
      // A remote that does not answer: the program that serves it sleeps (the path of the repo is left to the comment).
      await sandbox.git(clone, 'config', 'remote.origin.uploadpack', 'sleep 30 #');
      const quick = createNodeGit({ env: hermetic, fetchTimeoutMs: 400 });
      const started = Date.now();
      expect(await quick.fetch(clone)).toEqual({ kind: 'failed', detail: 'timed out after 2 minutes', output: 'timed out after 2 minutes' });
      // It does not wait for the sleeping program: the limit was 0.4 s.
      expect(Date.now() - started).toBeLessThan(10_000);
    });

    it('fetches when the fetch writes more than 1 MB and exits 0', async () => {
      const noisy = createNodeGit({ env: await fakeGit(folder, `${MORE_THAN_A_MEGABYTE}\nexit 0`, hermetic) });
      expect(await noisy.fetch(sandbox.reference('billing-api'))).toEqual({ kind: 'fetched' });
    });

    it('fails, with the first line and then all of what git wrote, when the fetch writes more than 1 MB and fails, and not with the limit of time', async () => {
      const noisy = createNodeGit({ env: await fakeGit(folder, `echo 'fatal: the first line' >&2\n${MORE_THAN_A_MEGABYTE}\necho >&2\necho 'fatal: the last line' >&2\nexit 128`, hermetic) });
      const result = await noisy.fetch(sandbox.reference('billing-api'));
      if (result.kind !== 'failed') throw new Error(`the fetch should have failed, and it said ${result.kind}`);
      expect(result.detail).toBe('fatal: the first line');
      expect(result.output.startsWith('fatal: the first line\n')).toBe(true);
      expect(result.output.endsWith('fatal: the last line')).toBe(true);
      expect(result.output.length).toBeGreaterThan(2_000_000);
    });

    it('still finds the lock of another fetch when the fetch writes more than 1 MB before it', async () => {
      const lock = "error: cannot lock ref 'refs/remotes/origin/main': Unable to create '/clone/.git/refs/remotes/origin/main.lock': File exists.";
      const noisy = createNodeGit({ env: await fakeGit(folder, `${MORE_THAN_A_MEGABYTE}\necho >&2\necho "${lock}" >&2\nexit 1`, hermetic) });
      expect(await noisy.fetch(sandbox.reference('billing-api'))).toMatchObject({ kind: 'locked' });
    });

    it('fails with timed out after 2 minutes, and with nothing of what git wrote before, when a fetch that wrote more than 1 MB does not end', async () => {
      const noisy = createNodeGit({ env: await fakeGit(folder, `${MORE_THAN_A_MEGABYTE}\nexec sleep 30`, hermetic), fetchTimeoutMs: 400 });
      const started = Date.now();
      expect(await noisy.fetch(sandbox.reference('billing-api'))).toEqual({ kind: 'failed', detail: 'timed out after 2 minutes', output: 'timed out after 2 minutes' });
      expect(Date.now() - started).toBeLessThan(10_000);
    });

    it('does not stop a fetch that ends before the limit of time', async () => {
      const slowly = createNodeGit({ env: hermetic, fetchTimeoutMs: 60_000 });
      expect(await slowly.fetch(await ownClone('shared-types'))).toEqual({ kind: 'fetched' });
    });

    it('finds the lock of another fetch in the same repo, with the first line of the error, and the fetch works once the lock is gone', async () => {
      const clone = await ownClone('web-app');
      const pushed = await pushToRemote('web-app', 'main', 'docs/LOCK.md', 'a note for the lock\n');
      // What the autofetch of the Git of VS Code leaves while it updates the ref.
      const lock = join(clone, '.git', 'refs', 'remotes', 'origin', 'main.lock');
      await writeFile(lock, '');
      const result = await git.fetch(clone);
      if (result.kind !== 'locked') throw new Error(`the fetch should have found the lock, and it said ${result.kind}`);
      expect(result.detail).toMatch(/^error: cannot lock ref 'refs\/remotes\/origin\/main': Unable to create '.*main\.lock': File exists\.$/);
      expect(result.output.split('\n')[0]).toBe(result.detail);
      await rm(lock);
      expect(await git.fetch(clone)).toEqual({ kind: 'fetched' });
      expect(await refOf(clone, 'origin/main')).toBe(pushed);
    });

    it('does not call a failure that is not a lock a lock', async () => {
      const result = await git.fetch(sandbox.reference('legacy-reports'));
      expect(result.kind).toBe('failed');
    });

    it('fails, and does not throw, when git cannot run at all', async () => {
      const without = createNodeGit({ env: { ...hermetic, PATH: join(folder, 'no-git-here') } });
      const result = await without.fetch(sandbox.reference('billing-api'));
      expect(result).toEqual({ kind: 'failed', detail: expect.stringMatching(/\S/) as string, output: expect.stringMatching(/\S/) as string });
      // The message of the system says what happened, where git failed would say that git ran.
      expect(result).not.toMatchObject({ detail: GIT_FAILED });
    });

    it('fails with git failed in the first line and nothing in all of it, and not locked, when git exits 128 and writes nothing', async () => {
      const mute = createNodeGit({ env: await fakeGit(folder, 'exit 128', hermetic) });
      expect(await mute.fetch(sandbox.reference('billing-api'))).toEqual({ kind: 'failed', detail: GIT_FAILED, output: '' });
    });

    it('runs git with GIT_TERMINAL_PROMPT=0, so that it never stops to ask for a password, whatever the environment says', async () => {
      // A git that only tells what it was run with.
      const env = await fakeGit(folder, 'echo "prompt=$GIT_TERMINAL_PROMPT args=$*" >&2\nexit 1', hermetic);
      const asked = createNodeGit({ env: { ...env, GIT_TERMINAL_PROMPT: '1' } });
      expect(await asked.fetch(sandbox.reference('billing-api'))).toMatchObject({ kind: 'failed', detail: 'prompt=0 args=fetch --prune origin' });
    });
  });

  describe('advanceReference', () => {
    it('takes a Reference that is level with its old origin/main forward to the new one, with the files of the new commit', async () => {
      const reference = sandbox.reference('admin-tools');
      await sandbox.git(reference, 'switch', '--quiet', 'master');
      try {
        const pushed = await pushToRemote('admin-tools', 'master', 'docs/NOTES.md', 'a new note\n');
        await git.fetch(reference);
        expect(await git.advanceReference(reference, 'master')).toEqual({ kind: 'advanced' });
        expect(await refOf(reference, 'HEAD')).toBe(pushed);
        expect(await readFile(join(reference, 'docs/NOTES.md'), 'utf8')).toBe('a new note\n');
      } finally {
        await sandbox.git(reference, 'switch', '--quiet', 'ACME-104-audit-log');
      }
    });

    it('takes the shallow Reference docs-site forward to the new commit of its remote', async () => {
      const reference = sandbox.reference('docs-site');
      const pushed = await pushToRemote('docs-site', 'main', 'new-page.md', '# New\n');
      expect(await git.fetch(reference)).toEqual({ kind: 'fetched' });
      expect(await git.advanceReference(reference, 'main')).toEqual({ kind: 'advanced' });
      expect(await refOf(reference, 'HEAD')).toBe(pushed);
      expect(await readFile(join(reference, 'new-page.md'), 'utf8')).toBe('# New\n');
    });

    it('refuses a Reference with a commit of its own, with the whole error as git said it, and leaves it where it was', async () => {
      const reference = join(folder, 'web-app-with-commit');
      await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, 'web-app.git'), reference);
      await writeFile(join(reference, 'mine.md'), 'mine\n');
      await sandbox.git(reference, 'add', 'mine.md');
      await sandbox.git(reference, 'commit', '--quiet', '-m', 'My own commit');
      const mine = await refOf(reference, 'HEAD');
      await pushToRemote('web-app', 'main', 'theirs.md', 'theirs\n');
      await git.fetch(reference);
      const result = await git.advanceReference(reference, 'main');
      if (result.kind !== 'failed') throw new Error('the advance was expected to fail');
      expect(result.output.startsWith('hint:')).toBe(true);
      expect(result.output.endsWith('fatal: Not possible to fast-forward, aborting.')).toBe(true);
      expect(await refOf(reference, 'HEAD')).toBe(mine);
    });

    it.each([
      ['with no configuration', 'draft', []],
      ['with merge.autoStash=true in the configuration of the Reference', 'void', ['merge.autoStash', 'true']],
    ])('refuses a file that the new commit would overwrite, %s, and the commit, the change in the file and the list of stashes stay as they were', async (_name, kind, setting) => {
      const reference = sandbox.reference('shared-types');
      // Each case pushes its own commit: the remote keeps the one of the case before it, and a commit that changes nothing is no commit.
      await pushToRemote('shared-types', 'main', 'src/filters.ts', `export type InvoiceFilter = 'all' | '${kind}';\n`);
      await git.fetch(reference);
      const before = await refOf(reference, 'HEAD');
      await writeFile(join(reference, 'src/filters.ts'), '// my change\n');
      // The configuration of the clone of the sandbox, never the one of the user.
      if (setting.length > 0) await sandbox.git(reference, 'config', ...setting);
      try {
        expect(await git.advanceReference(reference, 'main')).toMatchObject({ kind: 'failed', output: expect.stringMatching(/^error: Your local changes to the following files would be overwritten by merge:\n\tsrc\/filters\.ts\n/) as string });
        expect(await refOf(reference, 'HEAD')).toBe(before);
        expect(await readFile(join(reference, 'src/filters.ts'), 'utf8')).toBe('// my change\n');
        expect(await sandbox.git(reference, 'stash', 'list')).toBe('');
      } finally {
        if (setting.length > 0) await sandbox.git(reference, 'config', '--unset', setting[0] as string);
        await sandbox.git(reference, 'checkout', '--quiet', '--', 'src/filters.ts');
      }
    });

    it('runs git -c core.hooksPath=/dev/null merge --ff-only --no-autostash origin/<default> in the Reference, and never lets git stop to ask for a password, whatever the environment says', async () => {
      // A git that only tells what it was run with.
      const env = await fakeGit(folder, 'echo "prompt=$GIT_TERMINAL_PROMPT cwd=${PWD##*/} args=$*" >&2\nexit 1', hermetic);
      const asked = createNodeGit({ env: { ...env, GIT_TERMINAL_PROMPT: '1' } });
      expect(await asked.advanceReference(sandbox.reference('shared-types'), 'main')).toEqual({
        kind: 'failed',
        output: 'prompt=0 cwd=shared-types args=-c core.hooksPath=/dev/null merge --ff-only --no-autostash origin/main',
      });
    });

    it('stops an advance that does not end, after the limit of time, and fails with timed out after 2 minutes, without waiting for it', async () => {
      const quick = createNodeGit({ env: await fakeGit(folder, 'exec sleep 30', hermetic), advanceTimeoutMs: 400 });
      const started = Date.now();
      expect(await quick.advanceReference(sandbox.reference('shared-types'), 'main')).toEqual({ kind: 'failed', output: 'timed out after 2 minutes' });
      // It does not wait for the sleeping program: the limit was 0.4 s.
      expect(Date.now() - started).toBeLessThan(10_000);
    });

    it('fails with timed out after 2 minutes, and with nothing of what git wrote before, when an advance that wrote more than 1 MB does not end', async () => {
      const noisy = createNodeGit({ env: await fakeGit(folder, `${MORE_THAN_A_MEGABYTE}\nexec sleep 30`, hermetic), advanceTimeoutMs: 400 });
      const started = Date.now();
      expect(await noisy.advanceReference(sandbox.reference('shared-types'), 'main')).toEqual({ kind: 'failed', output: 'timed out after 2 minutes' });
      expect(Date.now() - started).toBeLessThan(10_000);
    });

    it('does not stop an advance that ends before the limit of time', async () => {
      const slowly = createNodeGit({ env: await fakeGit(folder, 'sleep 1\nexit 0', hermetic), advanceTimeoutMs: 60_000 });
      expect(await slowly.advanceReference(sandbox.reference('shared-types'), 'main')).toEqual({ kind: 'advanced' });
    });

    it('gives the fetch 2 minutes, the preview of a conflict 30 seconds, the advance 2 minutes, the Unshallow 30 minutes and the search of the branches of the remote 30 seconds, unless a test gives a shorter limit', () => {
      expect(DEFAULT_TIMEOUTS_MS).toEqual({ fetch: 2 * 60 * 1000, preview: 30 * 1000, advance: 2 * 60 * 1000, unshallow: 30 * 60 * 1000, remoteBranches: 30 * 1000 });
    });

    it('advances when the merge writes more than 1 MB and exits 0', async () => {
      const noisy = createNodeGit({ env: await fakeGit(folder, `${MORE_THAN_A_MEGABYTE}\nexit 0`, hermetic) });
      expect(await noisy.advanceReference(sandbox.reference('billing-api'), 'main')).toEqual({ kind: 'advanced' });
    });

    it('fails, with all of what git wrote, when the merge writes more than 1 MB and fails, and not with the limit of output', async () => {
      const noisy = createNodeGit({ env: await fakeGit(folder, `echo 'fatal: the first line' >&2\n${MORE_THAN_A_MEGABYTE}\necho >&2\necho 'fatal: the last line' >&2\nexit 128`, hermetic) });
      const result = await noisy.advanceReference(sandbox.reference('billing-api'), 'main');
      if (result.kind !== 'failed') throw new Error(`the advance should have failed, and it said ${result.kind}`);
      expect(result.output.startsWith('fatal: the first line\n')).toBe(true);
      expect(result.output.endsWith('fatal: the last line')).toBe(true);
      expect(result.output.length).toBeGreaterThan(2_000_000);
    });

    it('runs no hook of the Reference when it advances, where the same merge, with no guard, runs the post-merge', async () => {
      const reference = await ownClone('web-app');
      const control = await ownClone('web-app');
      const written = join(folder, 'written-by-the-hook');
      for (const clone of [reference, control]) {
        await writeFile(join(clone, '.git/hooks/post-merge'), `#!/bin/sh\necho ran >> '${written}'\n`);
        await chmod(join(clone, '.git/hooks/post-merge'), 0o755);
      }
      const pushed = await pushToRemote('web-app', 'main', 'docs/HOOK.md', 'a note for the hook\n');
      await git.fetch(reference);
      await git.fetch(control);
      // The control: a merge as git runs it for the user. If it did not run the hook, the test would prove nothing.
      await sandbox.git(control, 'merge', '--quiet', '--ff-only', 'origin/main');
      expect(await readFile(written, 'utf8')).toBe('ran\n');
      await rm(written);
      expect(await git.advanceReference(reference, 'main')).toEqual({ kind: 'advanced' });
      expect(await refOf(reference, 'HEAD')).toBe(pushed);
      await expect(readFile(written, 'utf8')).rejects.toMatchObject({ code: 'ENOENT' });
    });

    it('leaves a Reference cut in the middle of the files either where it was, or on the new commit, or in alert with local changes, and the next fetch works', async () => {
      const reference = await ownClone('web-app');
      const before = await refOf(reference, 'HEAD');
      // A filter that takes a second for each file it writes into the folder, so that the merge is slow in checking the files out.
      await writeFile(join(reference, '.git/info/attributes'), '*.slow filter=slow\n');
      await sandbox.git(reference, 'config', 'filter.slow.smudge', 'sleep 1; cat');
      const other = join(folder, `web-app-slow-${++scratchCount}`);
      await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, 'web-app.git'), other);
      for (const number of [1, 2, 3, 4, 5, 6]) await writeFile(join(other, `file-${number}.slow`), `file ${number}\n`);
      await sandbox.git(other, 'add', '-A');
      await sandbox.git(other, 'commit', '--quiet', '-m', 'Add six slow files');
      await sandbox.git(other, 'push', '--quiet', 'origin', 'HEAD:main');
      const pushed = await refOf(other, 'HEAD');
      expect(await git.fetch(reference)).toEqual({ kind: 'fetched' });

      const quick = createNodeGit({ env: hermetic, advanceTimeoutMs: 2500 });
      expect(await quick.advanceReference(reference, 'main')).toEqual({ kind: 'failed', output: 'timed out after 2 minutes' });
      const after = await git.readReference(reference);
      if (after.kind !== 'repo') throw new Error(`the Reference should be read, and it said ${after.kind}`);
      // On the commit of before the files that the checkout had written are left, so that the Reference reads as having local changes (an alert); on the new one it is level and clean.
      // No lock is left in the git folder for the next command to find.
      const head = await refOf(reference, 'HEAD');
      expect([before, pushed]).toContain(head);
      if (head === pushed) expect(after).toMatchObject({ localChanges: false, localCommits: 0 });
      await expect(readFile(join(reference, '.git/index.lock'), 'utf8')).rejects.toMatchObject({ code: 'ENOENT' });
      expect(await git.fetch(reference)).toEqual({ kind: 'fetched' });
    });

    it('fails, and does not throw, when git cannot run at all', async () => {
      const without = createNodeGit({ env: { ...hermetic, PATH: join(folder, 'no-git-here') } });
      const result = await without.advanceReference(sandbox.reference('billing-api'), 'main');
      expect(result).toEqual({ kind: 'failed', output: expect.stringMatching(/\S/) as string });
      expect(result).not.toMatchObject({ output: GIT_FAILED });
    });

    it('fails with nothing in all of the error when git exits 128 and writes nothing', async () => {
      const mute = createNodeGit({ env: await fakeGit(folder, 'exit 128', hermetic) });
      expect(await mute.advanceReference(sandbox.reference('billing-api'), 'main')).toEqual({ kind: 'failed', output: '' });
    });
  });
});
