import { mkdir, mkdtemp, readFile, rm, writeFile, chmod } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { GIT_FAILED } from '../core/first-line.ts';
import { indicatorsOf } from '../core/indicators.ts';
import { pullRefused, type PullTarget } from '../core/pull.ts';
import { fakeGit } from './fake-git.ts';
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
  const descriptionOf = async (path: string): Promise<string> => indicatorsOf(await git.readWorktreeStatus(path), path).description;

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
    expect(await git.pull(path)).toEqual({ kind: 'failed', output: 'detached HEAD' });
    expect(await refOf(path, 'HEAD')).toBe(before);
  });

  describe('a Pull that git refuses', () => {
    const failed = async (path: string): Promise<{ output: string }> => {
      const result = await git.pull(path);
      if (result.kind !== 'failed') throw new Error('the Pull was expected to fail');
      return result;
    };
    const targetOf = (worktree: string): PullTarget => ({ worktree, repo: 'shared-types', shortKey: '202', key: 'ACME-202' });
    const staged = async (path: string): Promise<string> => (await sandbox.git(path, 'diff', '--cached', '--name-only')).trim();

    it('refuses with docs/filters.md created in ACME-202 and not added: the branch stays at its commit, the file stays as it is, and the error names the file', async () => {
      const worktree = acme202();
      const before = await refOf(worktree, 'HEAD');
      await mkdir(join(worktree, 'docs'), { recursive: true });
      await writeFile(join(worktree, 'docs/filters.md'), 'mine\n');
      try {
        const refusal = await failed(worktree);
        // The whole error, as git said it, and no line chosen: the first line and the file are both in it.
        expect(refusal.output.split('\n')[0]).toBe('error: The following untracked working tree files would be overwritten by merge:');
        expect(refusal.output.split('\n')).toContain('\tdocs/filters.md');
        expect(await refOf(worktree, 'HEAD')).toBe(before);
        expect(await readFile(join(worktree, 'docs/filters.md'), 'utf8')).toBe('mine\n');
        expect(await descriptionOf(worktree)).toBe('⇣4 from remote ●1');
      } finally {
        await rm(join(worktree, 'docs'), { recursive: true, force: true });
        await rewind(before);
      }
    });

    it('refuses with docs/filters.md created in ACME-202 and put in the stage: the branch stays at its commit, and the file stays as it is, on the disk and in the stage', async () => {
      const worktree = acme202();
      const before = await refOf(worktree, 'HEAD');
      await mkdir(join(worktree, 'docs'), { recursive: true });
      await writeFile(join(worktree, 'docs/filters.md'), 'mine\n');
      await sandbox.git(worktree, 'add', 'docs/filters.md');
      try {
        const refusal = await failed(worktree);
        // Git writes this one differently from the file that was not added.
        expect(refusal.output.split('\n')[0]).toBe('error: Your local changes to the following files would be overwritten by merge:');
        expect(refusal.output.split('\n')).toContain('\tdocs/filters.md');
        expect(await refOf(worktree, 'HEAD')).toBe(before);
        expect(await readFile(join(worktree, 'docs/filters.md'), 'utf8')).toBe('mine\n');
        expect(await staged(worktree)).toBe('docs/filters.md');
        expect(await sandbox.git(worktree, 'show', ':docs/filters.md')).toBe('mine');
      } finally {
        await sandbox.git(worktree, 'rm', '--quiet', '--cached', '--force', 'docs/filters.md');
        await rm(join(worktree, 'docs'), { recursive: true, force: true });
        await rewind(before);
      }
    });

    it('refuses src/filters.ts changed and not added, with a commit on the remote that changes it, with no configuration, with merge.autoStash=true and with --autostash in the options of the branch: nothing moves, and no stash is made', async () => {
      const worktree = acme202();
      const before = await refOf(worktree, 'HEAD');
      const remoteBefore = await refOf(remote('shared-types'), BRANCH);
      await pushToRemote('shared-types', BRANCH, 'src/filters.ts', "export type InvoiceFilter = 'all' | 'paid' | 'void';\n");
      await git.fetch(worktree);
      await writeFile(join(worktree, 'src/filters.ts'), '// my change\n');
      // The configuration of the clone of the sandbox, never the one of the user.
      const settings: { name: string; key?: string; value?: string }[] = [
        { name: 'with no configuration' },
        { name: 'with merge.autoStash=true', key: 'merge.autoStash', value: 'true' },
        { name: 'with --autostash in the options of the branch', key: `branch.${BRANCH}.mergeOptions`, value: '--autostash' },
      ];
      try {
        for (const { name, key, value } of settings) {
          if (key && value) await sandbox.git(worktree, 'config', key, value);
          try {
            const refusal = await failed(worktree);
            expect(refusal.output.split('\n')[0], name).toBe('error: Your local changes to the following files would be overwritten by merge:');
            expect(refusal.output.split('\n'), name).toContain('\tsrc/filters.ts');
            expect(await refOf(worktree, 'HEAD'), name).toBe(before);
            expect(await readFile(join(worktree, 'src/filters.ts'), 'utf8'), name).toBe('// my change\n');
            expect(await staged(worktree), name).toBe('');
            expect(await sandbox.git(worktree, 'stash', 'list'), name).toBe('');
            if (!key) {
              expect(pullRefused(targetOf(worktree), refusal).text).toBe('Pull failed in shared-types (202). error: Your local changes to the following files would be overwritten by merge:');
            }
          } finally {
            if (key) await sandbox.git(worktree, 'config', '--unset', key);
          }
        }
      } finally {
        await sandbox.git(worktree, 'checkout', '--quiet', '--', 'src/filters.ts');
        await sandbox.git(remote('shared-types'), 'update-ref', `refs/heads/${BRANCH}`, remoteBefore);
        await git.fetch(worktree);
        await rewind(before);
      }
    });

    it('refuses with a local commit that the remote does not have: no merge, no rebase, the branch stays at its commit, and the first line that is not a hint is the fatal one', async () => {
      const worktree = acme202();
      const original = await refOf(worktree, 'HEAD');
      await writeFile(join(worktree, 'local.txt'), 'local\n');
      await sandbox.git(worktree, 'add', 'local.txt');
      await sandbox.git(worktree, 'commit', '--quiet', '-m', 'Add a local file');
      const before = await refOf(worktree, 'HEAD');
      try {
        const refusal = await failed(worktree);
        expect(refusal.output.startsWith('hint:')).toBe(true);
        expect(refusal.output.endsWith('fatal: Not possible to fast-forward, aborting.')).toBe(true);
        expect(await refOf(worktree, 'HEAD')).toBe(before);
        expect((await sandbox.git(worktree, 'rev-list', '--merges', '--count', `${original}..HEAD`)).trim()).toBe('0');
        expect((await sandbox.git(worktree, 'rev-list', '--count', `${original}..HEAD`)).trim()).toBe('1');
        expect(await sandbox.git(worktree, 'rev-parse', '--git-path', 'rebase-merge').then((path) => readFile(join(worktree, path.trim())).then(() => true, () => false))).toBe(false);
        expect(await descriptionOf(worktree)).toBe('⇣4 from remote ↑1');
      } finally {
        await rewind(original);
      }
    });

    it('gives the output channel the folder and the first line, and then the error with the file that blocked it and with no hint, for docs/filters.md and for a local commit', async () => {
      const worktree = acme202();
      const before = await refOf(worktree, 'HEAD');
      await mkdir(join(worktree, 'docs'), { recursive: true });
      await writeFile(join(worktree, 'docs/filters.md'), 'mine\n');
      try {
        const blocked = pullRefused(targetOf(worktree), await failed(worktree));
        expect(blocked.outputLine).toBe(`${worktree}: error: The following untracked working tree files would be overwritten by merge:`);
        expect(blocked.moreOutputLines).toEqual([
          'error: The following untracked working tree files would be overwritten by merge:',
          '\tdocs/filters.md',
          'Please move or remove them before you merge.',
          'Aborting',
        ]);
      } finally {
        await rm(join(worktree, 'docs'), { recursive: true, force: true });
      }
      await writeFile(join(worktree, 'local.txt'), 'local\n');
      await sandbox.git(worktree, 'add', 'local.txt');
      await sandbox.git(worktree, 'commit', '--quiet', '-m', 'Add a local file');
      try {
        const diverged = pullRefused(targetOf(worktree), await failed(worktree));
        expect(diverged.text).toBe('Pull failed in shared-types (202). fatal: Not possible to fast-forward, aborting.');
        expect(diverged.outputLine).toBe(`${worktree}: fatal: Not possible to fast-forward, aborting.`);
        expect(diverged.moreOutputLines).toEqual(['fatal: Not possible to fast-forward, aborting.']);
      } finally {
        await rewind(before);
      }
    });
  });

  describe('the hooks of the repo, and the limit of time', () => {
    const hook = (): string => join(sandbox.reference('shared-types'), '.git/hooks/post-merge');
    const installHook = async (script: string): Promise<void> => {
      await writeFile(hook(), `#!/bin/sh\n${script}\n`);
      await chmod(hook(), 0o755);
    };

    it('runs the hook post-merge of the repo, with GIT_TERMINAL_PROMPT at 0 even when the environment says 1', async () => {
      const worktree = acme202();
      const before = await refOf(worktree, 'HEAD');
      const written = join(folder, 'prompt-of-the-hook');
      await installHook(`printf '%s' "$GIT_TERMINAL_PROMPT" > '${written}'`);
      try {
        const asking = createNodeGit({ env: { ...hermetic, GIT_TERMINAL_PROMPT: '1' } });
        expect(await asking.pull(worktree)).toEqual({ kind: 'pulled' });
        expect(await readFile(written, 'utf8')).toBe('0');
      } finally {
        await rm(hook(), { force: true });
        await rm(written, { force: true });
        await rewind(before);
      }
    });

    it('has no limit of time: a hook that takes longer than the limit of the fetch does not stop the Pull, which works', async () => {
      const worktree = acme202();
      const before = await refOf(worktree, 'HEAD');
      const written = join(folder, 'end-of-the-slow-hook');
      await installHook(`sleep 1\necho done > '${written}'`);
      try {
        const quick = createNodeGit({ env: hermetic, fetchTimeoutMs: 200 });
        expect(await quick.pull(worktree)).toEqual({ kind: 'pulled' });
        expect(await readFile(written, 'utf8')).toBe('done\n');
        expect(await refOf(worktree, 'HEAD')).toBe(await refOf(remote('shared-types'), BRANCH));
      } finally {
        await rm(hook(), { force: true });
        await rm(written, { force: true });
        await rewind(before);
      }
    });
  });

  it('runs git merge --ff-only --no-autostash origin/<branch> in the folder, and never lets git stop to ask for a password', async () => {
    const env = await fakeGit(folder, 'case "$1" in\n  branch) echo "ACME-202-filter-types" ;;\n  *) echo "prompt=$GIT_TERMINAL_PROMPT cwd=${PWD##*/} args=$*" >&2; exit 1 ;;\nesac', hermetic);
    const asked = createNodeGit({ env: { ...env, GIT_TERMINAL_PROMPT: '1' } });
    expect(await asked.pull(acme202())).toMatchObject({ kind: 'failed', output: 'prompt=0 cwd=shared-types args=merge --ff-only --no-autostash origin/ACME-202-filter-types' });
  });

  it('fails, and does not throw, when git cannot run at all', async () => {
    const without = createNodeGit({ env: { ...hermetic, PATH: join(folder, 'no-git-here') } });
    const result = await without.pull(acme202());
    expect(result).toEqual({ kind: 'failed', output: expect.stringMatching(/\S/) as string });
    // The message of the system says what happened, where git failed would say that git ran.
    expect(result).not.toMatchObject({ output: GIT_FAILED });
  });

  it('fails with nothing in all of the error when the merge exits 128 and git writes nothing', async () => {
    const env = await fakeGit(folder, 'case "$1" in\n  branch) echo "ACME-202-filter-types" ;;\n  *) exit 128 ;;\nesac', hermetic);
    expect(await createNodeGit({ env }).pull(acme202())).toEqual({ kind: 'failed', output: '' });
  });

  it('fails with nothing in all of the error when the reading of the branch exits 128 and git writes nothing', async () => {
    const env = await fakeGit(folder, 'exit 128', hermetic);
    expect(await createNodeGit({ env }).pull(acme202())).toEqual({ kind: 'failed', output: '' });
  });
});
