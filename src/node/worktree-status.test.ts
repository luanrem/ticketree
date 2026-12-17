import { mkdir, mkdtemp, readdir, readFile, realpath, rename, rm, stat, symlink, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { EXAMPLE_WORKTREES, mergingInConflict } from '../../sim/ports/example-worktrees.ts';
import { GIT_FAILED } from '../core/first-line.ts';
import { indicatorsOf } from '../core/indicators.ts';
import type { ChangedFile, WorktreeStatus } from '../core/ports.ts';
import { worktreesToRead } from '../core/worktree-watch.ts';
import { fakeGit } from './fake-git.ts';
import { createNodeGit } from './git.ts';

// The machine's git configuration never counts (CODING_STANDARDS.md 15).
const hermetic = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };

const WHOLE_COMMIT = /^[0-9a-f]{40}$/;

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
    return indicatorsOf(await git.readWorktreeStatus(path), path).description;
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
        // The commits of the sandbox change with each build, so what is told is that they are two whole commits, as the example has; "the facts it reads" tells which ones.
        expect(await git.readWorktreeStatus(sandbox.worktree(story ?? '', subtask ?? '', repo ?? '')), path).toEqual({ ...status, commit: expect.stringMatching(WHOLE_COMMIT) as string, defaultCommit: expect.stringMatching(WHOLE_COMMIT) as string });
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
        commit: await sandbox.git(acme101(), 'rev-parse', 'HEAD'),
        defaultCommit: await sandbox.git(acme101(), 'rev-parse', 'origin/main'),
        behindDefault: 3,
        behindRemote: 0,
        unpushed: 0,
        localOnly: false,
        localChanges: [
          { path: 'src/late-fee.test.ts', oldPath: undefined, code: 'A ' },
          { path: 'src/late-fee.ts', oldPath: undefined, code: 'M ' },
        ],
        shallow: false,
        merging: false,
        huskyCommitted: true,
        huskyGenerated: true,
        hooksPath: '.husky/_',
        lockfiles: ['yarn.lock'],
        dependenciesCommitted: false,
      });
    });

    it('says no changed file for ACME-202, which has no local change', async () => {
      expect(await git.readWorktreeStatus(acme202())).toMatchObject({ localChanges: [] });
    });

    it('says local only for a branch that the remote has not got, with no new commit, and no commit not pushed', async () => {
      expect(await git.readWorktreeStatus(await scratchWorktree())).toMatchObject({ localOnly: true, unpushed: 0, behindRemote: 0 });
    });
  });

  describe('the commit hooks of the repo', () => {
    it('says ACME-201 of web-app has .husky in its last commit, the generated folder and core.hooksPath .husky/_, read from the clone', async () => {
      expect(await git.readWorktreeStatus(acme201())).toMatchObject({ huskyCommitted: true, huskyGenerated: true, hooksPath: '.husky/_' });
    });

    it('says ACME-202 of shared-types has no .husky, no generated folder and no core.hooksPath, and that is not a failure', async () => {
      expect(await git.readWorktreeStatus(acme202())).toMatchObject({ kind: 'read', huskyCommitted: false, huskyGenerated: false, hooksPath: undefined });
    });

    it('does not count the generated folder in the ●: ACME-101 keeps its two changed files', async () => {
      expect(await git.readWorktreeStatus(acme101())).toMatchObject({ huskyGenerated: true, localChanges: [{ path: 'src/late-fee.test.ts' }, { path: 'src/late-fee.ts' }] });
    });

    it('says ↓3 ●2 hooks missing for ACME-101 with the generated folder deleted, and ↓3 ●2 with it back', async () => {
      const generated = join(acme101(), '.husky/_');
      await rm(generated, { recursive: true });
      try {
        expect(await descriptionOf(acme101())).toBe('↓3 ●2 hooks missing');
      } finally {
        await mkdir(generated);
        await writeFile(join(generated, '.gitignore'), '*\n');
      }
      expect(await descriptionOf(acme101())).toBe('↓3 ●2');
    });

    it('says ↓3 ●2 hooks missing for ACME-101 with core.hooksPath taken out of the clone of billing-api', async () => {
      const reference = sandbox.reference('billing-api');
      await sandbox.git(reference, 'config', '--unset', 'core.hooksPath');
      try {
        expect(await git.readWorktreeStatus(acme101())).toMatchObject({ huskyGenerated: true, hooksPath: undefined });
        expect(await descriptionOf(acme101())).toBe('↓3 ●2 hooks missing');
      } finally {
        await sandbox.git(reference, 'config', 'core.hooksPath', '.husky/_');
      }
    });

    it('says local only hooks missing for a new worktree of billing-api at origin/main, which has no generated folder', async () => {
      const tree = await scratchWorktree();
      expect(await git.readWorktreeStatus(tree)).toMatchObject({ huskyCommitted: true, huskyGenerated: false, hooksPath: '.husky/_' });
      expect(await descriptionOf(tree)).toBe('local only hooks missing');
    });

    it('fails the whole reading when the disk fails at the generated folder in another way than a folder that is not there', async () => {
      const tree = await scratchWorktree();
      // A link to itself: `stat` fails with ELOOP, which is neither ENOENT nor ENOTDIR.
      await symlink('_', join(tree, '.husky/_'));
      const reading = await git.readWorktreeStatus(tree);
      expect(reading.kind).toBe('failed');
      expect(reading.kind === 'failed' && reading.detail).toMatch(/^ELOOP/);
    });

    it.each([
      ['the listing of .husky in the last commit', "ls-tree) echo 'fatal: not a tree object' >&2; exit 128 ;;", 'fatal: not a tree object'],
      ['the reading of core.hooksPath, with an exit other than 1', "config) echo 'fatal: bad config line 1 in file .git/config' >&2; exit 3 ;;", 'fatal: bad config line 1 in file .git/config'],
    ])('fails the whole reading when %s fails', async (_name, line, detail) => {
      // A git of a worktree that is up to date with `main`, which fails only at the one command.
      const commit = 'a'.repeat(40);
      const body = [
        'case "$1" in',
        line,
        '  branch) echo main ;;',
        '  symbolic-ref) echo origin/main ;;',
        '  show-ref) exit 0 ;;',
        `  rev-parse) case "$2" in --is-shallow-repository) echo false ;; *) echo ${commit}; echo ${commit} ;; esac ;;`,
        "  rev-list) case \"$2\" in --left-right) printf '0\\t0\\n' ;; *) echo 0 ;; esac ;;",
        'esac',
      ].join('\n');
      expect(await createNodeGit({ env: await fakeGit(folder, body, hermetic) }).readWorktreeStatus(acme101())).toEqual({ kind: 'failed', detail });
    });
  });

  describe('the dependencies committed in the last commit', () => {
    it('says a repo built by the test with node_modules/left-pad/index.js committed has its dependencies committed, and still its .husky', async () => {
      const tree = await scratchWorktree();
      await mkdir(join(tree, 'node_modules/left-pad'), { recursive: true });
      await writeFile(join(tree, 'node_modules/left-pad/index.js'), 'module.exports = (text) => text;\n');
      await sandbox.git(tree, 'add', '--force', 'node_modules');
      await sandbox.git(tree, 'commit', '--quiet', '-m', 'Commit the dependencies');
      expect(await git.readWorktreeStatus(tree)).toMatchObject({ kind: 'read', dependenciesCommitted: true, huskyCommitted: true });
    });

    it('says ACME-101 of billing-api has not', async () => {
      expect(await git.readWorktreeStatus(acme101())).toMatchObject({ kind: 'read', dependenciesCommitted: false });
    });

    it('says a worktree with a node_modules folder that the .gitignore covers has not', async () => {
      const tree = await scratchWorktree();
      await writeFile(join(tree, '.gitignore'), 'node_modules/\n');
      await mkdir(join(tree, 'node_modules/left-pad'), { recursive: true });
      await writeFile(join(tree, 'node_modules/left-pad/index.js'), 'module.exports = (text) => text;\n');
      expect(await git.readWorktreeStatus(tree)).toMatchObject({ kind: 'read', dependenciesCommitted: false });
    });

    it('says a worktree whose node_modules is added and not committed has not: only the last commit counts', async () => {
      const tree = await scratchWorktree();
      await mkdir(join(tree, 'node_modules/left-pad'), { recursive: true });
      await writeFile(join(tree, 'node_modules/left-pad/index.js'), 'module.exports = (text) => text;\n');
      await sandbox.git(tree, 'add', '--force', 'node_modules');
      expect(await git.readWorktreeStatus(tree)).toMatchObject({ kind: 'read', dependenciesCommitted: false });
    });
  });

  describe('the lockfiles at the root of the worktree', () => {
    it.each([
      ['ACME-101 of billing-api', acme101, ['yarn.lock']],
      ['ACME-201 of web-app', acme201, ['package-lock.json']],
      ['ACME-202 of shared-types', acme202, ['pnpm-lock.yaml']],
    ])('says %s has %j', async (_name, worktree, lockfiles) => {
      expect(await git.readWorktreeStatus(worktree())).toMatchObject({ kind: 'read', lockfiles });
    });

    it('says yarn.lock and package-lock.json, in that order, for a worktree with both, whether or not git follows the new one', async () => {
      const tree = await scratchWorktree();
      await writeFile(join(tree, 'package-lock.json'), '{}\n');
      expect(await git.readWorktreeStatus(tree)).toMatchObject({ lockfiles: ['yarn.lock', 'package-lock.json'] });
    });

    it('says none for a worktree with no lockfile at its root, and does not count one in a folder below it', async () => {
      const tree = await scratchWorktree();
      await rm(join(tree, 'yarn.lock'));
      await mkdir(join(tree, 'packages'));
      await writeFile(join(tree, 'packages/yarn.lock'), '');
      expect(await git.readWorktreeStatus(tree)).toMatchObject({ kind: 'read', lockfiles: [] });
    });

    it('fails the whole reading when the disk fails at a lockfile in another way than a file that is not there', async () => {
      const tree = await scratchWorktree();
      await rm(join(tree, 'yarn.lock'));
      // A link to itself: `stat` fails with ELOOP, which is neither ENOENT nor ENOTDIR.
      await symlink('yarn.lock', join(tree, 'yarn.lock'));
      const reading = await git.readWorktreeStatus(tree);
      expect(reading.kind === 'failed' && reading.detail).toMatch(/^ELOOP/);
    });
  });

  describe('the commits that name what a preview of a conflict is a preview of', () => {
    it('says the commit of ACME-201 and the one of origin/main, with the remotes gone from the disk, because nothing asks the remote', async () => {
      const [commit, defaultCommit] = [await sandbox.git(acme201(), 'rev-parse', 'HEAD'), await sandbox.git(acme201(), 'rev-parse', 'origin/main')];
      expect(commit).toMatch(WHOLE_COMMIT);
      expect(defaultCommit).toMatch(WHOLE_COMMIT);
      expect(commit).not.toBe(defaultCommit);
      const gone = `${sandbox.remotes}-gone`;
      await rename(sandbox.remotes, gone);
      try {
        expect(await git.readWorktreeStatus(acme201())).toMatchObject({ commit, defaultCommit });
      } finally {
        await rename(gone, sandbox.remotes);
      }
    });

    it('says another commit for ACME-101 once the test commits its two files, and the same commit of origin/main', async () => {
      const before = await git.readWorktreeStatus(acme101());
      if (before.kind !== 'read') throw new Error(before.detail);
      await sandbox.git(acme101(), 'commit', '--quiet', '-m', 'Add the late fee');
      try {
        const after = await git.readWorktreeStatus(acme101());
        if (after.kind !== 'read') throw new Error(after.detail);
        expect(after.commit).toBe(await sandbox.git(acme101(), 'rev-parse', 'HEAD'));
        expect(after.commit).not.toBe(before.commit);
        expect(after.defaultCommit).toBe(before.defaultCommit);
      } finally {
        await sandbox.git(acme101(), 'reset', '--quiet', '--soft', 'HEAD~1');
      }
    });

    it('says another commit of origin/main for ACME-101 once the remote of billing-api gets a commit on main and the Sync fetches it, and the same commit of the worktree', async () => {
      const reference = sandbox.reference('billing-api');
      const before = await git.readWorktreeStatus(acme101());
      if (before.kind !== 'read') throw new Error(before.detail);
      const previous = await sandbox.git(reference, 'rev-parse', 'origin/main');
      try {
        const other = join(folder, `billing-api-other-${++scratchCount}`);
        await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, 'billing-api.git'), other);
        await writeFile(join(other, 'src/late-fee.ts'), 'export function lateFee(): number {\n  return 10;\n}\n');
        await sandbox.git(other, 'commit', '--quiet', '-am', 'Charge a flat late fee');
        await sandbox.git(other, 'push', '--quiet', 'origin', 'HEAD:main');
        // Until the fetch, the last one is what the worktree says, however much the remote has moved.
        expect(await git.readWorktreeStatus(acme101())).toMatchObject({ defaultCommit: before.defaultCommit });
        expect(await git.fetch(reference)).toEqual({ kind: 'fetched' });
        const after = await git.readWorktreeStatus(acme101());
        if (after.kind !== 'read') throw new Error(after.detail);
        expect(after.defaultCommit).toBe(await sandbox.git(other, 'rev-parse', 'HEAD'));
        expect(after.defaultCommit).not.toBe(before.defaultCommit);
        expect(after.commit).toBe(before.commit);
      } finally {
        await sandbox.git(reference, 'update-ref', 'refs/remotes/origin/main', previous);
      }
    });

    it('says the commit of the worktree and no commit of the default branch for a clone that does not know its default branch', async () => {
      const target = join(folder, `no-default-${++scratchCount}`);
      await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, 'web-app.git'), target);
      await sandbox.git(target, 'remote', 'set-head', 'origin', '--delete');
      await sandbox.git(target, 'update-ref', '-d', 'refs/remotes/origin/main');
      expect(await git.readWorktreeStatus(target)).toMatchObject({ kind: 'read', commit: await sandbox.git(target, 'rev-parse', 'HEAD'), defaultCommit: undefined });
    });
  });

  describe('a branch that was never pushed', () => {
    it('says local only for a branch made in the sandbox and never pushed, with no ↑', async () => {
      const tree = await scratchWorktree();
      const description = await descriptionOf(tree);
      expect(description).toBe('local only hooks missing');
      expect(description).not.toContain('↑');
    });

    it('says local only and no ↑ also with commits that no branch of the remote has, because the ↑ gives way to local only', async () => {
      const tree = await scratchWorktree();
      await writeFile(join(tree, 'notes.txt'), 'new\n');
      await sandbox.git(tree, 'add', 'notes.txt');
      await sandbox.git(tree, 'commit', '--quiet', '-m', 'Add the notes');
      expect(await git.readWorktreeStatus(tree)).toMatchObject({ localOnly: true, unpushed: 1 });
      expect(await descriptionOf(tree)).toBe('local only hooks missing');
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
      expect(indicatorsOf(await git.readWorktreeStatus(tree), tree)).toEqual({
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
      const indicators = indicatorsOf(await git.readWorktreeStatus(tree), tree);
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
      expect(indicatorsOf(await git.readWorktreeStatus(target), target).tooltip[0]).toMatch(/commits? behind trunk$/);
    });
  });

  describe('a clone that does not know its default branch', () => {
    async function unknownDefault(name: string): Promise<string> {
      const target = join(folder, name);
      await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, 'web-app.git'), target);
      await sandbox.git(target, 'remote', 'set-head', 'origin', '--delete');
      await sandbox.git(target, 'update-ref', '-d', 'refs/remotes/origin/main');
      // The hooks of web-app installed, as in the sandbox, so that only the default branch tells on the row.
      await sandbox.git(target, 'config', 'core.hooksPath', '.husky/_');
      await mkdir(join(target, '.husky/_'));
      await writeFile(join(target, '.husky/_/.gitignore'), '*\n');
      return target;
    }

    it('has no ↓, no color for it, and the tooltip line in the place of the ↓, and that is not a failure', async () => {
      const target = await unknownDefault('unknown-default');
      expect(await git.readWorktreeStatus(target)).toMatchObject({ kind: 'read', defaultBranch: undefined, behindDefault: 0 });
      expect(indicatorsOf(await git.readWorktreeStatus(target), target)).toEqual({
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
      expect(await descriptionOf(tree)).toBe('↓3 ↑1 ●1 hooks missing');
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

  describe('a worktree whose status is longer than 1 MB', () => {
    // 30 000 new files of about 45 bytes each in `status --porcelain -z`: more than 1 MB, the limit of output that Node puts on a child process unless it is told otherwise.
    const NEW_FILES = 30_000;

    it('reads the worktree, with all of the entries, when the status writes more than 1 MB', async () => {
      // A git of a worktree that is up to date with `main`, with the files of the status made by the script: the other requests answer as such a worktree.
      const commit = 'a'.repeat(40);
      const body = [
        'case "$1" in',
        '  branch) echo main ;;',
        '  symbolic-ref) echo origin/main ;;',
        '  show-ref) exit 0 ;;',
        `  rev-parse) case "$2" in --is-shallow-repository) echo false ;; *) echo ${commit}; echo ${commit} ;; esac ;;`,
        "  rev-list) case \"$2\" in --left-right) printf '0\\t0\\n' ;; *) echo 0 ;; esac ;;",
        `  --no-optional-locks) seq 1 ${NEW_FILES} | sed 's|^|?? a-long-folder-of-new-files/file-|; s|$|.txt|' | tr '\\n' '\\0' ;;`,
        'esac',
      ].join('\n');
      const status = await createNodeGit({ env: await fakeGit(folder, body, hermetic) }).readWorktreeStatus(acme101());
      if (status.kind !== 'read') throw new Error(`the reading should have worked, and it said ${status.kind}`);
      expect(status.localChanges).toHaveLength(NEW_FILES);
      expect(status.localChanges[NEW_FILES - 1]).toEqual({ path: `a-long-folder-of-new-files/file-${NEW_FILES}.txt`, oldPath: undefined, code: '??' });
      expect(status).toMatchObject({ branch: { kind: 'branch', name: 'main' }, defaultBranch: 'main', behindDefault: 0, behindRemote: 0, unpushed: 0, localOnly: false });
    });
  });

  describe('local changes', () => {
    /** The files that the adapter lists for the worktree, in the order it lists them. */
    async function changedFilesOf(path: string): Promise<ChangedFile[]> {
      const status = await git.readWorktreeStatus(path);
      if (status.kind !== 'read') throw new Error(status.detail);
      return status.localChanges;
    }

    async function changedPaths(path: string): Promise<string[]> {
      return (await changedFilesOf(path)).map((file) => file.path);
    }

    it('lists a new file that git does not track yet', async () => {
      const tree = await scratchWorktree();
      await writeFile(join(tree, 'notes.txt'), 'new\n');
      expect(await changedFilesOf(tree)).toEqual([{ path: 'notes.txt', oldPath: undefined, code: '??' }]);
    });

    it('lists each of the 5 files of a new folder, and not the folder as one', async () => {
      const tree = await scratchWorktree();
      await mkdir(join(tree, 'docs/new'), { recursive: true });
      for (const name of ['a', 'b', 'c', 'd', 'e']) await writeFile(join(tree, 'docs/new', `${name}.md`), `${name}\n`);
      expect(await changedPaths(tree)).toEqual(['docs/new/a.md', 'docs/new/b.md', 'docs/new/c.md', 'docs/new/d.md', 'docs/new/e.md']);
    });

    it('does not list a file that the .gitignore ignores', async () => {
      const tree = await scratchWorktree();
      await writeFile(join(tree, '.gitignore'), 'debug.log\n');
      await sandbox.git(tree, 'add', '.gitignore');
      await sandbox.git(tree, 'commit', '--quiet', '-m', 'Ignore the debug log');
      await writeFile(join(tree, 'debug.log'), 'ignored\n');
      expect(await changedPaths(tree)).toEqual([]);
      await writeFile(join(tree, 'notes.txt'), 'new\n');
      expect(await changedPaths(tree)).toEqual(['notes.txt']);
    });

    it('lists a file once whether it is staged, changed after that, or both', async () => {
      const tree = await scratchWorktree();
      await writeFile(join(tree, 'README.md'), '# edited\n');
      expect(await changedPaths(tree), 'changed, not staged').toEqual(['README.md']);
      await sandbox.git(tree, 'add', 'README.md');
      expect(await changedPaths(tree), 'staged').toEqual(['README.md']);
      await writeFile(join(tree, 'README.md'), '# edited again\n');
      expect(await changedPaths(tree), 'staged, then changed again').toEqual(['README.md']);
    });

    it('lists a third file of ACME-101 that was changed and not staged next to the two staged ones', async () => {
      const tree = acme101();
      await writeFile(join(tree, 'README.md'), '# edited\n');
      try {
        expect(await changedFilesOf(tree)).toEqual([
          { path: 'README.md', oldPath: undefined, code: ' M' },
          { path: 'src/late-fee.test.ts', oldPath: undefined, code: 'A ' },
          { path: 'src/late-fee.ts', oldPath: undefined, code: 'M ' },
        ]);
      } finally {
        await sandbox.git(tree, 'checkout', '--quiet', '--', 'README.md');
      }
    });

    it('lists a file that is tracked and was deleted, with the path it had', async () => {
      const tree = await scratchWorktree();
      await rm(join(tree, 'README.md'));
      expect(await changedFilesOf(tree)).toEqual([{ path: 'README.md', oldPath: undefined, code: ' D' }]);
    });

    it('lists a file renamed with git mv as one item, with the new name and the old path', async () => {
      const tree = await scratchWorktree();
      await sandbox.git(tree, 'mv', 'README.md', 'READ-ME.md');
      expect(await changedFilesOf(tree)).toEqual([{ path: 'READ-ME.md', oldPath: 'README.md', code: 'R ' }]);
    });

    it('lists a rename that was not staged as two items, a deleted file and a new one', async () => {
      const tree = await scratchWorktree();
      await rename(join(tree, 'README.md'), join(tree, 'READ-ME.md'));
      expect(await changedFilesOf(tree)).toEqual([
        { path: 'README.md', oldPath: undefined, code: ' D' },
        { path: 'READ-ME.md', oldPath: undefined, code: '??' },
      ]);
    });

    it('lists a file whose name has a space and an accent as it is, with no quotes', async () => {
      const tree = await scratchWorktree();
      await mkdir(join(tree, 'relatório final'), { recursive: true });
      await writeFile(join(tree, 'relatório final', 'cobrança de multa.md'), 'new\n');
      expect(await changedPaths(tree)).toEqual(['relatório final/cobrança de multa.md']);
    });

    it('lists a renamed file whose new name has a space and an accent as one item, with both names as they are', async () => {
      const tree = await scratchWorktree();
      await sandbox.git(tree, 'mv', 'README.md', 'leia-me é bom.md');
      expect(await changedFilesOf(tree)).toEqual([{ path: 'leia-me é bom.md', oldPath: 'README.md', code: 'R ' }]);
    });

    it('still lists a new file when the repo has status.showUntrackedFiles=no', async () => {
      const target = join(folder, 'untracked-off');
      await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, 'billing-api.git'), target);
      await sandbox.git(target, 'config', 'status.showUntrackedFiles', 'no');
      await writeFile(join(target, 'notes.txt'), 'new\n');
      expect(await sandbox.git(target, 'status', '--porcelain'), 'the setting hides the file from a plain status').toBe('');
      expect(await changedPaths(target)).toEqual(['notes.txt']);
    });
  });

  describe('the git folders of a worktree', () => {
    /** Each file of the folder, below `base`, with its size and modification time, to see what a command wrote. The objects are left out as the watcher leaves them out. */
    async function snapshot(base: string, folderPath: string = base, found: Map<string, string> = new Map()): Promise<Map<string, string>> {
      for (const entry of await readdir(folderPath, { withFileTypes: true })) {
        const path = join(folderPath, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== 'objects') await snapshot(base, path, found);
        } else {
          const info = await stat(path);
          found.set(path, `${info.size}:${info.mtimeMs}`);
        }
      }
      return found;
    }

    it('says the own folder of git of the worktree of ACME-101 and the folder its clone shares, with absolute paths', async () => {
      const clone = await realpath(sandbox.reference('billing-api'));
      expect(await git.worktreeGitFolders(acme101())).toEqual({ kind: 'folders', gitDir: join(clone, '.git', 'worktrees', 'billing-api'), commonDir: join(clone, '.git') });
    });

    it('says the same absolute paths when it is asked from a folder inside the worktree', async () => {
      const clone = await realpath(sandbox.reference('billing-api'));
      expect(await git.worktreeGitFolders(join(acme101(), 'src'))).toEqual({ kind: 'folders', gitDir: join(clone, '.git', 'worktrees', 'billing-api'), commonDir: join(clone, '.git') });
    });

    it('gives each worktree of the sandbox its own folder and the folder of its clone', async () => {
      const [a, b, c] = await Promise.all([acme101(), acme201(), acme202()].map((path) => git.worktreeGitFolders(path)));
      const commons = [a, b, c].map((reading) => (reading?.kind === 'folders' ? reading.commonDir : reading));
      expect(new Set(commons).size).toBe(3);
      for (const reading of [a, b, c]) {
        expect(reading).toMatchObject({ kind: 'folders' });
        if (reading?.kind === 'folders') expect(reading.gitDir.startsWith(`${reading.commonDir}/worktrees/`)).toBe(true);
      }
    });

    it('reads the folders of the three worktrees as the example git of the simulator has them', async () => {
      for (const { path, gitFolders } of EXAMPLE_WORKTREES) {
        const [, story, subtask, repo] = path.split('/');
        const workspace = await realpath(sandbox.workspace);
        expect(await git.worktreeGitFolders(sandbox.worktree(story ?? '', subtask ?? '', repo ?? '')), path).toEqual({
          kind: 'folders',
          gitDir: join(workspace, gitFolders.gitDir),
          commonDir: join(workspace, gitFolders.commonDir),
        });
      }
    });

    it('says a clone own folder of git is the folder it shares', async () => {
      const clone = await realpath(sandbox.reference('billing-api'));
      expect(await git.worktreeGitFolders(clone)).toEqual({ kind: 'folders', gitDir: join(clone, '.git'), commonDir: join(clone, '.git') });
    });

    it('says it failed, with the first line of the error, for a folder that is not in a repo', async () => {
      const outside = join(folder, 'not-a-repo');
      await mkdir(outside, { recursive: true });
      expect(await git.worktreeGitFolders(outside)).toEqual({ kind: 'failed', detail: expect.stringMatching(/^fatal: /) as string });
    });

    it('changes, with a commit made by git in the worktree, a path that the core takes to that worktree', async () => {
      const tree = await scratchWorktree();
      const reading = await git.worktreeGitFolders(tree);
      if (reading.kind !== 'folders') throw new Error(reading.detail);
      const folders = [{ path: tree, gitDir: reading.gitDir, commonDir: reading.commonDir }];
      const [ownBefore, sharedBefore] = [await snapshot(reading.gitDir), await snapshot(reading.commonDir)];

      await writeFile(join(tree, 'notes.txt'), 'new\n');
      await sandbox.git(tree, 'add', 'notes.txt');
      // No automatic maintenance: it may pack the refs after the commit, and then the ref of the branch is not a file of its own.
      await sandbox.git(tree, '-c', 'gc.auto=0', '-c', 'maintenance.auto=false', 'commit', '--quiet', '-m', 'Add the notes');

      const [ownAfter, sharedAfter] = [await snapshot(reading.gitDir), await snapshot(reading.commonDir)];
      const changed = [...ownAfter, ...sharedAfter].filter(([path, mark]) => (ownBefore.get(path) ?? sharedBefore.get(path)) !== mark).map(([path]) => path);
      const written = changed.map((path) => relative(reading.commonDir, path));
      expect(written, 'the commit writes its log and its index').toEqual(expect.arrayContaining([`worktrees/${relative(join(reading.commonDir, 'worktrees'), reading.gitDir)}/index`]));
      // The ref of the branch is a file of its own, or a line of `packed-refs` if git packed the refs: both are in what the core reads.
      expect(written, 'the commit writes the ref of its branch').toEqual(expect.arrayContaining([expect.stringMatching(/^(refs\/heads\/.+|packed-refs)$/) as string]));
      // Everything the commit wrote, apart from files no watcher reads (the temporary files git renames over a ref), takes the core to the worktree.
      const taken = changed.filter((path) => worktreesToRead(path, folders).length > 0);
      expect(taken.length).toBeGreaterThanOrEqual(3);
      for (const path of taken) expect(worktreesToRead(path, folders)).toEqual([tree]);
    });

    it('changes, with a fetch made by git in the clone, a path that the core takes to every worktree of that clone', async () => {
      const first = await scratchWorktree();
      const second = await scratchWorktree();
      const readings = await Promise.all([first, second].map((path) => git.worktreeGitFolders(path)));
      const folders = readings.map((reading, index) => {
        if (reading.kind !== 'folders') throw new Error(reading.detail);
        return { path: [first, second][index] ?? '', gitDir: reading.gitDir, commonDir: reading.commonDir };
      });
      const common = folders[0]?.commonDir ?? '';
      const before = await snapshot(common);

      const other = join(folder, `pusher-${++scratchCount}`);
      await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, 'billing-api.git'), other);
      await writeFile(join(other, 'pushed.txt'), 'pushed\n');
      await sandbox.git(other, 'add', 'pushed.txt');
      await sandbox.git(other, 'commit', '--quiet', '-m', 'Push one more');
      await sandbox.git(other, 'push', '--quiet', 'origin', 'HEAD:refs/heads/main');
      await sandbox.git(sandbox.reference('billing-api'), 'fetch', '--quiet', 'origin');

      const changed = [...(await snapshot(common))].filter(([path, mark]) => before.get(path) !== mark).map(([path]) => path);
      const taken = changed.filter((path) => worktreesToRead(path, folders).length > 0);
      expect(taken.length, 'the fetch moves origin/main').toBeGreaterThan(0);
      for (const path of taken) expect(worktreesToRead(path, folders)).toEqual([first, second]);
    });
  });

  describe('a merge in progress', () => {
    /** Merges origin/main into ACME-201 the way someone does it in the terminal, which stops in conflict in its two files; resolves with what aborts it, leaving the sandbox as it was. */
    async function mergeAcme201(): Promise<() => Promise<void>> {
      // git exits 1 when the merge stops in conflict, which the git of the sandbox takes as a failure.
      await sandbox.git(acme201(), 'merge', '--no-edit', 'origin/main').catch(() => undefined);
      return async () => {
        await sandbox.git(acme201(), 'merge', '--abort');
      };
    }

    it('says no merge in progress for the three worktrees of the sandbox', async () => {
      for (const path of [acme101(), acme201(), acme202()]) expect(await git.readWorktreeStatus(path), path).toMatchObject({ kind: 'read', merging: false });
    });

    it('says a merge in progress for ACME-201 after a merge of main started outside the extension stops in conflict, with its two files not merged', async () => {
      const abort = await mergeAcme201();
      try {
        // The example git of the simulator has the same merge, which this keeps from drifting.
        const example = EXAMPLE_WORKTREES.find(({ path }) => path.endsWith('/ACME-201/web-app'))?.status;
        if (example?.kind !== 'read') throw new Error('no example of ACME-201');
        expect(await git.readWorktreeStatus(acme201())).toEqual({ ...mergingInConflict(example), commit: expect.stringMatching(WHOLE_COMMIT) as string, defaultCommit: expect.stringMatching(WHOLE_COMMIT) as string });
      } finally {
        await abort();
      }
      expect(await git.readWorktreeStatus(acme201())).toMatchObject({ merging: false, localChanges: [] });
    });

    it('shows merging · conflict in 2 files ↑2 for ACME-201, in error, with the two files in the tooltip and no local changes line', async () => {
      const abort = await mergeAcme201();
      try {
        expect(indicatorsOf(await git.readWorktreeStatus(acme201()), acme201())).toEqual({
          description: 'merging · conflict in 2 files ↑2',
          severity: 'error',
          tooltip: ['Update in progress: 2 files in conflict', 'src/invoices/filters.tsx', 'src/invoices/list.tsx', '2 commits not pushed'],
        });
      } finally {
        await abort();
      }
    });

    it('shows merging · ready to finish ↑2 in attention once the two files are solved and staged, and keeps a file saved with no markers and not staged in conflict', async () => {
      const abort = await mergeAcme201();
      try {
        // The file is saved as the person solved it, with no markers, and is not staged yet: git still gives it as not merged.
        await writeFile(join(acme201(), 'src/invoices/filters.tsx'), 'export const filters = [];\n');
        expect(await descriptionOf(acme201())).toBe('merging · conflict in 2 files ↑2');
        await writeFile(join(acme201(), 'src/invoices/list.tsx'), 'export const list = [];\n');
        await sandbox.git(acme201(), 'add', 'src/invoices/filters.tsx');
        expect(await descriptionOf(acme201())).toBe('merging · conflict in 1 file ↑2');
        await sandbox.git(acme201(), 'add', 'src/invoices/list.tsx');
        expect(indicatorsOf(await git.readWorktreeStatus(acme201()), acme201())).toEqual({
          description: 'merging · ready to finish ↑2',
          severity: 'attention',
          tooltip: ['Update in progress: ready to finish', '2 commits not pushed'],
        });
      } finally {
        await abort();
      }
      expect(await descriptionOf(acme201())).toBe('↓5 ↑2');
    });

    it('writes MERGE_HEAD where the watcher of ACME-201 hears it, so that the merge started outside the extension asks for a reading of the worktree', async () => {
      const folders = await git.worktreeGitFolders(acme201());
      if (folders.kind !== 'folders') throw new Error('no git folders for ACME-201');
      const abort = await mergeAcme201();
      try {
        const mergeHead = join(folders.gitDir, 'MERGE_HEAD');
        await stat(mergeHead);
        expect(worktreesToRead(mergeHead, [{ path: acme201(), gitDir: folders.gitDir, commonDir: folders.commonDir }])).toEqual([acme201()]);
      } finally {
        await abort();
      }
    });
  });

  it('says it failed, with the first line of the error, when git cannot run at all', async () => {
    const without = createNodeGit({ env: { ...hermetic, PATH: join(folder, 'no-git-here') } });
    const status: WorktreeStatus = await without.readWorktreeStatus(acme101());
    expect(status).toEqual({ kind: 'failed', detail: expect.stringMatching(/\S/) as string });
    // The message of the system says what happened, where git failed would say that git ran.
    expect(status).not.toMatchObject({ detail: GIT_FAILED });
  });
});
