import { mkdir, mkdtemp, readFile, rm, writeFile, chmod } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { indicatorsOf } from '../core/indicators.ts';
import { alphaVersionOf, pushApplies, pushRefused, type PushTarget } from '../core/push.ts';
import { fakeGit } from './fake-git.ts';
import { createNodeGit } from './git.ts';

// The machine's git configuration never counts (CODING_STANDARDS.md 15).
const hermetic = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };

const BRANCH = 'ACME-201-invoice-filters';

describe('what the git adapter does to push a worktree', () => {
  let folder: string;
  let sandbox: Sandbox;
  const git = createNodeGit({ env: hermetic });
  let scratchCount = 0;

  const acme201 = (): string => sandbox.worktree('ACME-200', 'ACME-201', 'web-app');
  const remote = (repo: string): string => join(sandbox.remotes, `${repo}.git`);

  const refOf = (path: string, ref: string): Promise<string> => sandbox.git(path, 'rev-parse', ref).then((text) => text.trim());
  const descriptionOf = async (path: string): Promise<string> => indicatorsOf(await git.readWorktreeStatus(path), path).description;
  const targetOf = (worktree: string): PushTarget => ({ worktree, repo: 'web-app', shortKey: '201', extra: false });

  /** A commit in the worktree, with a file of its own. Resolves with the new commit. */
  async function commitIn(path: string, file: string, text: string): Promise<string> {
    await mkdir(dirname(join(path, file)), { recursive: true });
    await writeFile(join(path, file), text);
    await sandbox.git(path, 'add', '-A');
    await sandbox.git(path, 'commit', '--quiet', '--no-verify', '-m', `Change ${file}`);
    return refOf(path, 'HEAD');
  }

  /** Another person pushes a commit to a branch of the remote of web-app, from a clone of their own. Resolves with the new commit. */
  async function pushToRemote(branch: string, file: string, text: string): Promise<string> {
    const other = join(folder, `web-app-other-${++scratchCount}`);
    await sandbox.git(folder, 'clone', '--quiet', '--branch', branch, remote('web-app'), other);
    const commit = await commitIn(other, file, text);
    await sandbox.git(other, 'push', '--quiet', 'origin', `HEAD:${branch}`);
    return commit;
  }

  /**
   * A worktree of web-app of its own, on a new branch made from `origin/main`, which it tracks as `git worktree add` does without `--no-track`, the way a branch made in the terminal does.
   * The branch is not on the remote.
   */
  async function scratchWorktree(): Promise<{ path: string; branch: string }> {
    const branch = `ACME-299-scratch-${++scratchCount}`;
    const path = join(folder, branch);
    await sandbox.git(sandbox.reference('web-app'), 'worktree', 'add', '--quiet', '--track', '-b', branch, path, 'origin/main');
    return { path, branch };
  }

  /** A clone of web-app of its own, with a new branch from `origin/main`, whose configuration and hooks no other test shares, as the worktrees of one clone share them. */
  async function scratchClone(): Promise<{ path: string; branch: string }> {
    const branch = `ACME-297-clone-${++scratchCount}`;
    const path = join(folder, `clone-${branch}`);
    await sandbox.git(folder, 'clone', '--quiet', remote('web-app'), path);
    await sandbox.git(path, 'switch', '--quiet', '-c', branch);
    return { path, branch };
  }

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-git-push-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it('sends the 2 commits of ACME-201 to its branch on the remote, which then points to the commit of the worktree, and the row has no ↑2', async () => {
    const worktree = acme201();
    const before = await refOf(remote('web-app'), BRANCH);
    const head = await refOf(worktree, 'HEAD');
    expect(before).not.toBe(head);
    try {
      expect(await git.push(worktree, BRANCH)).toEqual({ kind: 'done' });
      expect(await refOf(remote('web-app'), BRANCH)).toBe(head);
      expect(await refOf(worktree, 'HEAD')).toBe(head);
      const reading = await git.readWorktreeStatus(worktree);
      expect(reading).toMatchObject({ kind: 'read', unpushed: 0, localOnly: false });
      expect(pushApplies(reading)).toBe(false);
      expect(await descriptionOf(worktree)).not.toMatch(/↑|local only/);
    } finally {
      // The remote goes back to where it was, and the clone forgets the push, so that no other test depends on the order they run in.
      await sandbox.git(remote('web-app'), 'update-ref', `refs/heads/${BRANCH}`, before);
      await git.fetch(worktree);
    }
    expect(await descriptionOf(worktree)).toContain('↑2');
  });

  describe('the version the alpha warning reads', () => {
    const manifestText = (version: string): string => `${JSON.stringify({ name: 'web-app', version }, null, 2)}\n`;
    const alphaOf = async (path: string): Promise<ReturnType<typeof alphaVersionOf>> => alphaVersionOf(path, await git.readCommittedFile(path, 'package.json'));

    it('gives no warning when 1.4.0 is committed and 1.4.0-alpha.2 is only on the disk', async () => {
      const { path } = await scratchWorktree();
      await commitIn(path, 'package.json', manifestText('1.4.0'));
      await writeFile(join(path, 'package.json'), manifestText('1.4.0-alpha.2'));
      expect(await sandbox.git(path, 'status', '--porcelain')).toContain('package.json');
      expect(await alphaOf(path)).toEqual({ version: undefined, outputLine: undefined });
    });

    it('warns with the version of the last commit, whatever the disk says', async () => {
      const { path } = await scratchWorktree();
      await commitIn(path, 'package.json', manifestText('1.4.0-alpha.2'));
      await writeFile(join(path, 'package.json'), manifestText('1.4.0'));
      expect(await alphaOf(path)).toEqual({ version: '1.4.0-alpha.2', outputLine: undefined });
    });

    it('warns for the shared-types of the sandbox, which keeps 1.4.0-alpha.2 in the commit of its main, and not for web-app, which keeps 0.9.1', async () => {
      expect(await alphaOf(sandbox.reference('shared-types'))).toEqual({ version: '1.4.0-alpha.2', outputLine: undefined });
      expect(await alphaOf(acme201())).toEqual({ version: undefined, outputLine: undefined });
    });

    it('says nothing, with no line in the channel, for a worktree whose last commit has no package.json, with or without one on the disk', async () => {
      const { path } = await scratchWorktree();
      await sandbox.git(path, 'rm', '--quiet', 'package.json');
      await sandbox.git(path, 'commit', '--quiet', '--no-verify', '-m', 'Take the manifest out');
      expect(await alphaOf(path)).toEqual({ version: undefined, outputLine: undefined });
      await writeFile(join(path, 'package.json'), manifestText('1.4.0-alpha.2'));
      expect(await alphaOf(path)).toEqual({ version: undefined, outputLine: undefined });
    });

    it('puts a line in the channel for a folder that git cannot read, and no version', async () => {
      const reading = await alphaOf(join(folder, 'not-a-repo'));
      expect(reading.version).toBeUndefined();
      expect(reading.outputLine).toMatch(/not-a-repo: package\.json: \S/);
    });
  });

  it('creates a branch that the remote does not have, with no commit of its own, and the row goes from local only to nothing', async () => {
    const { path, branch } = await scratchWorktree();
    expect(await descriptionOf(path)).toMatch(/^local only/);
    expect(await git.push(path, branch)).toEqual({ kind: 'done' });
    expect(await refOf(remote('web-app'), branch)).toBe(await refOf(path, 'HEAD'));
    expect(await descriptionOf(path)).not.toMatch(/local only|↑/);
  });

  it('creates a branch that the remote does not have, with commits, and sends them', async () => {
    const { path, branch } = await scratchWorktree();
    const head = await commitIn(path, 'docs/new.md', 'new\n');
    expect(await descriptionOf(path)).toMatch(/^local only/);
    expect(await git.push(path, branch)).toEqual({ kind: 'done' });
    expect(await refOf(remote('web-app'), branch)).toBe(head);
    expect(await descriptionOf(path)).not.toMatch(/local only|↑/);
  });

  it('makes a branch that tracked origin/main track the branch of the same name, and leaves main on the remote where it was', async () => {
    const { path, branch } = await scratchWorktree();
    await commitIn(path, 'docs/tracking.md', 'tracking\n');
    expect((await sandbox.git(path, 'rev-parse', '--abbrev-ref', `${branch}@{upstream}`)).trim()).toBe('origin/main');
    const mainBefore = await refOf(remote('web-app'), 'main');
    expect(await git.push(path, branch)).toEqual({ kind: 'done' });
    expect((await sandbox.git(path, 'rev-parse', '--abbrev-ref', `${branch}@{upstream}`)).trim()).toBe(`origin/${branch}`);
    expect(await refOf(remote('web-app'), 'main')).toBe(mainBefore);
    expect(await refOf(remote('web-app'), branch)).toBe(await refOf(path, 'HEAD'));
  });

  it('sends the branch it is told, not the one the worktree is on by then, and never main', async () => {
    const first = await scratchWorktree();
    const head = await commitIn(first.path, 'docs/first.md', 'first\n');
    // The worktree is on another branch by the click that confirms, as when the branch was switched in the terminal while the modal was open.
    const other = `ACME-298-other-${++scratchCount}`;
    await sandbox.git(first.path, 'switch', '--quiet', '-c', other);
    const mainBefore = await refOf(remote('web-app'), 'main');
    expect(await git.push(first.path, first.branch)).toEqual({ kind: 'done' });
    expect(await refOf(remote('web-app'), first.branch)).toBe(head);
    expect(await refOf(remote('web-app'), 'main')).toBe(mainBefore);
    await expect(sandbox.git(remote('web-app'), 'rev-parse', '--verify', '--quiet', `refs/heads/${other}`)).rejects.toThrow();
  });

  describe('a Push that git refuses because the remote is ahead', () => {
    it('fails, with the worktree at the same commit and the remote as the other person left it, and the output is read as a remote ahead', async () => {
      const { path, branch } = await scratchWorktree();
      await commitIn(path, 'docs/mine.md', 'mine\n');
      expect(await git.push(path, branch)).toEqual({ kind: 'done' });
      const theirs = await pushToRemote(branch, 'docs/theirs.md', 'theirs\n');
      const mine = await commitIn(path, 'docs/mine-again.md', 'again\n');
      // The tree has not fetched what the other person pushed, as when the window was open for a while.
      const result = await git.push(path, branch);
      if (result.kind !== 'failed') throw new Error('the Push was expected to fail');
      expect(result.output).toContain('[rejected]');
      expect(result.output).toContain(`${branch} -> ${branch} (fetch first)`);
      expect(await refOf(path, 'HEAD')).toBe(mine);
      expect(await refOf(remote('web-app'), branch)).toBe(theirs);
      const warning = pushRefused(targetOf(path), result);
      expect(warning.text).toBe('Push rejected: the remote has commits you do not have.');
      expect(warning.button).toBe('Show output');
      // The whole error is in the channel, with no `hint:` line.
      expect(warning.moreOutputLines ?? []).toContain(`error: failed to push some refs to '${remote('web-app')}'`);
      expect((warning.moreOutputLines ?? []).some((line) => line.startsWith('hint:'))).toBe(false);
    });

    it('reads a rejection of a remote that the tree already fetched as non-fast-forward', async () => {
      const { path, branch } = await scratchWorktree();
      await commitIn(path, 'docs/mine.md', 'mine\n');
      expect(await git.push(path, branch)).toEqual({ kind: 'done' });
      await pushToRemote(branch, 'docs/theirs.md', 'theirs\n');
      await git.fetch(path);
      await commitIn(path, 'docs/mine-again.md', 'again\n');
      const result = await git.push(path, branch);
      if (result.kind !== 'failed') throw new Error('the Push was expected to fail');
      expect(result.output).toContain('(non-fast-forward)');
      expect(pushRefused(targetOf(path), result).text).toBe('Push rejected: the remote has commits you do not have.');
    });
  });

  describe('a Push that fails for another reason', () => {
    it('fails with the error of git, and the remote stays as it was, when the remote does not exist', async () => {
      const { path, branch } = await scratchClone();
      await sandbox.git(path, 'remote', 'set-url', 'origin', join(folder, 'no-such-remote.git'));
      const result = await git.push(path, branch);
      if (result.kind !== 'failed') throw new Error('the Push was expected to fail');
      expect(result.output).toContain('does not appear to be a git repository');
      expect(pushRefused(targetOf(path), result).text).toMatch(/^Push failed in web-app \(201\)\. fatal: /);
    });

    it('fails with the output of a pre-push hook that refuses, and the remote does not get the branch', async () => {
      const { path, branch } = await scratchClone();
      await commitIn(path, 'docs/hooked.md', 'hooked\n');
      await writeFile(join(path, '.git/hooks/pre-push'), '#!/bin/sh\necho "lint failed" >&2\nexit 1\n');
      await chmod(join(path, '.git/hooks/pre-push'), 0o755);
      const result = await git.push(path, branch);
      expect(result).toEqual({ kind: 'failed', output: expect.stringContaining('lint failed') as string });
      if (result.kind !== 'failed') throw new Error('the Push was expected to fail');
      expect(pushRefused(targetOf(path), result).text).toBe('Push failed in web-app (201). lint failed');
      await expect(sandbox.git(remote('web-app'), 'rev-parse', '--verify', '--quiet', `refs/heads/${branch}`)).rejects.toThrow();
    });

    it('fails with nothing in all of the error when git exits 128 and writes nothing, and the notice says git failed', async () => {
      const env = await fakeGit(folder, 'exit 128', hermetic);
      const result = await createNodeGit({ env }).push(folder, BRANCH);
      expect(result).toEqual({ kind: 'failed', output: '' });
      expect(pushRefused(targetOf(folder), { output: '' }).text).toBe('Push failed in web-app (201). git failed');
    });

    it('fails, and does not throw, when git cannot run at all', async () => {
      const result = await createNodeGit({ env: { ...hermetic, PATH: join(folder, 'no-git-here') } }).push(folder, BRANCH);
      expect(result).toEqual({ kind: 'failed', output: expect.stringMatching(/\S/) as string });
    });
  });

  describe('the command', () => {
    /** The arguments git is called with, written by a git that says it worked. */
    async function argumentsOf(branch: string): Promise<string[]> {
      const log = join(folder, `push-arguments-${++scratchCount}.txt`);
      const env = await fakeGit(folder, `echo "prompt=$GIT_TERMINAL_PROMPT" > '${log}'\nfor argument in "$@"; do echo "$argument" >> '${log}'; done`, hermetic);
      expect(await createNodeGit({ env }).push(folder, branch)).toEqual({ kind: 'done' });
      return (await readFile(log, 'utf8')).trim().split('\n');
    }

    it('is exactly git push -u origin {branch}, with no option to force, and git never asks for a password', async () => {
      expect(await argumentsOf(BRANCH)).toEqual(['prompt=0', 'push', '-u', 'origin', BRANCH]);
    });

    it('keeps the prompt of git off even when the environment of the adapter turns it on', async () => {
      const log = join(folder, 'push-prompt.txt');
      const env = await fakeGit(folder, `echo "prompt=$GIT_TERMINAL_PROMPT" > '${log}'`, { ...hermetic, GIT_TERMINAL_PROMPT: '1' });
      await createNodeGit({ env }).push(folder, BRANCH);
      expect((await readFile(log, 'utf8')).trim()).toBe('prompt=0');
    });

    it('has no limit of time: a push that takes longer than the limit of the fetch is not stopped', async () => {
      const env = await fakeGit(folder, 'sleep 1', hermetic);
      expect(await createNodeGit({ env, fetchTimeoutMs: 100, previewTimeoutMs: 100, advanceTimeoutMs: 100 }).push(folder, BRANCH)).toEqual({ kind: 'done' });
    });
  });
});
