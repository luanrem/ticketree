import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { createNodeGit } from './git.ts';

// The machine's git configuration never counts (CODING_STANDARDS.md 15).
const hermetic = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };

describe('what the git adapter does to fetch and to advance a Reference', () => {
  let folder: string;
  let sandbox: Sandbox;
  const git = createNodeGit({ env: hermetic });
  let scratchCount = 0;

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

    it('fails, and does not throw, when git cannot run at all', async () => {
      const without = createNodeGit({ env: { ...hermetic, PATH: join(folder, 'no-git-here') } });
      const result = await without.fetch(sandbox.reference('billing-api'));
      expect(result).toEqual({ kind: 'failed', detail: expect.stringMatching(/\S/) as string, output: expect.stringMatching(/\S/) as string });
    });

    it('runs git with GIT_TERMINAL_PROMPT=0, so that it never stops to ask for a password, whatever the environment says', async () => {
      const bin = join(folder, 'fake-git-bin');
      await mkdir(bin, { recursive: true });
      // A git that only tells what it was run with.
      await writeFile(join(bin, 'git'), '#!/bin/sh\necho "prompt=$GIT_TERMINAL_PROMPT args=$*" >&2\nexit 1\n');
      await chmod(join(bin, 'git'), 0o755);
      const asked = createNodeGit({ env: { ...hermetic, PATH: bin, GIT_TERMINAL_PROMPT: '1' } });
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

    it('refuses a Reference with a commit of its own, with the first line of the error, and leaves it where it was', async () => {
      const reference = join(folder, 'web-app-with-commit');
      await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, 'web-app.git'), reference);
      await writeFile(join(reference, 'mine.md'), 'mine\n');
      await sandbox.git(reference, 'add', 'mine.md');
      await sandbox.git(reference, 'commit', '--quiet', '-m', 'My own commit');
      const mine = await refOf(reference, 'HEAD');
      await pushToRemote('web-app', 'main', 'theirs.md', 'theirs\n');
      await git.fetch(reference);
      const result = await git.advanceReference(reference, 'main');
      expect(result).toEqual({ kind: 'failed', detail: expect.stringMatching(/^fatal: Not possible to fast-forward, aborting\.$/) as string });
      expect(await refOf(reference, 'HEAD')).toBe(mine);
    });

    it('refuses a file that the new commit would overwrite, and the change in it stays', async () => {
      const reference = sandbox.reference('shared-types');
      await pushToRemote('shared-types', 'main', 'src/filters.ts', "export type InvoiceFilter = 'all' | 'draft';\n");
      await git.fetch(reference);
      const before = await refOf(reference, 'HEAD');
      await writeFile(join(reference, 'src/filters.ts'), '// my change\n');
      try {
        expect(await git.advanceReference(reference, 'main')).toMatchObject({ kind: 'failed', detail: expect.stringMatching(/^error: Your local changes to the following files would be overwritten by merge:$/) as string });
        expect(await refOf(reference, 'HEAD')).toBe(before);
        expect(await readFile(join(reference, 'src/filters.ts'), 'utf8')).toBe('// my change\n');
      } finally {
        await sandbox.git(reference, 'checkout', '--quiet', '--', 'src/filters.ts');
      }
    });

    it('fails, and does not throw, when git cannot run at all', async () => {
      const without = createNodeGit({ env: { ...hermetic, PATH: join(folder, 'no-git-here') } });
      expect(await without.advanceReference(sandbox.reference('billing-api'), 'main')).toEqual({ kind: 'failed', detail: expect.stringMatching(/\S/) as string });
    });
  });
});
