import { mkdir, mkdtemp, readFile, rm, writeFile, chmod } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { indicatorsOf } from '../core/indicators.ts';
import { createNodeGit } from './git.ts';

// The machine's git configuration never counts (CODING_STANDARDS.md 15).
const hermetic = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };

const BRANCH = 'ACME-202-filter-types';

describe('what the git adapter does to pull a worktree', () => {
  let folder: string;
  let sandbox: Sandbox;
  const git = createNodeGit({ env: hermetic });
  let scratchCount = 0;

  /** The worktree of ACME-202, 4 commits behind its own branch on the remote. The tests put it back where it was, as the sandbox takes long to build. */
  const acme202 = (): string => sandbox.worktree('ACME-200', 'ACME-202', 'shared-types');
  const remote = (repo: string): string => join(sandbox.remotes, `${repo}.git`);

  const refOf = (path: string, ref: string): Promise<string> => sandbox.git(path, 'rev-parse', ref).then((text) => text.trim());
  const descriptionOf = async (path: string): Promise<string> => indicatorsOf(await git.readWorktreeStatus(path)).description;

  /** Another person pushes a commit to a branch of the remote of the repo, from a clone of their own. Resolves with the new commit. */
  async function pushToRemote(repo: string, branch: string, file: string, text: string): Promise<string> {
    const other = join(folder, `${repo}-other-${++scratchCount}`);
    await sandbox.git(folder, 'clone', '--quiet', '--branch', branch, remote(repo), other);
    await mkdir(dirname(join(other, file)), { recursive: true });
    await writeFile(join(other, file), text);
    await sandbox.git(other, 'add', '-A');
    await sandbox.git(other, 'commit', '--quiet', '-m', `Change ${file}`);
    await sandbox.git(other, 'push', '--quiet', 'origin', `HEAD:${branch}`);
    return refOf(other, 'HEAD');
  }

  /** A worktree of shared-types of its own, at the commit ACME-202 is at, on a new branch that the remote has too, as ACME-202 had it before the 4 commits. */
  async function scratchWorktree(): Promise<{ path: string; branch: string }> {
    const branch = `ACME-299-scratch-${++scratchCount}`;
    const path = join(folder, branch);
    const reference = sandbox.reference('shared-types');
    await sandbox.git(reference, 'worktree', 'add', '--quiet', '--no-track', '-b', branch, path, 'origin/main');
    await sandbox.git(path, 'push', '--quiet', 'origin', `${branch}:${branch}`);
    await sandbox.git(path, 'branch', '--quiet', '--set-upstream-to', `origin/${branch}`);
    return { path, branch };
  }

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-git-pull-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  /** Puts ACME-202 back where the sandbox has it, 4 commits behind its branch on the remote, for the next test. */
  const rewind = async (to: string): Promise<void> => {
    await sandbox.git(acme202(), 'reset', '--quiet', '--hard', to);
  };

  it('starts with ACME-202 4 commits behind its own branch on the remote, so that there is something to pull', async () => {
    expect(await descriptionOf(acme202())).toBe('⇣4 from remote');
  });

  it('takes ACME-202 to the commit that the remote has for its branch, with no commit of its own, and the description of the row goes empty', async () => {
    const worktree = acme202();
    const before = await refOf(worktree, 'HEAD');
    const remoteTip = await refOf(remote('shared-types'), BRANCH);
    expect(remoteTip).not.toBe(before);
    try {
      expect(await git.pull(worktree)).toEqual({ kind: 'pulled' });
      expect(await refOf(worktree, 'HEAD')).toBe(remoteTip);
      // Nothing was created: the last commit is the last of the remote, and the 4 commits it was behind are the only ones that came in, none of them a merge.
      expect((await sandbox.git(worktree, 'rev-list', '--count', `${before}..HEAD`)).trim()).toBe('4');
      expect((await sandbox.git(worktree, 'rev-list', '--merges', '--count', `${before}..HEAD`)).trim()).toBe('0');
      expect(await descriptionOf(worktree)).toBe('');
      expect(await readFile(join(worktree, 'docs/filters.md'), 'utf8')).toBe('- filter\n- filter\n- filter\n- filter\n');
    } finally {
      await rewind(before);
    }
  });

  it('keeps a local change in src/filters.ts, which the 4 commits do not touch, as it was, and the description is ●1', async () => {
    const worktree = acme202();
    const before = await refOf(worktree, 'HEAD');
    await writeFile(join(worktree, 'src/filters.ts'), "export type InvoiceFilter = 'all' | 'paid' | 'mine';\n");
    try {
      expect(await descriptionOf(worktree)).toBe('⇣4 from remote ●1');
      expect(await git.pull(worktree)).toEqual({ kind: 'pulled' });
      expect(await readFile(join(worktree, 'src/filters.ts'), 'utf8')).toBe("export type InvoiceFilter = 'all' | 'paid' | 'mine';\n");
      expect(await refOf(worktree, 'HEAD')).toBe(await refOf(remote('shared-types'), BRANCH));
      expect(await descriptionOf(worktree)).toBe('●1');
    } finally {
      await sandbox.git(worktree, 'checkout', '--quiet', '--', 'src/filters.ts');
      await rewind(before);
    }
  });

  it('goes as far as the remote branch is when it is clicked, not as far as it was when the worktree was read: the sixth commit, and the row has no ⇣', async () => {
    const worktree = acme202();
    const before = await refOf(worktree, 'HEAD');
    const remoteBefore = await refOf(remote('shared-types'), BRANCH);
    expect(await descriptionOf(worktree)).toBe('⇣4 from remote');
    try {
      await pushToRemote('shared-types', BRANCH, 'docs/fifth.md', 'fifth\n');
      const sixth = await pushToRemote('shared-types', BRANCH, 'docs/sixth.md', 'sixth\n');
      // The fetch is of someone else, and the tree is not read again: the number the screen had is 4.
      await git.fetch(worktree);
      expect(await git.pull(worktree)).toEqual({ kind: 'pulled' });
      expect(await refOf(worktree, 'HEAD')).toBe(sixth);
      expect(await descriptionOf(worktree)).toBe('');
    } finally {
      // The remote goes back to its fourth commit, so that no other test depends on the order they run in.
      await sandbox.git(remote('shared-types'), 'update-ref', `refs/heads/${BRANCH}`, remoteBefore);
      await git.fetch(worktree);
      await rewind(before);
    }
  });

  it('goes to the branch the worktree is on when it is clicked, which git is asked for, and leaves the branches of the other worktrees alone', async () => {
    const first = await scratchWorktree();
    const second = await scratchWorktree();
    const tipOfFirst = await pushToRemote('shared-types', first.branch, 'docs/first.md', 'first\n');
    await pushToRemote('shared-types', second.branch, 'docs/second.md', 'second\n');
    await git.fetch(first.path);
    const secondBefore = await refOf(second.path, 'HEAD');
    expect(await git.pull(first.path)).toEqual({ kind: 'pulled' });
    expect(await refOf(first.path, 'HEAD')).toBe(tipOfFirst);
    expect(await refOf(second.path, 'HEAD')).toBe(secondBefore);
  });

  it('fails with detached HEAD, and changes nothing, in a worktree on no branch', async () => {
    const { path, branch } = await scratchWorktree();
    await pushToRemote('shared-types', branch, 'docs/one.md', 'one\n');
    await git.fetch(path);
    await sandbox.git(path, 'switch', '--quiet', '--detach');
    const before = await refOf(path, 'HEAD');
    expect(await git.pull(path)).toEqual({ kind: 'failed', detail: 'detached HEAD', output: 'detached HEAD' });
    expect(await refOf(path, 'HEAD')).toBe(before);
  });

  it('runs git merge --ff-only origin/<branch> in the folder, and never lets git stop to ask for a password', async () => {
    const bin = join(folder, 'bin-of-pull');
    await mkdir(bin, { recursive: true });
    await writeFile(join(bin, 'git'), '#!/bin/sh\ncase "$1" in\n  branch) echo "ACME-202-filter-types" ;;\n  *) echo "prompt=$GIT_TERMINAL_PROMPT cwd=${PWD##*/} args=$*" >&2; exit 1 ;;\nesac\n');
    await chmod(join(bin, 'git'), 0o755);
    const asked = createNodeGit({ env: { ...hermetic, PATH: bin, GIT_TERMINAL_PROMPT: '1' } });
    expect(await asked.pull(acme202())).toMatchObject({ kind: 'failed', detail: 'prompt=0 cwd=shared-types args=merge --ff-only origin/ACME-202-filter-types' });
  });

  it('fails, and does not throw, when git cannot run at all', async () => {
    const without = createNodeGit({ env: { ...hermetic, PATH: join(folder, 'no-git-here') } });
    expect(await without.pull(acme202())).toEqual({ kind: 'failed', detail: expect.stringMatching(/\S/) as string, output: expect.stringMatching(/\S/) as string });
  });
});
