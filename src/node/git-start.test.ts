import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { indicatorsOf } from '../core/indicators.ts';
import { startSubtask, type StartRepo, type StartTarget } from '../core/start-subtask.ts';
import { createNodeDisk } from './disk.ts';
import { fakeGit } from './fake-git.ts';
import { createNodeGit } from './git.ts';

// The machine's git configuration never counts (CODING_STANDARDS.md 15).
const hermetic = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };

describe('what the git adapter does to start a Sub-task on a new branch', () => {
  let folder: string;
  let sandbox: Sandbox;
  const git = createNodeGit({ env: hermetic });
  const ports = { git, disk: createNodeDisk() };

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-git-start-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  const acme102 = (): StartTarget => ({ key: 'ACME-102', shortKey: '102', folder: join(sandbox.storiesRoot, 'ACME-100', 'ACME-102'), repo: 'web-app', title: '[web-app] Show late fee' });
  const webApp = () => ({ name: 'web-app', clone: sandbox.reference('web-app'), defaultBranch: 'main' });

  it('lists the branches of the clone of billing-api: main, and the branch of the worktree of ACME-101, which shares its refs', async () => {
    const reading = await git.listLocalBranches(sandbox.reference('billing-api'));
    expect(reading.kind === 'branches' && [...reading.names].sort()).toEqual(['ACME-101-late-fee', 'main']);
  });

  it('fails the listing of a folder that is no clone, with the error of git', async () => {
    const reading = await git.listLocalBranches(folder);
    expect(reading.kind === 'failed' && reading.output).toMatch(/^fatal: not a git repository/);
  });

  it('creates, for ACME-102, a worktree of web-app in a folder web-app inside the folder of ACME-102, on the branch chosen, at the commit of main of the remote as the clone knows it, tracking nothing: local only', async () => {
    const result = await startSubtask(ports, { target: acme102(), repo: webApp(), branch: 'ACME-102-show-late-fee' });
    const worktree = join(acme102().folder, 'web-app');
    expect(result).toEqual({ kind: 'started', worktree });
    expect(await git.isWorktreeRoot(worktree)).toEqual({ root: true });
    expect(await git.currentBranch(worktree)).toEqual({ kind: 'branch', name: 'ACME-102-show-late-fee' });
    expect(await sandbox.git(worktree, 'rev-parse', 'HEAD')).toBe(await sandbox.git(sandbox.reference('web-app'), 'rev-parse', 'origin/main'));
    // The worktree is registered in the clone of the Reference, which is where git ran.
    expect(await sandbox.git(sandbox.reference('web-app'), 'worktree', 'list', '--porcelain')).toContain(`worktree ${worktree}`);
    // The new branch tracks no remote branch, so that the row says local only.
    await expect(sandbox.git(worktree, 'rev-parse', '--abbrev-ref', '@{u}')).rejects.toThrow();
    const status = await git.readWorktreeStatus(worktree);
    expect(indicatorsOf(status).description).toBe('local only');
  });

  it("refuses an invalid name with the line of git, and not the line Preparing worktree that git writes before it: fatal: 'bad..name' is not a valid branch name", async () => {
    const result = await startSubtask(ports, { target: acme102(), repo: webApp(), branch: 'bad..name' });
    expect(result.kind === 'failed' && result.warning.text).toBe("Start failed in web-app (102). fatal: 'bad..name' is not a valid branch name");
  });

  it('refuses a name the clone already has, with the error of git, and creates nothing', async () => {
    const target: StartTarget = { ...acme102(), key: 'ACME-301', shortKey: '301', folder: join(sandbox.storiesRoot, 'ACME-300', 'ACME-301') };
    const before = await readdir(target.folder);
    const result = await startSubtask(ports, { target, repo: webApp(), branch: 'ACME-201-invoice-filters' });
    expect(result.kind === 'failed' && result.warning.text).toBe("Start failed in web-app (301). fatal: a branch named 'ACME-201-invoice-filters' already exists");
    expect(await readdir(target.folder)).toEqual(before);
  });

  it('runs both commands in the clone with GIT_TERMINAL_PROMPT=0, whatever the environment says, so that git never waits for a password', async () => {
    const env = await fakeGit(folder, 'echo "$PWD $GIT_TERMINAL_PROMPT $*" >> "$(dirname "$0")/calls"', { ...hermetic, GIT_TERMINAL_PROMPT: '1' });
    const faked = createNodeGit({ env });
    const clone = sandbox.reference('billing-api');
    await faked.listLocalBranches(clone);
    await faked.addWorktreeOnNewBranch(clone, '/elsewhere/billing-api', 'ACME-301-x', 'main');
    await faked.removeWorktree(clone, '/elsewhere/billing-api');
    await faked.deleteBranch(clone, 'ACME-301-x');
    const bin = (env.PATH ?? '').split(':')[0] ?? '';
    expect((await readFile(join(bin, 'calls'), 'utf8')).trim().split('\n')).toEqual([
      `${clone} 0 for-each-ref --format=%(refname:short) refs/heads/`,
      `${clone} 0 worktree add --quiet --no-track -b ACME-301-x /elsewhere/billing-api origin/main`,
      `${clone} 0 worktree remove --force /elsewhere/billing-api`,
      `${clone} 0 branch -D ACME-301-x`,
    ]);
  });
});

describe('what the git adapter does to undo a Start that failed', () => {
  let folder: string;
  let sandbox: Sandbox;
  let scratchCount = 0;
  const git = createNodeGit({ env: hermetic });
  const ports = { git, disk: createNodeDisk() };

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-git-start-undo-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  /** A clone of the repo of its own, from the remote of the sandbox, which a test may change without changing the Reference of the others. */
  async function ownClone(repo: string): Promise<StartRepo> {
    const clone = join(folder, `${repo}-own-${++scratchCount}`);
    await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, `${repo}.git`), clone);
    return { name: repo, clone, defaultBranch: 'main' };
  }

  /** A clone whose checkout of the files fails, after git made the branch: a filter that is required and fails for every file, as git runs it when it writes the files. */
  async function cloneWithFailingCheckout(repo: string): Promise<StartRepo> {
    const own = await ownClone(repo);
    await writeFile(join(own.clone, '.git/info/attributes'), '* filter=broken\n');
    await sandbox.git(own.clone, 'config', 'filter.broken.smudge', 'false');
    await sandbox.git(own.clone, 'config', 'filter.broken.required', 'true');
    return own;
  }

  /** A folder of a Sub-task of its own, with the one file the folder of a Sub-task has, its issue file. */
  async function subtaskFolder(key: string): Promise<StartTarget> {
    const path = join(folder, `story-${++scratchCount}`, key);
    await mkdir(path, { recursive: true });
    await writeFile(join(path, `${key}.md`), `# ${key}\n`);
    return { key, shortKey: key.split('-')[1] ?? key, folder: path, repo: '', title: undefined };
  }

  /** The files and folders of a folder and of every folder in it, by path, sorted. */
  async function tree(path: string): Promise<string[]> {
    return (await readdir(path, { recursive: true })).sort();
  }

  const worktreeList = (clone: string) => sandbox.git(clone, 'worktree', 'list', '--porcelain');
  const branchesOf = async (clone: string) => (await sandbox.git(clone, 'for-each-ref', '--format=%(refname:short)', 'refs/heads/')).split('\n').sort();

  describe('criterion 28: the folder of the Sub-task as it was, no new worktree, no branch of the click', () => {
    it('with an invalid name, which git refuses before it makes anything', async () => {
      const repo = await ownClone('web-app');
      const target = await subtaskFolder('ACME-102');
      const [files, worktrees, branches] = [await tree(target.folder), await worktreeList(repo.clone), await branchesOf(repo.clone)];
      const result = await startSubtask(ports, { target, repo, branch: 'bad..name' });
      expect(result.kind === 'failed' && result.warning.text).toBe("Start failed in web-app (102). fatal: 'bad..name' is not a valid branch name");
      expect([await tree(target.folder), await worktreeList(repo.clone), await branchesOf(repo.clone)]).toEqual([files, worktrees, branches]);
    });

    it('with a checkout of the files that fails after git made the branch, which the Start deletes', async () => {
      const repo = await cloneWithFailingCheckout('web-app');
      const target = await subtaskFolder('ACME-102');
      const [files, worktrees, branches] = [await tree(target.folder), await worktreeList(repo.clone), await branchesOf(repo.clone)];
      const result = await startSubtask(ports, { target, repo, branch: 'ACME-102-show-late-fee' });
      expect(result.kind === 'failed' && result.warning.text).toMatch(/^Start failed in web-app \(102\)\. /);
      expect([await tree(target.folder), await worktreeList(repo.clone), await branchesOf(repo.clone)]).toEqual([files, worktrees, branches]);
      expect(branches).not.toContain('ACME-102-show-late-fee');
      // The next Start with the same name starts clean: the box refuses no name the click left behind.
      const listed = await git.listLocalBranches(repo.clone);
      expect(listed.kind === 'branches' && listed.names).not.toContain('ACME-102-show-late-fee');
    });
  });

  describe('what was there before the click', () => {
    it('leaves a folder with the name of the repo, with a file in it, as it was', async () => {
      const repo = await ownClone('web-app');
      const target = await subtaskFolder('ACME-102');
      await mkdir(join(target.folder, 'web-app'));
      await writeFile(join(target.folder, 'web-app', 'notes.md'), 'mine\n');
      const files = await tree(target.folder);
      const result = await startSubtask(ports, { target, repo, branch: 'ACME-102-show-late-fee' });
      expect(result.kind).toBe('failed');
      expect(await tree(target.folder)).toEqual(files);
      expect(await readFile(join(target.folder, 'web-app', 'notes.md'), 'utf8')).toBe('mine\n');
      expect(await branchesOf(repo.clone)).toEqual(['main']);
    });

    it('leaves an empty folder with the name of the repo, which git takes away with the worktree it fails to make', async () => {
      const repo = await cloneWithFailingCheckout('web-app');
      const target = await subtaskFolder('ACME-102');
      await mkdir(join(target.folder, 'web-app'));
      const files = await tree(target.folder);
      const result = await startSubtask(ports, { target, repo, branch: 'ACME-102-show-late-fee' });
      expect(result.kind).toBe('failed');
      expect(await tree(target.folder)).toEqual(files);
      expect(await branchesOf(repo.clone)).toEqual(['main']);
    });

    it('leaves a branch that was there before, which git refuses to make again', async () => {
      const repo = await ownClone('web-app');
      await sandbox.git(repo.clone, 'branch', 'ACME-102-show-late-fee', 'origin/main');
      const commit = await sandbox.git(repo.clone, 'rev-parse', 'ACME-102-show-late-fee');
      const target = await subtaskFolder('ACME-102');
      const result = await startSubtask(ports, { target, repo, branch: 'ACME-102-show-late-fee' });
      expect(result.kind === 'failed' && result.warning.text).toBe("Start failed in web-app (102). fatal: a branch named 'ACME-102-show-late-fee' already exists");
      expect(await sandbox.git(repo.clone, 'rev-parse', 'ACME-102-show-late-fee')).toBe(commit);
    });

    it('leaves a branch that was there before also when the checkout fails, on a branch git still makes from it', async () => {
      const repo = await cloneWithFailingCheckout('web-app');
      await sandbox.git(repo.clone, 'branch', 'ACME-102-kept', 'origin/main');
      const target = await subtaskFolder('ACME-102');
      await startSubtask(ports, { target, repo, branch: 'ACME-102-show-late-fee' });
      expect(await branchesOf(repo.clone)).toEqual(['ACME-102-kept', 'main']);
    });
  });

  describe('removeWorktree and deleteBranch', () => {
    it('takes away a worktree with a new file in it, folder and all, and git forgets it', async () => {
      const repo = await ownClone('shared-types');
      const worktree = join(folder, `worktree-${++scratchCount}`);
      await sandbox.git(repo.clone, 'worktree', 'add', '--quiet', '-b', 'ACME-9-x', worktree, 'origin/main');
      await writeFile(join(worktree, 'new.txt'), 'new\n');
      expect(await git.removeWorktree(repo.clone, worktree)).toEqual({ kind: 'removed' });
      await expect(readdir(worktree)).rejects.toMatchObject({ code: 'ENOENT' });
      expect(await worktreeList(repo.clone)).not.toContain(worktree);
    });

    it('deletes a folder that git did not register, with what is in it', async () => {
      const repo = await ownClone('shared-types');
      const leftover = join(folder, `leftover-${++scratchCount}`);
      await mkdir(join(leftover, 'src'), { recursive: true });
      await writeFile(join(leftover, 'src', 'half.ts'), '');
      expect(await git.removeWorktree(repo.clone, leftover)).toEqual({ kind: 'removed' });
      await expect(readdir(leftover)).rejects.toMatchObject({ code: 'ENOENT' });
    });

    it('fails, with the error of git, for a clone that is no clone', async () => {
      const result = await git.removeWorktree(join(folder, 'no-clone-here'), join(folder, 'nothing'));
      expect(result.kind).toBe('failed');
    });

    it('deletes a branch that no worktree is on, merged or not', async () => {
      const repo = await ownClone('shared-types');
      await sandbox.git(repo.clone, 'branch', 'ACME-9-gone', 'origin/main');
      expect(await git.deleteBranch(repo.clone, 'ACME-9-gone')).toEqual({ kind: 'removed' });
      expect(await branchesOf(repo.clone)).toEqual(['main']);
    });

    it('refuses, with the error of git, to delete the branch a worktree is on', async () => {
      const repo = await ownClone('shared-types');
      expect(await git.deleteBranch(repo.clone, 'main')).toEqual({ kind: 'failed', output: `error: cannot delete branch 'main' used by worktree at '${repo.clone}'` });
    });
  });
});
