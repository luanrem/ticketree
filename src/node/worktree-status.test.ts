import { mkdir, mkdtemp, readFile, rename, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { EXAMPLE_WORKTREES } from '../../sim/ports/example-worktrees.ts';
import { indicatorsOf } from '../core/indicators.ts';
import type { WorktreeStatus } from '../core/ports.ts';
import { createNodeGit } from './git.ts';

// The machine's git configuration never counts (CODING_STANDARDS.md 15).
const hermetic = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };

describe('what the git adapter says about a worktree', () => {
  let folder: string;
  let sandbox: Sandbox;
  const git = createNodeGit({ env: hermetic });
  let scratchCount = 0;

  const acme101 = (): string => sandbox.worktree('ACME-100', 'ACME-101', 'billing-api');
  const acme201 = (): string => sandbox.worktree('ACME-200', 'ACME-201', 'web-app');
  const acme202 = (): string => sandbox.worktree('ACME-200', 'ACME-202', 'shared-types');

  /** The indicators the screen would show for the worktree, as the core makes them from what the adapter read. */
  async function descriptionOf(path: string): Promise<string> {
    return indicatorsOf(await git.readWorktreeStatus(path)).description;
  }

  /** A worktree of billing-api of its own, on a new branch at origin/main that was never pushed, so that a test may change it as it likes. */
  async function scratchWorktree(): Promise<string> {
    const name = `scratch-${++scratchCount}`;
    const path = join(folder, name);
    await sandbox.git(sandbox.reference('billing-api'), 'worktree', 'add', '--quiet', '--no-track', '-b', name, path, 'origin/main');
    return path;
  }

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-worktree-status-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  describe('the three worktrees of the sandbox', () => {
    it('says ↓3 ●2 for the Sub-task ACME-101, 3 commits behind main with 2 files staged', async () => {
      expect(await descriptionOf(acme101())).toBe('↓3 ●2');
    });

    it('says ↓5 ↑2 for the Sub-task ACME-201, 5 commits behind main and 2 commits not pushed', async () => {
      expect(await descriptionOf(acme201())).toBe('↓5 ↑2');
    });

    it('says ⇣4 from remote for the Sub-task ACME-202, 4 commits behind its own remote branch and level with main', async () => {
      expect(await descriptionOf(acme202())).toBe('⇣4 from remote');
    });

    it('reads the three worktrees as the example git of the simulator has them', async () => {
      for (const { path, status } of EXAMPLE_WORKTREES) {
        const [, story, subtask, repo] = path.split('/');
        expect(await git.readWorktreeStatus(sandbox.worktree(story ?? '', subtask ?? '', repo ?? '')), path).toEqual(status);
      }
    });

    it('says the same with the folders of the remotes gone from the disk, because nothing asks the remote', async () => {
      const gone = `${sandbox.remotes}-gone`;
      await rename(sandbox.remotes, gone);
      try {
        expect([await descriptionOf(acme101()), await descriptionOf(acme201()), await descriptionOf(acme202())]).toEqual(['↓3 ●2', '↓5 ↑2', '⇣4 from remote']);
      } finally {
        await rename(gone, sandbox.remotes);
      }
    });

    it('does not write the index of the worktree: the same content and the same modification time after a reading', async () => {
      const tree = acme101();
      const index = join(await sandbox.git(tree, 'rev-parse', '--absolute-git-dir'), 'index');
      // A file touched with no change of content makes the index stale: a git that may write would refresh it, and that is the write that must not happen.
      const when = new Date(Date.UTC(2026, 10, 2));
      await utimes(join(tree, 'README.md'), when, when);
      const [before, modifiedBefore] = [await readFile(index), (await stat(index)).mtimeMs];
      await git.readWorktreeStatus(tree);
      const [after, modifiedAfter] = [await readFile(index), (await stat(index)).mtimeMs];
      expect(after.equals(before)).toBe(true);
      expect(modifiedAfter).toBe(modifiedBefore);
    });
  });

  describe('the facts it reads', () => {
    it('says the branch, main as the default, the counts and that the remote has the branch, for ACME-101', async () => {
      expect(await git.readWorktreeStatus(acme101())).toEqual({
        kind: 'read',
        branch: { kind: 'branch', name: 'ACME-101-late-fee' },
        defaultBranch: 'main',
        behindDefault: 3,
        behindRemote: 0,
        unpushed: 0,
        localOnly: false,
        localChanges: 2,
        shallow: false,
      });
    });

    it('says local only for a branch that the remote has not got, with no new commit, and no commit not pushed', async () => {
      expect(await git.readWorktreeStatus(await scratchWorktree())).toMatchObject({ localOnly: true, unpushed: 0, behindRemote: 0 });
    });
  });

  describe('a branch that was never pushed', () => {
    it('says local only for a branch made in the sandbox and never pushed, with no ↑', async () => {
      const tree = await scratchWorktree();
      const description = await descriptionOf(tree);
      expect(description).toBe('local only');
      expect(description).not.toContain('↑');
    });

    it('says local only and no ↑ also with commits that no branch of the remote has, because the ↑ gives way to local only', async () => {
      const tree = await scratchWorktree();
      await writeFile(join(tree, 'notes.txt'), 'new\n');
      await sandbox.git(tree, 'add', 'notes.txt');
      await sandbox.git(tree, 'commit', '--quiet', '-m', 'Add the notes');
      expect(await git.readWorktreeStatus(tree)).toMatchObject({ localOnly: true, unpushed: 1 });
      expect(await descriptionOf(tree)).toBe('local only');
    });
  });

  describe('a worktree of a shallow clone', () => {
    /** A worktree of docs-site, which the sandbox clones with --depth=1, on a new branch at origin/main. */
    async function shallowWorktree(): Promise<string> {
      const path = join(folder, `shallow-${++scratchCount}`);
      await sandbox.git(sandbox.reference('docs-site'), 'worktree', 'add', '--quiet', '--no-track', '-b', `shallow-${scratchCount}`, path, 'origin/main');
      return path;
    }

    it('says shallow, and no ↓, no ⇣ and no local only, with the label in attention', async () => {
      const tree = await shallowWorktree();
      expect(await git.readWorktreeStatus(tree)).toMatchObject({ kind: 'read', shallow: true });
      expect(indicatorsOf(await git.readWorktreeStatus(tree))).toEqual({
        description: 'shallow',
        severity: 'attention',
        tooltip: ['Shallow clone: behind counts unavailable'],
      });
    });

    it('says ●1 shallow with a commit not pushed and a changed file, with no ↑ and no local only', async () => {
      const tree = await shallowWorktree();
      await writeFile(join(tree, 'extra.md'), '# Extra\n');
      await sandbox.git(tree, 'add', 'extra.md');
      await sandbox.git(tree, 'commit', '--quiet', '-m', 'Add the extra page');
      await writeFile(join(tree, 'index.md'), '# Docs, edited\n');
      expect(await descriptionOf(tree)).toBe('●1 shallow');
    });
  });

  describe('a worktree of a repo whose default branch is not main', () => {
    /** A worktree of admin-tools, which is 1 commit behind its default after the remote gets one more commit. */
    async function behindWorktree(): Promise<string> {
      const other = join(folder, `admin-tools-other-${++scratchCount}`);
      await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, 'admin-tools.git'), other);
      await writeFile(join(other, 'src/audit.ts'), 'export const audit = "more";\n');
      await sandbox.git(other, 'commit', '--quiet', '-am', 'Audit more');
      await sandbox.git(other, 'push', '--quiet', 'origin', 'master');
      const reference = sandbox.reference('admin-tools');
      const before = await sandbox.git(reference, 'rev-parse', 'origin/master');
      await sandbox.git(reference, 'fetch', '--quiet', 'origin');
      const path = join(folder, `admin-tools-tree-${scratchCount}`);
      await sandbox.git(reference, 'worktree', 'add', '--quiet', '--no-track', '-b', `admin-tools-${scratchCount}`, path, before);
      return path;
    }

    it('ends the tooltip of the ↓ in behind master, with the name of the default read from the repo', async () => {
      const tree = await behindWorktree();
      const indicators = indicatorsOf(await git.readWorktreeStatus(tree));
      expect(indicators.description).toBe('↓1 local only');
      expect(indicators.tooltip[0]).toMatch(/behind master$/);
    });

    it('takes whatever name the clone says, so that trunk says trunk', async () => {
      const target = join(folder, 'trunk-clone');
      await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, 'web-app.git'), target);
      await sandbox.git(target, 'update-ref', 'refs/remotes/origin/trunk', 'refs/remotes/origin/main~1');
      await sandbox.git(target, 'remote', 'set-head', 'origin', 'trunk');
      await sandbox.git(target, 'update-ref', 'refs/remotes/origin/feature-x', 'refs/remotes/origin/main');
      expect(await git.readWorktreeStatus(target)).toMatchObject({ defaultBranch: 'trunk', behindDefault: 0 });
      await sandbox.git(target, 'reset', '--quiet', '--hard', 'HEAD~2');
      expect(indicatorsOf(await git.readWorktreeStatus(target)).tooltip[0]).toMatch(/commits? behind trunk$/);
    });
  });

  describe('a clone that does not know its default branch', () => {
    async function unknownDefault(name: string): Promise<string> {
      const target = join(folder, name);
      await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, 'web-app.git'), target);
      await sandbox.git(target, 'remote', 'set-head', 'origin', '--delete');
      await sandbox.git(target, 'update-ref', '-d', 'refs/remotes/origin/main');
      return target;
    }

    it('has no ↓, no color for it, and the tooltip line in the place of the ↓, and that is not a failure', async () => {
      const target = await unknownDefault('unknown-default');
      expect(await git.readWorktreeStatus(target)).toMatchObject({ kind: 'read', defaultBranch: undefined, behindDefault: 0 });
      expect(indicatorsOf(await git.readWorktreeStatus(target))).toEqual({
        description: 'local only',
        severity: undefined,
        tooltip: ['Default branch unknown: behind count unavailable', 'Branch not on the remote yet'],
      });
    });
  });

  describe('a worktree on a detached HEAD', () => {
    /** A worktree of billing-api detached at the commit of ACME-101, which is 3 commits behind main. */
    async function detachedWorktree(): Promise<string> {
      const path = join(folder, `detached-${++scratchCount}`);
      const head = await sandbox.git(acme101(), 'rev-parse', 'HEAD');
      await sandbox.git(sandbox.reference('billing-api'), 'worktree', 'add', '--quiet', '--detach', path, head);
      return path;
    }

    it('says the branch is detached, and is not a failure', async () => {
      expect(await git.readWorktreeStatus(await detachedWorktree())).toMatchObject({ kind: 'read', branch: { kind: 'detachedHead' }, localOnly: false, behindRemote: 0 });
    });

    it('has ↓, ↑ and ● and has no ⇣ and no local only', async () => {
      const tree = await detachedWorktree();
      await writeFile(join(tree, 'notes.txt'), 'new\n');
      await sandbox.git(tree, 'add', 'notes.txt');
      await sandbox.git(tree, 'commit', '--quiet', '-m', 'Add the notes');
      await writeFile(join(tree, 'README.md'), '# edited\n');
      expect(await descriptionOf(tree)).toBe('↓3 ↑1 ●1');
    });
  });

  describe('a worktree that git cannot read', () => {
    it('says it failed, with the first line of the error of git, when the index of the worktree is corrupt', async () => {
      const tree = await scratchWorktree();
      await writeFile(join(await sandbox.git(tree, 'rev-parse', '--absolute-git-dir'), 'index'), 'garbage\n');
      const status = await git.readWorktreeStatus(tree);
      expect(status).toEqual({ kind: 'failed', detail: expect.stringMatching(/^fatal: .*index/) as string });
      expect((status as { detail: string }).detail).not.toContain('\n');
    });
  });

  describe('local changes', () => {
    it('counts a new file that git does not track yet', async () => {
      const tree = await scratchWorktree();
      await writeFile(join(tree, 'notes.txt'), 'new\n');
      expect(await git.readWorktreeStatus(tree)).toMatchObject({ localChanges: 1 });
    });

    it('counts each of the 5 files of a new folder, and not the folder as one', async () => {
      const tree = await scratchWorktree();
      await mkdir(join(tree, 'docs/new'), { recursive: true });
      for (const name of ['a', 'b', 'c', 'd', 'e']) await writeFile(join(tree, 'docs/new', `${name}.md`), `${name}\n`);
      expect(await git.readWorktreeStatus(tree)).toMatchObject({ localChanges: 5 });
    });

    it('does not count a file that the .gitignore ignores', async () => {
      const tree = await scratchWorktree();
      await writeFile(join(tree, '.gitignore'), 'debug.log\n');
      await sandbox.git(tree, 'add', '.gitignore');
      await sandbox.git(tree, 'commit', '--quiet', '-m', 'Ignore the debug log');
      await writeFile(join(tree, 'debug.log'), 'ignored\n');
      expect(await git.readWorktreeStatus(tree)).toMatchObject({ localChanges: 0 });
      await writeFile(join(tree, 'notes.txt'), 'new\n');
      expect(await git.readWorktreeStatus(tree)).toMatchObject({ localChanges: 1 });
    });

    it('counts a file once whether it is staged, changed after that, or both', async () => {
      const tree = await scratchWorktree();
      await writeFile(join(tree, 'README.md'), '# edited\n');
      expect(await git.readWorktreeStatus(tree), 'changed, not staged').toMatchObject({ localChanges: 1 });
      await sandbox.git(tree, 'add', 'README.md');
      expect(await git.readWorktreeStatus(tree), 'staged').toMatchObject({ localChanges: 1 });
      await writeFile(join(tree, 'README.md'), '# edited again\n');
      expect(await git.readWorktreeStatus(tree), 'staged, then changed again').toMatchObject({ localChanges: 1 });
    });

    it('counts a renamed file once', async () => {
      const tree = await scratchWorktree();
      await sandbox.git(tree, 'mv', 'README.md', 'READ-ME.md');
      expect(await git.readWorktreeStatus(tree)).toMatchObject({ localChanges: 1 });
    });

    it('still counts a new file when the repo has status.showUntrackedFiles=no', async () => {
      const target = join(folder, 'untracked-off');
      await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, 'billing-api.git'), target);
      await sandbox.git(target, 'config', 'status.showUntrackedFiles', 'no');
      await writeFile(join(target, 'notes.txt'), 'new\n');
      expect(await sandbox.git(target, 'status', '--porcelain'), 'the setting hides the file from a plain status').toBe('');
      expect(await git.readWorktreeStatus(target)).toMatchObject({ localChanges: 1 });
    });
  });

  it('says it failed, with the first line of the error, when git cannot run at all', async () => {
    const without = createNodeGit({ env: { ...hermetic, PATH: join(folder, 'no-git-here') } });
    const status: WorktreeStatus = await without.readWorktreeStatus(acme101());
    expect(status).toEqual({ kind: 'failed', detail: expect.stringMatching(/\S/) as string });
  });
});
