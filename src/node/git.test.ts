import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { EXAMPLE_REFERENCES } from '../../sim/ports/example-references.ts';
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
      expect(reading.kind).toBe('failed');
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
        expect(await git.readReference(reference)).toEqual({ kind: 'repo', branch: { kind: 'detachedHead' }, defaultBranch: 'main', shallow: false });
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
  });
});
