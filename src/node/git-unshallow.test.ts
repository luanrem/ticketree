import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { GIT_FAILED } from '../core/git-failed.ts';
import { fakeGit } from './fake-git.ts';
import { createNodeGit, DEFAULT_TIMEOUTS_MS } from './git.ts';

// The machine's git configuration never counts (CODING_STANDARDS.md 15).
const hermetic = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };

/** A fake git that answers `true` to the question of the shallow clone and works for every other command, so that the Unshallow runs all of its commands. */
const SHALLOW_AND_WORKING = 'case "$1" in rev-parse) echo true ;; esac\nexit 0';

describe('what the git adapter does to unshallow a clone', () => {
  let folder: string;
  let sandbox: Sandbox;
  const git = createNodeGit({ env: hermetic });
  let scratchCount = 0;

  const isShallow = async (path: string): Promise<string> => sandbox.git(path, 'rev-parse', '--is-shallow-repository');
  const hasRef = (path: string, ref: string): Promise<boolean> =>
    sandbox.git(path, 'show-ref', '--verify', '--quiet', ref).then(
      () => true,
      () => false,
    );

  /** Another person pushes a commit to a branch of the remote, from a clone of their own. Resolves with the new commit. */
  async function pushToRemote(remote: string, branch: string, file: string, text: string): Promise<string> {
    const other = join(folder, `other-${++scratchCount}`);
    await sandbox.git(folder, 'clone', '--quiet', remote, other);
    await mkdir(dirname(join(other, file)), { recursive: true });
    await writeFile(join(other, file), text);
    await sandbox.git(other, 'add', '-A');
    await sandbox.git(other, 'commit', '--quiet', '-m', `Change ${file}`);
    await sandbox.git(other, 'push', '--quiet', 'origin', `HEAD:refs/heads/${branch}`);
    return sandbox.git(other, 'rev-parse', 'HEAD');
  }

  /** A remote of its own, a copy of the one of docs-site, so that what a test pushes to it or deletes is seen by no other. */
  async function ownRemote(): Promise<string> {
    const remote = join(folder, `docs-site-remote-${++scratchCount}.git`);
    await sandbox.git(folder, 'clone', '--quiet', '--bare', join(sandbox.remotes, 'docs-site.git'), remote);
    return remote;
  }

  /** A shallow clone of its own, made as the sandbox makes docs-site: a local path ignores --depth, so the clone goes through file://. */
  async function shallowClone(remote: string): Promise<string> {
    const clone = join(folder, `docs-site-own-${++scratchCount}`);
    await sandbox.git(folder, 'clone', '--quiet', '--depth=1', `file://${remote}`, clone);
    return clone;
  }

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-git-unshallow-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  describe('the Reference docs-site, with a worktree of its own', () => {
    let reference: string;
    let worktree: string;
    const remote = (): string => join(sandbox.remotes, 'docs-site.git');
    const NEW_BRANCH = 'ACME-399-pricing-page';
    /** What git said before the Unshallow, and what the Unshallow gave: it runs once, here, so that no test depends on another. */
    let before: { shallow: string; seesNewBranch: boolean; worktreeShallow: unknown; commit: string; changed: unknown; remoteCount: string };
    let result: unknown;

    beforeAll(async () => {
      reference = sandbox.reference('docs-site');
      worktree = join(folder, 'docs-site-worktree');
      await sandbox.git(reference, 'worktree', 'add', '--quiet', '--no-track', '-b', 'ACME-398-docs-note', worktree, 'origin/main');
      await writeFile(join(worktree, 'index.md'), '# Docs, changed\n');
      await writeFile(join(worktree, 'note.md'), 'a new note\n');
      await pushToRemote(remote(), NEW_BRANCH, 'pricing.md', '# Pricing\n');
      const status = await git.readWorktreeStatus(worktree);
      if (status.kind !== 'read') throw new Error(`the worktree should have been read, and it said ${status.detail}`);
      before = {
        shallow: await isShallow(reference),
        seesNewBranch: await hasRef(reference, `refs/remotes/origin/${NEW_BRANCH}`),
        worktreeShallow: status.shallow,
        commit: await sandbox.git(reference, 'rev-parse', 'HEAD'),
        changed: status.localChanges,
        remoteCount: await sandbox.git(remote(), 'rev-list', '--count', 'main'),
      };
      result = await git.unshallow(reference);
    });

    it('was shallow, saw one branch, and its worktree read shallow, before the Unshallow', () => {
      expect(before).toMatchObject({ shallow: 'true', seesNewBranch: false, worktreeShallow: true });
    });

    it('unshallows it: git says it is not shallow, and main reaches as many commits as on the remote', async () => {
      expect(result).toEqual({ kind: 'unshallowed' });
      expect(await isShallow(reference)).toBe('false');
      expect(before.remoteCount).toBe('3');
      expect(await sandbox.git(reference, 'rev-list', '--count', 'main')).toBe(before.remoteCount);
    });

    it('sees, after the Unshallow, the branch the remote has and the clone did not', async () => {
      expect(await hasRef(reference, `refs/remotes/origin/${NEW_BRANCH}`)).toBe(true);
    });

    it('leaves the Reference on the same commit with no local change, and the worktree with the same changed files', async () => {
      expect(await sandbox.git(reference, 'rev-parse', 'HEAD')).toBe(before.commit);
      expect(await git.readReference(reference)).toMatchObject({ kind: 'repo', localChanges: false, localCommits: 0, shallow: false });
      expect(before.changed).toHaveLength(2);
      expect(await git.readWorktreeStatus(worktree)).toMatchObject({ kind: 'read', localChanges: before.changed });
    });

    it('lets the worktree read shallow false, and count again: one commit behind the default after a new one on the remote and a fetch', async () => {
      expect(await git.readWorktreeStatus(worktree)).toMatchObject({ kind: 'read', shallow: false, behindDefault: 0 });
      await pushToRemote(remote(), 'main', 'faq.md', '# FAQ\n');
      expect(await git.fetch(reference)).toEqual({ kind: 'fetched' });
      expect(await git.readWorktreeStatus(worktree)).toMatchObject({ kind: 'read', shallow: false, behindDefault: 1 });
    });
  });

  it('fails, with the first line of the error and then all of it, when the remote is gone, and the clone stays shallow', async () => {
    const remote = await ownRemote();
    const clone = await shallowClone(remote);
    await rm(remote, { recursive: true, force: true });
    const result = await git.unshallow(clone);
    if (result.kind !== 'failed') throw new Error(`the Unshallow should have failed, and it said ${result.kind}`);
    expect(result.detail).toMatch(/^fatal: '.*' does not appear to be a git repository$/);
    expect(result.output.split('\n')[0]).toBe(result.detail);
    expect(result.output.split('\n').length).toBeGreaterThan(1);
    expect(await isShallow(clone)).toBe('true');
  });

  it('only frees and fetches the branches of a clone that is no longer shallow and still sees one branch, and works', async () => {
    const remote = await ownRemote();
    const clone = await shallowClone(remote);
    // The history was completed, and the fetch of the branches did not come after it.
    await sandbox.git(clone, 'fetch', '--quiet', '--unshallow');
    await pushToRemote(remote, 'ACME-397-support-page', 'support.md', '# Support\n');
    expect(await isShallow(clone)).toBe('false');
    expect(await git.unshallow(clone)).toEqual({ kind: 'unshallowed' });
    expect(await hasRef(clone, 'refs/remotes/origin/ACME-397-support-page')).toBe(true);
  });

  it('finds the lock of another fetch, in the fetch of the history, and says locked, with the first line of the error; once the lock is gone, the next Unshallow finishes it', async () => {
    const remote = await ownRemote();
    const clone = await shallowClone(remote);
    const pushed = await pushToRemote(remote, 'main', 'glossary.md', '# Glossary\n');
    // What the autofetch of the Git of VS Code leaves while it updates the ref.
    const lock = join(clone, '.git', 'refs', 'remotes', 'origin', 'main.lock');
    await writeFile(lock, '');
    const result = await git.unshallow(clone);
    if (result.kind !== 'locked') throw new Error(`the Unshallow should have found the lock, and it said ${result.kind}`);
    expect(result.detail).toMatch(/^error: cannot lock ref 'refs\/remotes\/origin\/main': Unable to create '.*main\.lock': File exists\.$/);
    expect(result.output.split('\n')[0]).toBe(result.detail);
    // git completed the history and failed only to move the ref: the clone is no longer shallow, and a second fetch of the history would be refused.
    expect(await isShallow(clone)).toBe('false');
    await rm(lock);
    expect(await git.unshallow(clone)).toEqual({ kind: 'unshallowed' });
    expect(await sandbox.git(clone, 'rev-parse', 'origin/main')).toBe(pushed);
  });

  it('finds the lock of another fetch, in the fetch of the branches, and says locked', async () => {
    const remote = await ownRemote();
    const clone = await shallowClone(remote);
    await sandbox.git(clone, 'fetch', '--quiet', '--unshallow');
    await pushToRemote(remote, 'main', 'changelog.md', '# Changelog\n');
    await writeFile(join(clone, '.git', 'refs', 'remotes', 'origin', 'main.lock'), '');
    expect(await git.unshallow(clone)).toMatchObject({ kind: 'locked' });
  });

  it('runs the four commands in order, each with GIT_TERMINAL_PROMPT=0 whatever the environment says, and the * with no quotes', async () => {
    const log = join(folder, 'asked.log');
    const env = await fakeGit(folder, `echo "prompt=$GIT_TERMINAL_PROMPT args=$*" >> '${log}'\n${SHALLOW_AND_WORKING}`, hermetic);
    const asked = createNodeGit({ env: { ...env, GIT_TERMINAL_PROMPT: '1' } });
    expect(await asked.unshallow(sandbox.reference('billing-api'))).toEqual({ kind: 'unshallowed' });
    expect((await readFile(log, 'utf8')).trim().split('\n')).toEqual([
      'prompt=0 args=rev-parse --is-shallow-repository',
      'prompt=0 args=fetch --unshallow',
      'prompt=0 args=remote set-branches origin *',
      'prompt=0 args=fetch origin',
    ]);
  });

  it('skips the fetch of the history in a clone that git says is not shallow', async () => {
    const log = join(folder, 'asked-complete.log');
    const env = await fakeGit(folder, `echo "$*" >> '${log}'\ncase "$1" in rev-parse) echo false ;; esac\nexit 0`, hermetic);
    expect(await createNodeGit({ env }).unshallow(sandbox.reference('billing-api'))).toEqual({ kind: 'unshallowed' });
    expect((await readFile(log, 'utf8')).trim().split('\n')).toEqual(['rev-parse --is-shallow-repository', 'remote set-branches origin *', 'fetch origin']);
  });

  it('stops an Unshallow that does not end, after the limit of time, and fails with timed out after 30 minutes, in the first line and in all of it', async () => {
    const quick = createNodeGit({ env: await fakeGit(folder, 'case "$1" in rev-parse) echo true; exit 0 ;; esac\nexec sleep 30', hermetic), unshallowTimeoutMs: 400 });
    const started = Date.now();
    expect(await quick.unshallow(sandbox.reference('billing-api'))).toEqual({ kind: 'failed', detail: 'timed out after 30 minutes', output: 'timed out after 30 minutes' });
    expect(Date.now() - started).toBeLessThan(10_000);
  });

  it('gives the limit of time to the Unshallow as a whole: commands that each end before it, and together do not, are stopped', async () => {
    const slow = createNodeGit({ env: await fakeGit(folder, `sleep 0.4\n${SHALLOW_AND_WORKING}`, hermetic), unshallowTimeoutMs: 1000 });
    expect(await slow.unshallow(sandbox.reference('billing-api'))).toEqual({ kind: 'failed', detail: 'timed out after 30 minutes', output: 'timed out after 30 minutes' });
  });

  it('does not stop an Unshallow that ends before the limit of time', async () => {
    const slowly = createNodeGit({ env: await fakeGit(folder, `sleep 0.2\n${SHALLOW_AND_WORKING}`, hermetic), unshallowTimeoutMs: 60_000 });
    expect(await slowly.unshallow(sandbox.reference('billing-api'))).toEqual({ kind: 'unshallowed' });
  });

  it('gives the Unshallow 30 minutes, unless a test gives a shorter limit', () => {
    expect(DEFAULT_TIMEOUTS_MS.unshallow).toBe(30 * 60 * 1000);
  });

  it('unshallows when git writes more than 1 MB and exits 0', async () => {
    const noisy = createNodeGit({ env: await fakeGit(folder, `head -c 2000000 /dev/zero | tr '\\0' x >&2\n${SHALLOW_AND_WORKING}`, hermetic) });
    expect(await noisy.unshallow(sandbox.reference('billing-api'))).toEqual({ kind: 'unshallowed' });
  });

  it('fails with git failed in the first line and nothing in all of it when git exits 128 and writes nothing', async () => {
    const mute = createNodeGit({ env: await fakeGit(folder, 'exit 128', hermetic) });
    expect(await mute.unshallow(sandbox.reference('billing-api'))).toEqual({ kind: 'failed', detail: GIT_FAILED, output: '' });
  });

  it('fails, and does not throw, when git cannot run at all', async () => {
    const without = createNodeGit({ env: { ...hermetic, PATH: join(folder, 'no-git-here') } });
    const result = await without.unshallow(sandbox.reference('billing-api'));
    expect(result).toEqual({ kind: 'failed', detail: expect.stringMatching(/\S/) as string, output: expect.stringMatching(/\S/) as string });
    expect(result).not.toMatchObject({ detail: GIT_FAILED });
  });
});
