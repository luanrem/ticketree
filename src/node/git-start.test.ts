import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { indicatorsOf } from '../core/indicators.ts';
import { nameBoxOf, startSubtask, type StartRepo, type StartTarget } from '../core/start-subtask.ts';
import { createSystemClock } from './clock.ts';
import { createNodeDisk } from './disk.ts';
import { fakeGit } from './fake-git.ts';
import { createNodeGit } from './git.ts';

// The machine's git configuration never counts (CODING_STANDARDS.md 15).
const hermetic = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };

describe('what the git adapter does to start a Sub-task on a new branch', () => {
  let folder: string;
  let sandbox: Sandbox;
  const git = createNodeGit({ env: hermetic });
  const ports = { git, disk: createNodeDisk(), clock: createSystemClock() };

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-git-start-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  const acme102 = (): StartTarget => ({ key: 'ACME-102', shortKey: '102', folder: join(sandbox.storiesRoot, 'ACME-100', 'ACME-102'), repo: 'web-app', title: '[web-app] Show late fee', prBranch: undefined });
  const webApp = () => ({ name: 'web-app', clone: sandbox.reference('web-app'), defaultBranch: 'main', shallow: false, referenceBranch: undefined, noAccess: false });

  it('lists the branches of the clone of billing-api: main, and the branch of the worktree of ACME-101, which shares its refs', async () => {
    const reading = await git.listLocalBranches(sandbox.reference('billing-api'));
    expect(reading.kind === 'branches' && [...reading.names].sort()).toEqual(['ACME-101-late-fee', 'main']);
  });

  it('lists a branch of the clone of web-app by its name, and not heads/ and its name, when a tag has the same name', async () => {
    const clone = sandbox.reference('web-app');
    await sandbox.git(clone, 'tag', 'ACME-201-invoice-filters', 'ACME-201-invoice-filters');
    try {
      const reading = await git.listLocalBranches(clone);
      expect(reading.kind === 'branches' && reading.names).toContain('ACME-201-invoice-filters');
      expect(reading.kind === 'branches' && reading.names).not.toContain('heads/ACME-201-invoice-filters');
    } finally {
      await sandbox.git(clone, 'tag', '-d', 'ACME-201-invoice-filters');
    }
  });

  it('fails the listing of a folder that is no clone, with the error of git', async () => {
    const reading = await git.listLocalBranches(folder);
    expect(reading.kind === 'failed' && reading.output).toMatch(/^fatal: not a git repository/);
  });

  it('creates, for ACME-102, a worktree of web-app in a folder web-app inside the folder of ACME-102, on the branch chosen, at the commit of main of the remote as the clone knows it, tracking nothing: local only, and hooks missing, as the new worktree has no generated folder of Husky', async () => {
    const result = await startSubtask(ports, { target: acme102(), repo: webApp(), branch: 'ACME-102-show-late-fee' });
    const worktree = join(acme102().folder, 'web-app');
    // The new worktree has the package-lock.json of web-app at its root, so the Start asks for npm ci in it.
    expect(result).toEqual({ kind: 'started', worktree, install: { worktree, repo: 'web-app', shortKey: '102', command: 'npm ci' } });
    expect(await git.isWorktreeRoot(worktree)).toEqual({ root: true });
    expect(await git.currentBranch(worktree)).toEqual({ kind: 'branch', name: 'ACME-102-show-late-fee' });
    expect(await sandbox.git(worktree, 'rev-parse', 'HEAD')).toBe(await sandbox.git(sandbox.reference('web-app'), 'rev-parse', 'origin/main'));
    // The worktree is registered in the clone of the Reference, which is where git ran.
    expect(await sandbox.git(sandbox.reference('web-app'), 'worktree', 'list', '--porcelain')).toContain(`worktree ${worktree}`);
    // The new branch tracks no remote branch, so that the row says local only.
    await expect(sandbox.git(worktree, 'rev-parse', '--abbrev-ref', '@{u}')).rejects.toThrow();
    const status = await git.readWorktreeStatus(worktree);
    expect(indicatorsOf(status, worktree).description).toBe('local only hooks missing');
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

  it('creates a new branch in docs-site, the shallow clone of the sandbox, for a Sub-task of docs-site the test makes: criterion 26', async () => {
    const reference = sandbox.reference('docs-site');
    expect(await sandbox.git(reference, 'rev-parse', '--is-shallow-repository')).toBe('true');
    const target: StartTarget = { key: 'ACME-501', shortKey: '501', folder: join(sandbox.storiesRoot, 'ACME-500', 'ACME-501'), repo: 'docs-site', title: '[docs-site] New page', prBranch: undefined };
    await mkdir(target.folder, { recursive: true });
    const result = await startSubtask(ports, { target, repo: { name: 'docs-site', clone: reference, defaultBranch: 'main', shallow: true, referenceBranch: undefined, noAccess: false }, branch: 'ACME-501-new-page' });
    const worktree = join(target.folder, 'docs-site');
    expect(result).toEqual({ kind: 'started', worktree });
    expect(await git.currentBranch(worktree)).toEqual({ kind: 'branch', name: 'ACME-501-new-page' });
    expect(await sandbox.git(worktree, 'rev-parse', 'HEAD')).toBe(await sandbox.git(reference, 'rev-parse', 'origin/main'));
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
      `${clone} 0 for-each-ref --format=%(refname:lstrip=2) refs/heads/`,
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
  const ports = { git, disk: createNodeDisk(), clock: createSystemClock() };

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
    return { name: repo, clone, defaultBranch: 'main', shallow: false, referenceBranch: undefined, noAccess: false };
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
    return { key, shortKey: key.split('-')[1] ?? key, folder: path, repo: '', title: undefined, prBranch: undefined };
  }

  /** The files and folders of a folder and of every folder in it, by path, sorted. */
  async function tree(path: string): Promise<string[]> {
    return (await readdir(path, { recursive: true })).sort();
  }

  const worktreeList = (clone: string) => sandbox.git(clone, 'worktree', 'list', '--porcelain');
  const branchesOf = async (clone: string) => (await sandbox.git(clone, 'for-each-ref', '--format=%(refname:lstrip=2)', 'refs/heads/')).split('\n').sort();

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

    it('with a checkout of the files that fails after git made a branch with the name of a tag, which the Start deletes and leaves the tag', async () => {
      const repo = await cloneWithFailingCheckout('web-app');
      await sandbox.git(repo.clone, 'tag', 'ACME-102-show-late-fee', 'origin/main');
      const target = await subtaskFolder('ACME-102');
      const result = await startSubtask(ports, { target, repo, branch: 'ACME-102-show-late-fee' });
      expect(result.kind === 'failed' && result.warning.text).toMatch(/^Start failed in web-app \(102\)\. /);
      expect(await branchesOf(repo.clone)).toEqual(['main']);
      expect(await sandbox.git(repo.clone, 'tag', '--list')).toBe('ACME-102-show-late-fee');
      const listed = await git.listLocalBranches(repo.clone);
      expect(listed).toEqual({ kind: 'branches', names: ['main'] });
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

describe('what the git adapter does to start a Sub-task on a branch of the remote', () => {
  let folder: string;
  let sandbox: Sandbox;
  let scratchCount = 0;
  const git = createNodeGit({ env: hermetic });
  const ports = { git, disk: createNodeDisk(), clock: createSystemClock() };

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-git-start-existing-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
    // Someone else pushed ACME-301-export-csv, with a commit of its own, after the clone of the Reference: the Reference does not know it.
    const other = join(folder, 'other');
    await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, 'billing-api.git'), other);
    await sandbox.git(other, 'switch', '--quiet', '-c', 'ACME-301-export-csv');
    await sandbox.git(other, 'commit', '--quiet', '--allow-empty', '-m', 'ACME-301: export the invoices as CSV');
    await sandbox.git(other, 'push', '--quiet', 'origin', 'ACME-301-export-csv');
    // And a branch with no key in its name, the one a Sub-task registered by the address of a branch is saved with.
    await sandbox.git(other, 'switch', '--quiet', '-c', 'export-totals', 'origin/main');
    await sandbox.git(other, 'commit', '--quiet', '--allow-empty', '-m', 'Export the totals of the invoices');
    await sandbox.git(other, 'push', '--quiet', 'origin', 'export-totals');
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  /** A folder of a Sub-task of its own, with its issue file. */
  async function subtaskFolder(key: string): Promise<StartTarget> {
    const path = join(folder, `story-${++scratchCount}`, key);
    await mkdir(path, { recursive: true });
    await writeFile(join(path, `${key}.md`), `# ${key}\n`);
    return { key, shortKey: key.split('-')[1] ?? key, folder: path, repo: '', title: undefined, prBranch: undefined };
  }

  /** A clone of billing-api of its own, made by `git clone` with these options. */
  async function cloneOfBillingApi(...options: string[]): Promise<StartRepo> {
    const clone = join(folder, `billing-api-own-${++scratchCount}`);
    await sandbox.git(folder, 'clone', '--quiet', ...options, `file://${join(sandbox.remotes, 'billing-api.git')}`, clone);
    return { name: 'billing-api', clone, defaultBranch: 'main', shallow: false, referenceBranch: undefined, noAccess: false };
  }

  const fetchLines = async (clone: string) => (await sandbox.git(clone, 'config', '--get-all', 'remote.origin.fetch')).split('\n');

  it('lists the branches of the remote of billing-api, ACME-301-export-csv among them, which the clone of the Reference does not know', async () => {
    const reading = await git.listRemoteBranches(sandbox.reference('billing-api'));
    expect(reading.kind === 'branches' && [...reading.names].sort()).toEqual(['ACME-101-late-fee', 'ACME-301-export-csv', 'export-totals', 'main']);
    await expect(sandbox.git(sandbox.reference('billing-api'), 'rev-parse', '--verify', '--quiet', 'origin/ACME-301-export-csv')).rejects.toThrow();
  });

  it("fails the listing of legacy-reports, whose remote does not exist, with the error of git: fatal: '…' does not appear to be a git repository", async () => {
    const reading = await git.listRemoteBranches(sandbox.reference('legacy-reports'));
    expect(reading.kind === 'failed' && reading.output.split('\n')[0]).toBe(`fatal: '${join(sandbox.remotes, 'missing.git')}' does not appear to be a git repository`);
  });

  it('stops the listing after 30 seconds, with timed out after 30 seconds, whatever the limit a test gives', async () => {
    // A git that sleeps: `exec` makes the sleep the process that the limit stops.
    const slow = createNodeGit({ env: await fakeGit(folder, 'exec sleep 30', hermetic), remoteBranchesTimeoutMs: 400 });
    const began = Date.now();
    expect(await slow.listRemoteBranches(sandbox.reference('billing-api'))).toEqual({ kind: 'failed', output: 'timed out after 30 seconds' });
    expect(Date.now() - began).toBeLessThan(10_000);
  });

  it('runs every command of the branch of the remote in the clone with GIT_TERMINAL_PROMPT=0, whatever the environment says, so that git never waits for a password', async () => {
    const env = await fakeGit(folder, 'echo "$PWD $GIT_TERMINAL_PROMPT $*" >> "$(dirname "$0")/calls"', { ...hermetic, GIT_TERMINAL_PROMPT: '1' });
    const faked = createNodeGit({ env });
    const clone = sandbox.reference('billing-api');
    await faked.listRemoteBranches(clone);
    await faked.prepareExistingBranch(clone, 'ACME-301-export-csv');
    await faked.addWorktreeOnExistingBranch(clone, '/elsewhere/billing-api', 'ACME-301-export-csv');
    await faked.removeFetchLine(clone, 'ACME-301-export-csv');
    const bin = (env.PATH ?? '').split(':')[0] ?? '';
    expect((await readFile(join(bin, 'calls'), 'utf8')).trim().split('\n')).toEqual([
      `${clone} 0 ls-remote --heads origin`,
      `${clone} 0 config --get-all remote.origin.fetch`,
      `${clone} 0 remote set-branches --add origin ACME-301-export-csv`,
      `${clone} 0 fetch --quiet origin ACME-301-export-csv`,
      `${clone} 0 worktree add --quiet /elsewhere/billing-api ACME-301-export-csv`,
      `${clone} 0 config --fixed-value --unset remote.origin.fetch +refs/heads/ACME-301-export-csv:refs/remotes/origin/ACME-301-export-csv`,
    ]);
  });

  it('creates, for ACME-301, the worktree of billing-api on ACME-301-export-csv, tracking the branch of the same name on the remote, with no commit of difference', async () => {
    const target = await subtaskFolder('ACME-301');
    const repo = await cloneOfBillingApi();
    const result = await startSubtask(ports, { target, repo, branch: 'ACME-301-export-csv', existing: true });
    const worktree = join(target.folder, 'billing-api');
    expect(result).toEqual({ kind: 'started', worktree, install: { worktree, repo: 'billing-api', shortKey: '301', command: 'yarn install --frozen-lockfile' } });
    expect(await git.currentBranch(worktree)).toEqual({ kind: 'branch', name: 'ACME-301-export-csv' });
    expect(await sandbox.git(worktree, 'rev-parse', '--abbrev-ref', '@{u}')).toBe('origin/ACME-301-export-csv');
    expect(await sandbox.git(worktree, 'rev-list', '--left-right', '--count', 'HEAD...@{u}')).toBe('0\t0');
    expect(await sandbox.git(worktree, 'log', '-1', '--format=%s')).toBe('ACME-301: export the invoices as CSV');
  });

  it.each([
    ['a clone of the usual kind', []],
    ['a clone of one branch', ['--single-branch']],
  ])('creates, for ACME-302, the worktree of billing-api on export-totals, a branch with no key in its name, in %s: git status -sb says ## export-totals...origin/export-totals', async (_kind, options) => {
    const target = await subtaskFolder('ACME-302');
    const repo = await cloneOfBillingApi(...options);
    const result = await startSubtask(ports, { target, repo, branch: 'export-totals', existing: true });
    const worktree = join(target.folder, 'billing-api');
    expect(result).toMatchObject({ kind: 'started', worktree });
    expect(await sandbox.git(worktree, 'status', '-sb')).toBe('## export-totals...origin/export-totals');
    expect(await git.currentBranch(worktree)).toEqual({ kind: 'branch', name: 'export-totals' });
    expect(await sandbox.git(worktree, 'log', '-1', '--format=%s')).toBe('Export the totals of the invoices');
    expect(await sandbox.git(repo.clone, 'for-each-ref', '--format=%(refname:short)', 'refs/heads/')).toBe('export-totals\nmain');
  });

  it.each([
    ['a clone of the usual kind', []],
    ['a clone of one branch', ['--single-branch']],
  ])('criteria 30 and 39: the box of the name answers a branch of the remote typed, and the Enter creates the worktree of ACME-303 on it, in %s, with no new branch', async (_kind, options) => {
    const target = await subtaskFolder('ACME-303');
    const repo = await cloneOfBillingApi(...options);
    const search = await git.listRemoteBranches(repo.clone);
    const box = await nameBoxOf(git, target, repo, '{key}-{slug}', search);
    const answer = box.kind === 'box' ? box.answer('export-totals') : undefined;
    expect(answer).toEqual({ kind: 'remote', text: 'Branch export-totals is on the remote. Press Enter to start on it.' });
    const result = await startSubtask(ports, { target, repo, branch: 'export-totals', existing: answer?.kind === 'remote' });
    const worktree = join(target.folder, 'billing-api');
    expect(result).toMatchObject({ kind: 'started', worktree });
    expect(await sandbox.git(worktree, 'status', '-sb')).toBe('## export-totals...origin/export-totals');
    expect(await sandbox.git(repo.clone, 'for-each-ref', '--format=%(refname:short)', 'refs/heads/')).toBe('export-totals\nmain');
  });

  it('criterion 40: shows Start failed in billing-api (303), with the first line of the error and Show output, and leaves the folder of the Sub-task and the fetch of the clone as they were, when git cannot create the worktree on the branch of the remote', async () => {
    const target = await subtaskFolder('ACME-303');
    const repo = await cloneOfBillingApi('--single-branch');
    const failing = createNodeGit({ env: await fakeGit(folder, 'case "$*" in *"worktree add"*) echo "fatal: cannot create the worktree of export-totals" >&2; echo "hint: second line" >&2; exit 128;; esac\nexec "$(PATH=${PATH#*:} command -v git)" "$@"', hermetic) });
    const [files, lines] = [await readdir(target.folder), await fetchLines(repo.clone)];
    const result = await startSubtask({ ...ports, git: failing }, { target, repo, branch: 'export-totals', existing: true });
    expect(result).toMatchObject({ kind: 'failed', warning: { text: 'Start failed in billing-api (303). fatal: cannot create the worktree of export-totals', button: 'Show output' } });
    expect(await readdir(target.folder)).toEqual(files);
    expect(await fetchLines(repo.clone)).toEqual(lines);
    expect(await sandbox.git(repo.clone, 'for-each-ref', '--format=%(refname:short)', 'refs/heads/')).toBe('main');
  });

  it('finds the branch of the remote in a clone of one branch, which knows only the default, and creates the worktree on it', async () => {
    const repo = await cloneOfBillingApi('--single-branch');
    expect(await sandbox.git(repo.clone, 'branch', '-r')).not.toContain('ACME-301-export-csv');
    const listed = await git.listRemoteBranches(repo.clone);
    expect(listed.kind === 'branches' && listed.names).toContain('ACME-301-export-csv');
    const target = await subtaskFolder('ACME-301');
    expect(await startSubtask(ports, { target, repo, branch: 'ACME-301-export-csv', existing: true })).toMatchObject({ kind: 'started', worktree: join(target.folder, 'billing-api') });
    expect(await sandbox.git(join(target.folder, 'billing-api'), 'rev-list', '--left-right', '--count', 'HEAD...@{u}')).toBe('0\t0');
  });

  it('adds the branch to the branches the clone fetches once, however many times it is got ready', async () => {
    const repo = await cloneOfBillingApi('--single-branch');
    expect(await git.prepareExistingBranch(repo.clone, 'ACME-301-export-csv')).toEqual({ kind: 'prepared', addedFetchLine: true });
    expect(await git.prepareExistingBranch(repo.clone, 'ACME-301-export-csv')).toEqual({ kind: 'prepared', addedFetchLine: false });
    expect(await fetchLines(repo.clone)).toEqual(['+refs/heads/main:refs/remotes/origin/main', '+refs/heads/ACME-301-export-csv:refs/remotes/origin/ACME-301-export-csv']);
  });

  it('says locked when the fetch of the branch finds the lock of another fetch, as the autofetch of the Git of VS Code leaves it', async () => {
    const repo = await cloneOfBillingApi('--single-branch');
    await mkdir(join(repo.clone, '.git/refs/remotes/origin'), { recursive: true });
    await writeFile(join(repo.clone, '.git/refs/remotes/origin/ACME-301-export-csv.lock'), '');
    const result = await git.prepareExistingBranch(repo.clone, 'ACME-301-export-csv');
    expect(result).toMatchObject({ kind: 'locked', addedFetchLine: true });
    expect(result.kind === 'locked' && result.output.split('\n')[0]).toMatch(/^error: cannot lock ref 'refs\/remotes\/origin\/ACME-301-export-csv': Unable to create '.*\.lock': File exists\.$/);
  });

  it('fails the fetch of a branch the remote has not, with the error of git', async () => {
    const repo = await cloneOfBillingApi();
    expect(await git.prepareExistingBranch(repo.clone, 'ACME-301-gone')).toEqual({ kind: 'failed', output: "fatal: couldn't find remote ref ACME-301-gone", addedFetchLine: true });
  });

  it('takes away the line of fetch of the branch, and only it, even with a name whose dot a pattern would read as any character', async () => {
    const repo = await cloneOfBillingApi('--single-branch');
    await sandbox.git(repo.clone, 'remote', 'set-branches', '--add', 'origin', 'ACME-301-v1-0');
    await git.prepareExistingBranch(repo.clone, 'ACME-301-v1.0');
    expect(await git.removeFetchLine(repo.clone, 'ACME-301-v1.0')).toEqual({ kind: 'removed' });
    expect(await fetchLines(repo.clone)).toEqual(['+refs/heads/main:refs/remotes/origin/main', '+refs/heads/ACME-301-v1-0:refs/remotes/origin/ACME-301-v1-0']);
  });

  it('takes away the line of fetch the click added when the fetch of the branch fails, and nothing is created', async () => {
    const repo = await cloneOfBillingApi('--single-branch');
    const target = await subtaskFolder('ACME-301');
    const result = await startSubtask(ports, { target, repo, branch: 'ACME-301-gone', existing: true });
    expect(result.kind === 'failed' && result.warning.text).toBe("Start failed in billing-api (301). fatal: couldn't find remote ref ACME-301-gone");
    expect(await fetchLines(repo.clone)).toEqual(['+refs/heads/main:refs/remotes/origin/main']);
  });

  it('leaves the line of fetch that was there before the click when the creation fails: the branch is already open in another Sub-task', async () => {
    const repo = await cloneOfBillingApi('--single-branch');
    const first = await subtaskFolder('ACME-301');
    expect(await startSubtask(ports, { target: first, repo, branch: 'ACME-301-export-csv', existing: true })).toMatchObject({ kind: 'started' });
    const lines = await fetchLines(repo.clone);
    const result = await startSubtask(ports, { target: await subtaskFolder('ACME-301'), repo, branch: 'ACME-301-export-csv', existing: true });
    expect(result.kind).toBe('failed');
    expect(await fetchLines(repo.clone)).toEqual(lines);
    expect(lines).toContain('+refs/heads/ACME-301-export-csv:refs/remotes/origin/ACME-301-export-csv');
  });

  it("refuses, with the line of git, a branch already open in another folder: the Reference of admin-tools is on ACME-104-audit-log, and nothing is created", async () => {
    const reference = sandbox.reference('admin-tools');
    await sandbox.git(reference, 'push', '--quiet', 'origin', 'ACME-104-audit-log');
    const target = await subtaskFolder('ACME-104');
    const before = await readdir(target.folder);
    const worktrees = await sandbox.git(reference, 'worktree', 'list', '--porcelain');
    const lines = await fetchLines(reference);
    // referenceBranch is left out on purpose: the adapter ignores it, and the core is what keeps this branch from being picked
    const result = await startSubtask(ports, { target, repo: { name: 'admin-tools', clone: reference, defaultBranch: 'master', shallow: false, referenceBranch: undefined, noAccess: false }, branch: 'ACME-104-audit-log', existing: true });
    expect(result.kind === 'failed' && result.warning.text).toBe(`Start failed in admin-tools (104). fatal: 'ACME-104-audit-log' is already used by worktree at '${reference}'`);
    expect(await readdir(target.folder)).toEqual(before);
    expect(await sandbox.git(reference, 'worktree', 'list', '--porcelain')).toBe(worktrees);
    expect(await sandbox.git(reference, 'branch', '--show-current')).toBe('ACME-104-audit-log');
    expect(await fetchLines(reference)).toEqual(lines);
  });
});
