import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chmod, mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, REFERENCE_REPOS, type Sandbox } from './sandbox.ts';

// These are the facts fixtures/README.md promises. If one changes, change that page too.
describe('the sandbox', () => {
  let folder: string;
  let sandbox: Sandbox;

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-sandbox-'));
    sandbox = await buildSandbox(folder);
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it('has the Stories folder with three Stories and three other folders', async () => {
    const entries = (await readdir(sandbox.storiesRoot, { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
    expect(entries.sort()).toEqual(['ACME-100', 'ACME-200', 'ACME-300', 'OPS-7', '_retro', 'scratch']);
  });

  it('has six Reference repos next to the Stories folder, and the settings that list them', async () => {
    const entries = (await readdir(sandbox.workspace)).sort();
    expect(entries).toEqual(['.vscode', ...REFERENCE_REPOS, 'z-tickets']);
    const settings = JSON.parse(await readFile(join(sandbox.workspace, '.vscode/settings.json'), 'utf8')) as Record<string, unknown>;
    expect(settings).toEqual({ 'ticketree.referenceRepos': REFERENCE_REPOS });
  });

  it('puts ACME-101 three commits behind main, with no conflict, pushed, and two staged files', async () => {
    const tree = sandbox.worktree('ACME-100', 'ACME-101', 'billing-api');
    expect(await sandbox.git(tree, 'branch', '--show-current')).toBe('ACME-101-late-fee');
    expect(await sandbox.git(tree, 'rev-list', '--left-right', '--count', 'origin/main...HEAD')).toBe('3\t1');
    expect(await sandbox.git(tree, 'rev-list', '--count', 'HEAD', '--not', '--remotes=origin')).toBe('0');
    expect((await sandbox.git(tree, 'status', '--porcelain')).split('\n')).toEqual(['A  src/late-fee.test.ts', 'M  src/late-fee.ts']);
    await expect(sandbox.git(tree, 'merge-tree', '--write-tree', '--name-only', '--no-messages', 'HEAD', 'origin/main')).resolves.toBeTruthy();
  });

  it('leaves ACME-102 and ACME-301 without a worktree', () => {
    expect(existsSync(sandbox.worktree('ACME-100', 'ACME-102', 'web-app'))).toBe(false);
    expect(existsSync(sandbox.worktree('ACME-300', 'ACME-301', 'billing-api'))).toBe(false);
  });

  it('puts ACME-201 five commits behind main, with a conflict in two files and two unpushed commits', async () => {
    const tree = sandbox.worktree('ACME-200', 'ACME-201', 'web-app');
    expect(await sandbox.git(tree, 'rev-list', '--left-right', '--count', 'origin/main...HEAD')).toBe('5\t3');
    expect(await sandbox.git(tree, 'rev-list', '--count', 'HEAD', '--not', '--remotes=origin')).toBe('2');
    expect(await sandbox.git(tree, 'status', '--porcelain')).toBe('');
    const preview = await sandbox
      .git(tree, 'merge-tree', '--write-tree', '--name-only', '--no-messages', 'HEAD', 'origin/main')
      .then(() => ({ code: 0, files: [] as string[] }))
      .catch((error: { code: number; stdout: string }) => ({ code: error.code, files: error.stdout.trim().split('\n').slice(1) }));
    expect(preview).toEqual({ code: 1, files: ['src/invoices/filters.tsx', 'src/invoices/list.tsx'] });
  });

  it('puts ACME-202 four commits behind its own remote branch and level with main', async () => {
    const tree = sandbox.worktree('ACME-200', 'ACME-202', 'shared-types');
    expect(await sandbox.git(tree, 'rev-list', '--count', 'HEAD..origin/ACME-202-filter-types')).toBe('4');
    expect(await sandbox.git(tree, 'rev-list', '--left-right', '--count', 'origin/main...HEAD')).toBe('0\t1');
  });

  it('keeps the References of billing-api, web-app and shared-types on main, up to date and clean', async () => {
    for (const repo of ['billing-api', 'web-app', 'shared-types']) {
      const ref = sandbox.reference(repo);
      expect(await sandbox.git(ref, 'branch', '--show-current')).toBe('main');
      expect(await sandbox.git(ref, 'rev-list', '--count', 'HEAD..origin/main')).toBe('0');
      expect(await sandbox.git(ref, 'status', '--porcelain')).toBe('');
    }
  });

  it('makes every commit as Sandbox <sandbox@example.test>, dated 2026-11-01 (UTC)', async () => {
    const log = await sandbox.git(sandbox.reference('billing-api'), 'log', '-1', '--format=%an <%ae>|%cn <%ce>|%aI|%cI');
    const [author, committer, authored, committed] = log.split('|');
    expect(author).toBe('Sandbox <sandbox@example.test>');
    expect(committer).toBe('Sandbox <sandbox@example.test>');
    expect(authored).toMatch(/^2026-11-01T\d\d:\d\d:\d\d(Z|\+00:00)$/);
    expect(committed).toMatch(/^2026-11-01T\d\d:\d\d:\d\d(Z|\+00:00)$/);
  });

  it('makes docs-site a shallow clone', async () => {
    expect(await sandbox.git(sandbox.reference('docs-site'), 'rev-parse', '--is-shallow-repository')).toBe('true');
    expect(await sandbox.git(sandbox.reference('billing-api'), 'rev-parse', '--is-shallow-repository')).toBe('false');
  });

  it('leaves admin-tools on a Sub-task branch, with master as its default branch', async () => {
    const ref = sandbox.reference('admin-tools');
    expect(await sandbox.git(ref, 'branch', '--show-current')).toBe('ACME-104-audit-log');
    expect(await sandbox.git(ref, 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD')).toBe('origin/master');
  });

  it('makes a fetch fail in legacy-reports', async () => {
    await expect(sandbox.git(sandbox.reference('legacy-reports'), 'fetch', 'origin')).rejects.toThrow();
  });

  it('gives shared-types an alpha version and the other repos a stable one', async () => {
    expect(await sandbox.git(sandbox.reference('shared-types'), 'show', 'HEAD:package.json')).toContain('"version": "1.4.0-alpha.2"');
    expect(await sandbox.git(sandbox.reference('billing-api'), 'show', 'HEAD:package.json')).toContain('"version": "2.3.0"');
  });

  // The command behind "is this folder the root of a worktree?" (docs/reference/git-commands.md): the answer is the folder itself, or it is not a root.
  describe('git rev-parse --show-toplevel', () => {
    const toplevel = (folderPath: string): Promise<string> => sandbox.git(folderPath, 'rev-parse', '--show-toplevel');

    it('gives the folder itself for a worktree, and the folder above for a folder inside it', async () => {
      const tree = sandbox.worktree('ACME-100', 'ACME-101', 'billing-api');
      expect(await realpath(await toplevel(tree))).toBe(await realpath(tree));
      expect(await realpath(await toplevel(join(tree, 'src')))).toBe(await realpath(tree));
    });

    it('exits 128 in a bare repo, in a .git folder and in a fake .git outside a repo', async () => {
      const fake = join(folder, 'fake-git');
      await mkdir(join(fake, '.git'), { recursive: true });
      const fakeFile = join(folder, 'fake-git-file');
      await mkdir(fakeFile, { recursive: true });
      await writeFile(join(fakeFile, '.git'), 'gitdir: /nowhere\n');
      for (const path of [join(sandbox.remotes, 'billing-api.git'), join(sandbox.reference('billing-api'), '.git'), fake, fakeFile]) {
        await expect(toplevel(path)).rejects.toMatchObject({ code: 128 });
      }
    });
  });
});

// `pnpm sandbox` runs inside a Paperclip run too, where the first `git` of the PATH is the launcher that hands over the GitHub credential.
describe('pnpm sandbox', () => {
  let folder: string;

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-paperclip-github-runtime-'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it('builds the workspace past a launcher of Paperclip first in the PATH', async () => {
    const launcher = join(folder, 'bin');
    await mkdir(launcher, { recursive: true });
    await writeFile(join(launcher, 'git'), '#!/bin/sh\nexit 1\n');
    await chmod(join(launcher, 'git'), 0o755);
    const target = join(folder, 'sandbox');
    const script = join(dirname(fileURLToPath(import.meta.url)), 'sandbox.ts');

    await promisify(execFile)(process.execPath, [script, target], { env: { ...process.env, PATH: `${launcher}${delimiter}${process.env.PATH ?? ''}` } });

    expect((await readdir(join(target, 'workspace'))).sort()).toEqual(['.vscode', ...REFERENCE_REPOS, 'z-tickets']);
  });
});
