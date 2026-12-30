import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { EXAMPLE_REFERENCES } from '../../sim/ports/example-references.ts';
import { GIT_FAILED } from '../core/git-failed.ts';
import { fakeGit } from './fake-git.ts';
import { createNodeGit } from './git.ts';

// The machine's git configuration never counts (CODING_STANDARDS.md 15).
const hermetic = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };

describe('the git adapter', () => {
  let folder: string;
  let sandbox: Sandbox;
  const git = createNodeGit({ env: hermetic });

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-git-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  describe('is the folder the root of a worktree?', () => {
    it('says yes for a worktree of the sandbox', async () => {
      expect(await git.isWorktreeRoot(sandbox.worktree('ACME-100', 'ACME-101', 'billing-api'))).toEqual({ root: true });
    });

    it('says no for an ordinary folder inside a worktree', async () => {
      expect(await git.isWorktreeRoot(join(sandbox.worktree('ACME-100', 'ACME-101', 'billing-api'), 'src'))).toEqual({ root: false });
    });

    it('says no for an ordinary folder inside a repo, like a versioned Stories folder', async () => {
      const inside = join(sandbox.reference('billing-api'), 'src');
      expect(await git.isWorktreeRoot(inside)).toEqual({ root: false });
    });

    it('says no for a folder outside any repo', async () => {
      expect(await git.isWorktreeRoot(sandbox.storiesRoot)).toEqual({ root: false });
      const plain = join(folder, 'plain');
      await mkdir(plain, { recursive: true });
      expect(await git.isWorktreeRoot(plain)).toEqual({ root: false });
    });

    it('says no for a folder with a fake .git folder or a fake .git file', async () => {
      const fakeFolder = join(folder, 'fake-folder');
      const fakeFile = join(folder, 'fake-file');
      await mkdir(join(fakeFolder, '.git'), { recursive: true });
      await mkdir(fakeFile, { recursive: true });
      await writeFile(join(fakeFile, '.git'), 'gitdir: /nowhere\n');
      expect(await git.isWorktreeRoot(fakeFolder)).toEqual({ root: false });
      expect(await git.isWorktreeRoot(fakeFile)).toEqual({ root: false });
    });

    it('says no for a fake .git folder inside a repo, where git looks further up', async () => {
      const fake = join(sandbox.reference('billing-api'), 'src', 'fake');
      await mkdir(join(fake, '.git'), { recursive: true });
      expect(await git.isWorktreeRoot(fake)).toEqual({ root: false });
    });

    it('says no for a bare repo and for the git folder of a repo, which have no work tree', async () => {
      expect(await git.isWorktreeRoot(join(sandbox.remotes, 'billing-api.git'))).toEqual({ root: false });
      expect(await git.isWorktreeRoot(join(sandbox.reference('billing-api'), '.git'))).toEqual({ root: false });
    });

    it('says no for a folder that does not exist', async () => {
      expect(await git.isWorktreeRoot(join(folder, 'missing')).then((reading) => reading.root)).toBe(false);
    });

    it('says no, and says why, when git cannot run at all', async () => {
      const without = createNodeGit({ env: { ...hermetic, PATH: join(folder, 'no-git-here') } });
      const reading = await without.isWorktreeRoot(sandbox.worktree('ACME-100', 'ACME-101', 'billing-api'));
      expect(reading.root).toBe(false);
      expect(reading.problem).toMatch(/\S/);
      // The message of the system says what happened, where git failed would say that git ran.
      expect(reading.problem).not.toBe(GIT_FAILED);
    });
  });

  describe('which branch is the worktree on?', () => {
    it('gives the name of the branch of a worktree of the sandbox', async () => {
      expect(await git.currentBranch(sandbox.worktree('ACME-100', 'ACME-101', 'billing-api'))).toEqual({ kind: 'branch', name: 'ACME-101-late-fee' });
    });

    it('says detached HEAD when the worktree is on no branch', async () => {
      const tree = sandbox.worktree('ACME-200', 'ACME-202', 'shared-types');
      await sandbox.git(tree, 'checkout', '--quiet', '--detach');
      expect(await git.currentBranch(tree)).toEqual({ kind: 'detachedHead' });
    });

    it('says it failed, with the first line of the error, when git fails', async () => {
      const plain = join(folder, 'plain');
      await mkdir(plain, { recursive: true });
      const reading = await git.currentBranch(plain);
      expect(reading).toEqual({ kind: 'failed', detail: expect.stringMatching(/^fatal: not a git repository/) as string });
      expect((reading as { detail: string }).detail).not.toContain('\n');
    });

    it('says it failed when git cannot run at all', async () => {
      const without = createNodeGit({ env: { ...hermetic, PATH: join(folder, 'no-git-here') } });
      const reading = await without.currentBranch(sandbox.worktree('ACME-100', 'ACME-101', 'billing-api'));
      expect(reading).toEqual({ kind: 'failed', detail: expect.stringMatching(/\S/) as string });
      expect(reading).not.toMatchObject({ detail: GIT_FAILED });
    });
  });

  describe('what does the clone say about itself?', () => {
    it('reads the branch the Reference is on, and the default branch from the repo itself: master for admin-tools and main for the others', async () => {
      const read = async (repo: string): Promise<unknown> => git.readReference(sandbox.reference(repo));
      expect(await read('admin-tools')).toMatchObject({ kind: 'repo', branch: { kind: 'branch', name: 'ACME-104-audit-log' }, defaultBranch: 'master' });
      for (const repo of ['billing-api', 'docs-site', 'legacy-reports', 'shared-types', 'web-app']) {
        expect(await read(repo), repo).toMatchObject({ kind: 'repo', branch: { kind: 'branch', name: 'main' }, defaultBranch: 'main' });
      }
    });

    it('says the clone is shallow for docs-site and for no other repo of the sandbox', async () => {
      const readings = await Promise.all(EXAMPLE_REFERENCES.map(async ({ name }) => ({ name, reading: await git.readReference(sandbox.reference(name)) })));
      expect(readings.filter(({ reading }) => reading.kind === 'repo' && reading.shallow).map(({ name }) => name)).toEqual(['docs-site']);
    });

    it('reads the six Reference of the sandbox as the example git of the simulator has them', async () => {
      for (const { name, reading } of EXAMPLE_REFERENCES) {
        expect(await git.readReference(sandbox.reference(name)), name).toEqual(reading);
      }
    });

    it('says detached HEAD when the Reference is on no branch, and gives the default all the same', async () => {
      const reference = sandbox.reference('web-app');
      await sandbox.git(reference, 'checkout', '--quiet', '--detach');
      try {
        expect(await git.readReference(reference)).toEqual({ kind: 'repo', branch: { kind: 'detachedHead' }, defaultBranch: 'main', localChanges: false, localCommits: 0, shallow: false });
      } finally {
        await sandbox.git(reference, 'checkout', '--quiet', 'main');
      }
    });

    it('says it is not a repo for a folder inside a clone, for one outside any repo and for one that does not exist', async () => {
      const plain = join(folder, 'plain-reference');
      await mkdir(plain, { recursive: true });
      expect(await git.readReference(join(sandbox.reference('billing-api'), 'src'))).toEqual({ kind: 'notARepo' });
      expect(await git.readReference(plain)).toEqual({ kind: 'notARepo' });
      expect(await git.readReference(join(folder, 'missing-reference'))).toEqual({ kind: 'notARepo' });
    });

    it('says it is not a repo for a path that is a file, not a folder', async () => {
      const file = join(folder, 'a-file');
      await writeFile(file, 'not a folder\n');
      expect(await git.readReference(file)).toEqual({ kind: 'notARepo' });
    });

    it('says the six Reference of the sandbox have no local changes', async () => {
      for (const { name } of EXAMPLE_REFERENCES) {
        expect(await git.readReference(sandbox.reference(name)), name).toMatchObject({ kind: 'repo', localChanges: false });
      }
    });

    describe('local changes', () => {
      const reference = (): string => sandbox.reference('billing-api');

      it('says there are local changes when a tracked file of a Reference on its default branch is changed', async () => {
        await writeFile(join(reference(), 'README.md'), '# billing-api, edited\n');
        try {
          expect(await git.readReference(reference())).toMatchObject({ kind: 'repo', branch: { kind: 'branch', name: 'main' }, defaultBranch: 'main', localChanges: true });
        } finally {
          await sandbox.git(reference(), 'checkout', '--quiet', '--', 'README.md');
        }
        expect(await git.readReference(reference())).toMatchObject({ localChanges: false });
      });

      it('says there are local changes for a new file that git does not track yet', async () => {
        const file = join(reference(), 'notes.txt');
        await writeFile(file, 'a new file\n');
        try {
          expect(await git.readReference(reference())).toMatchObject({ kind: 'repo', localChanges: true });
        } finally {
          await rm(file);
        }
      });

      it('says there are local changes for a file that is staged and for one that is deleted', async () => {
        const staged = join(reference(), 'staged.txt');
        await writeFile(staged, 'staged\n');
        await sandbox.git(reference(), 'add', 'staged.txt');
        try {
          expect(await git.readReference(reference())).toMatchObject({ localChanges: true });
        } finally {
          await sandbox.git(reference(), 'reset', '--quiet', '--', 'staged.txt');
          await rm(staged);
        }
        await rm(join(reference(), 'README.md'));
        try {
          expect(await git.readReference(reference())).toMatchObject({ localChanges: true });
        } finally {
          await sandbox.git(reference(), 'checkout', '--quiet', '--', 'README.md');
        }
      });

      it('does not count a file that the .gitignore of the repo ignores', async () => {
        const file = join(reference(), 'debug.log');
        const gitignore = join(reference(), '.gitignore');
        await writeFile(file, 'ignored\n');
        try {
          expect(await git.readReference(reference()), 'without the .gitignore the file counts').toMatchObject({ localChanges: true });
          // The .gitignore lists itself, so that it does not show up as a new file.
          await writeFile(gitignore, 'debug.log\n.gitignore\n');
          expect(await git.readReference(reference())).toMatchObject({ kind: 'repo', localChanges: false });
        } finally {
          await rm(file);
          await rm(gitignore, { force: true });
        }
      });

      it('says there are local changes and the branch together for a Reference that is off the default', async () => {
        const file = join(sandbox.reference('admin-tools'), 'scratch.txt');
        await writeFile(file, 'new\n');
        try {
          expect(await git.readReference(sandbox.reference('admin-tools'))).toMatchObject({
            branch: { kind: 'branch', name: 'ACME-104-audit-log' },
            defaultBranch: 'master',
            localChanges: true,
          });
        } finally {
          await rm(file);
        }
      });
    });

    describe('local commits', () => {
      const reference = (): string => sandbox.reference('billing-api');

      it('says the six Reference of the sandbox have no local commits', async () => {
        for (const { name } of EXAMPLE_REFERENCES) {
          expect(await git.readReference(sandbox.reference(name)), name).toMatchObject({ kind: 'repo', localCommits: 0 });
        }
      });

      it('counts the commits of the default branch that the origin/main it kept does not have, and none once the commits are gone', async () => {
        await writeFile(join(reference(), 'notes.txt'), 'first\n');
        await sandbox.git(reference(), 'add', 'notes.txt');
        await sandbox.git(reference(), 'commit', '--quiet', '-m', 'Add the notes');
        try {
          expect(await git.readReference(reference())).toMatchObject({ kind: 'repo', branch: { kind: 'branch', name: 'main' }, defaultBranch: 'main', localChanges: false, localCommits: 1 });
          await writeFile(join(reference(), 'notes.txt'), 'second\n');
          await sandbox.git(reference(), 'commit', '--quiet', '-a', '-m', 'Edit the notes');
          expect(await git.readReference(reference())).toMatchObject({ localCommits: 2 });
        } finally {
          await sandbox.git(reference(), 'reset', '--quiet', '--hard', 'origin/main');
        }
        expect(await git.readReference(reference())).toMatchObject({ localChanges: false, localCommits: 0 });
      });

      it('counts no commit for a Reference off the default, which is in alert already, even with a commit that the remote does not have', async () => {
        const tools = sandbox.reference('admin-tools');
        await writeFile(join(tools, 'notes.txt'), 'first\n');
        await sandbox.git(tools, 'add', 'notes.txt');
        await sandbox.git(tools, 'commit', '--quiet', '-m', 'Add the notes');
        try {
          expect(await git.readReference(tools)).toMatchObject({ kind: 'repo', branch: { kind: 'branch', name: 'ACME-104-audit-log' }, defaultBranch: 'master', localCommits: 0 });
        } finally {
          await sandbox.git(tools, 'reset', '--quiet', '--hard', 'HEAD~1');
        }
      });

      it('counts no commit for a Reference on no branch', async () => {
        const detached = join(folder, 'detached-commits');
        await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, 'web-app.git'), detached);
        await sandbox.git(detached, 'switch', '--quiet', '--detach');
        await writeFile(join(detached, 'notes.txt'), 'first\n');
        await sandbox.git(detached, 'add', 'notes.txt');
        await sandbox.git(detached, 'commit', '--quiet', '-m', 'Add the notes');
        expect(await git.readReference(detached)).toMatchObject({ kind: 'repo', branch: { kind: 'detachedHead' }, localCommits: 0 });
      });

      it('counts no commit for a clone that does not know its default branch', async () => {
        const target = join(folder, 'unknown-default-commits');
        await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, 'web-app.git'), target);
        await writeFile(join(target, 'notes.txt'), 'first\n');
        await sandbox.git(target, 'add', 'notes.txt');
        await sandbox.git(target, 'commit', '--quiet', '-m', 'Add the notes');
        await sandbox.git(target, 'remote', 'set-head', 'origin', '--delete');
        await sandbox.git(target, 'update-ref', '-d', 'refs/remotes/origin/main');
        expect(await git.readReference(target)).toMatchObject({ kind: 'repo', defaultBranch: undefined, localCommits: 0 });
      });
    });

    describe('a clone that does not say the default branch of its remote', () => {
      /** A clone of a repo of the sandbox in its own folder, with the remote that it came from gone: only what the clone kept is left. */
      async function lonelyClone(repo: string, name: string): Promise<string> {
        const remote = join(folder, `${name}-remote.git`);
        const target = join(folder, name);
        await sandbox.git(folder, 'clone', '--quiet', '--bare', join(sandbox.remotes, `${repo}.git`), remote);
        await sandbox.git(folder, 'clone', '--quiet', remote, target);
        await rm(remote, { recursive: true, force: true });
        return target;
      }

      it('says main when the clone kept origin/main, with the remote gone', async () => {
        const target = await lonelyClone('web-app', 'no-head-main');
        await sandbox.git(target, 'remote', 'set-head', 'origin', '--delete');
        expect(await git.readReference(target)).toEqual({ kind: 'repo', branch: { kind: 'branch', name: 'main' }, defaultBranch: 'main', localChanges: false, localCommits: 0, shallow: false });
      });

      it('says master when the clone kept origin/master and not origin/main', async () => {
        const target = await lonelyClone('admin-tools', 'no-head-master');
        await sandbox.git(target, 'remote', 'set-head', 'origin', '--delete');
        expect(await git.readReference(target)).toMatchObject({ kind: 'repo', branch: { kind: 'branch', name: 'master' }, defaultBranch: 'master' });
      });

      it('says main when the clone kept both origin/main and origin/master', async () => {
        const target = await lonelyClone('web-app', 'no-head-both');
        await sandbox.git(target, 'remote', 'set-head', 'origin', '--delete');
        await sandbox.git(target, 'update-ref', 'refs/remotes/origin/master', 'refs/remotes/origin/main');
        expect(await git.readReference(target)).toMatchObject({ defaultBranch: 'main' });
      });

      it('has no default branch when the clone kept neither origin/main nor origin/master, and that is a reading and not a failure', async () => {
        const target = await lonelyClone('web-app', 'no-head-none');
        await sandbox.git(target, 'remote', 'set-head', 'origin', '--delete');
        await sandbox.git(target, 'update-ref', '-d', 'refs/remotes/origin/main');
        expect(await git.readReference(target)).toEqual({ kind: 'repo', branch: { kind: 'branch', name: 'main' }, defaultBranch: undefined, localChanges: false, localCommits: 0, shallow: false });
      });

      it('prefers what the clone says over main and master', async () => {
        const target = await lonelyClone('admin-tools', 'head-develop');
        await sandbox.git(target, 'update-ref', 'refs/remotes/origin/develop', 'refs/remotes/origin/master');
        await sandbox.git(target, 'remote', 'set-head', 'origin', 'develop');
        expect(await git.readReference(target)).toMatchObject({ defaultBranch: 'develop' });
      });

      it('reads the default of the sandbox from a clone whose remote was deleted, without asking the remote', async () => {
        const target = await lonelyClone('billing-api', 'no-remote');
        expect(await git.readReference(target)).toMatchObject({ kind: 'repo', defaultBranch: 'main' });
      });
    });

    describe('a clone whose status is longer than 1 MB', () => {
      it('says repo, with local changes, when the status writes more than 1 MB', async () => {
        // A git of a Reference on its default branch: the other requests answer as such a clone. The status is 40 000 lines of about 40 bytes each, more than the 1 MB that Node allows a child process unless it is told otherwise.
        const body = [
          'case "$1" in',
          '  branch) echo main ;;',
          '  symbolic-ref) echo origin/main ;;',
          '  show-ref) exit 0 ;;',
          '  rev-parse) case "$2" in --show-toplevel) pwd -P ;; *) echo false ;; esac ;;',
          "  rev-list) printf '0\\t0\\n' ;;",
          "  --no-optional-locks) seq 1 40000 | sed 's|^|?? a-long-folder-of-new-files/file-|; s|$|.txt|' ;;",
          'esac',
        ].join('\n');
        const reading = await createNodeGit({ env: await fakeGit(folder, body, hermetic) }).readReference(sandbox.reference('billing-api'));
        expect(reading).toEqual({ kind: 'repo', branch: { kind: 'branch', name: 'main' }, defaultBranch: 'main', localChanges: true, localCommits: 0, shallow: false });
      });
    });

    describe('when git fails', () => {
      it('says it failed, with the first line of the error, for a clone that git confirmed and then could not read', async () => {
        const target = join(folder, 'broken-index');
        await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, 'web-app.git'), target);
        await writeFile(join(target, '.git', 'index'), 'garbage\n');
        const reading = await git.readReference(target);
        expect(reading).toEqual({ kind: 'failed', detail: expect.stringMatching(/^fatal: .*index/) as string });
        expect((reading as { detail: string }).detail).not.toContain('\n');
      });

      it('says it failed when git cannot run at all, for a folder that is there', async () => {
        const without = createNodeGit({ env: { ...hermetic, PATH: join(folder, 'no-git-here') } });
        const reading = await without.readReference(sandbox.reference('billing-api'));
        expect(reading).toEqual({ kind: 'failed', detail: expect.stringMatching(/\S/) as string });
        expect(reading).not.toMatchObject({ detail: GIT_FAILED });
      });

      it('says not a repo, and not failed, for a folder that is not there even when git cannot run', async () => {
        const without = createNodeGit({ env: { ...hermetic, PATH: join(folder, 'no-git-here') } });
        expect(await without.readReference(join(folder, 'missing-reference'))).toEqual({ kind: 'notARepo' });
      });
    });
  });

  describe('a reading when git exits 128 and writes nothing', () => {
    const mute = async (body = 'exit 128') => createNodeGit({ env: await fakeGit(folder, body, hermetic) });
    const worktree = (): string => sandbox.worktree('ACME-100', 'ACME-101', 'billing-api');

    it.each([
      ['the branch', async () => (await mute()).currentBranch(worktree())],
      ['the status of a worktree', async () => (await mute()).readWorktreeStatus(worktree())],
      ['a file in the last commit', async () => (await mute()).readCommittedFile(worktree(), 'src/late-fee.ts')],
      ['the time of the last fetch', async () => (await mute()).readLastFetch(worktree())],
      ['the folders of git of a worktree', async () => (await mute()).worktreeGitFolders(worktree())],
      // A git that says the folder is the root of a worktree, and fails with nothing to say on the rest.
      ['the Reference', async () => (await mute('case "$1 $2" in\n  "rev-parse --show-toplevel") pwd -P ;;\n  *) exit 128 ;;\nesac')).readReference(sandbox.reference('billing-api'))],
    ])('says git failed for %s', async (_reading, read) => {
      expect(await read()).toMatchObject({ detail: GIT_FAILED });
    });
  });
});
