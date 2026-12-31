import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { EXAMPLE_WORKTREES } from '../../sim/ports/example-worktrees.ts';
import { fakeGit } from './fake-git.ts';
import { createNodeGit } from './git.ts';

// The machine's git configuration never counts (CODING_STANDARDS.md 15).
const hermetic = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };

describe('what the git adapter measures of a worktree before it is removed', () => {
  let folder: string;
  let sandbox: Sandbox;
  const git = createNodeGit({ env: hermetic });

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-git-measure-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  const acme101 = () => sandbox.worktree('ACME-100', 'ACME-101', 'billing-api');
  const acme201 = () => sandbox.worktree('ACME-200', 'ACME-201', 'web-app');

  it('reads ACME-101 as 2 local changes and 0 commits not pushed, and its ignored files as the one that Husky generates', async () => {
    const status = await git.readWorktreeStatus(acme101());
    expect(status.kind === 'read' && [status.localChanges.length, status.unpushed]).toEqual([2, 0]);
    expect(await git.listIgnoredFiles(acme101())).toEqual({ kind: 'files', paths: ['.husky/_/.gitignore'] });
  });

  it('lists the ignored files of the three worktrees of the sandbox as the example worktrees say, so that the example cannot drift from the real git', async () => {
    for (const { path, ignored } of EXAMPLE_WORKTREES) {
      const reading = await git.listIgnoredFiles(join(sandbox.workspace, path));
      expect(reading, path).toEqual({ kind: 'files', paths: ignored ?? [] });
    }
  });

  it('reads ACME-201 as 2 commits not pushed', async () => {
    const status = await git.readWorktreeStatus(acme201());
    expect(status.kind === 'read' && status.unpushed).toBe(2);
  });

  it('lists every ignored file, one path for each file and none for a folder, whole and relative to the root of the worktree', async () => {
    // A worktree of its own, so that the files this test makes are not in the ones the other tests read.
    const worktree = join(folder, 'scratch');
    await sandbox.git(sandbox.reference('web-app'), 'worktree', 'add', '--quiet', '--no-track', '-b', 'ACME-9-scratch', worktree, 'origin/main');
    await writeFile(join(worktree, '.gitignore'), 'node_modules/\n.env\n');
    await writeFile(join(worktree, '.env'), 'KEY=fake\n');
    await mkdir(join(worktree, 'node_modules/left-pad'), { recursive: true });
    await writeFile(join(worktree, 'node_modules/left-pad/index.js'), '');
    await mkdir(join(worktree, 'packages/a/node_modules/x'), { recursive: true });
    await writeFile(join(worktree, 'packages/a/node_modules/x/index.js'), '');
    const reading = await git.listIgnoredFiles(worktree);
    expect(reading.kind === 'files' && [...reading.paths].sort()).toEqual(['.env', 'node_modules/left-pad/index.js', 'packages/a/node_modules/x/index.js']);
  });

  it('fails the listing of a folder that is no worktree, with the first line of the error of git', async () => {
    const reading = await git.listIgnoredFiles(folder);
    expect(reading.kind === 'failed' && reading.detail).toMatch(/^fatal: not a git repository/);
  });

  it('gives the folder of the clone of billing-api for its worktree, and for the clone itself', async () => {
    expect(await git.readCloneFolder(acme101())).toEqual({ kind: 'clone', folder: sandbox.reference('billing-api') });
    expect(await git.readCloneFolder(sandbox.reference('billing-api'))).toEqual({ kind: 'clone', folder: sandbox.reference('billing-api') });
  });

  it('fails the folder of the clone of a folder that is no worktree, with the first line of the error of git', async () => {
    const reading = await git.readCloneFolder(folder);
    expect(reading.kind === 'failed' && reading.detail).toMatch(/^fatal: not a git repository/);
  });
});

describe('what the git adapter does to take away a worktree and its branch', () => {
  let folder: string;
  let sandbox: Sandbox;
  let scratchCount = 0;
  const git = createNodeGit({ env: hermetic });

  // The sandbox is made again for each test: taking away a worktree and its branch changes what the next test reads.
  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-git-remove-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  const acme101 = () => sandbox.worktree('ACME-100', 'ACME-101', 'billing-api');
  const acme201 = () => sandbox.worktree('ACME-200', 'ACME-201', 'web-app');
  const worktreeList = (clone: string) => sandbox.git(clone, 'worktree', 'list', '--porcelain');
  const branchesOf = async (clone: string) => (await sandbox.git(clone, 'for-each-ref', '--format=%(refname:lstrip=2)', 'refs/heads/')).split('\n').sort();

  /** A worktree of the clone of its own, on a new branch from `origin/main`, which a test may take away or change. The branch tracks nothing, as the one of a Start, unless `track` says so. */
  async function extraWorktree(clone: string, branch: string, track = false): Promise<string> {
    const path = join(folder, `extra-${++scratchCount}`);
    await sandbox.git(clone, 'worktree', 'add', '--quiet', track ? '--track' : '--no-track', '-b', branch, path, 'origin/main');
    return path;
  }

  it('takes away ACME-101 with its local changes: the folder goes, git no longer lists it, and the files of the Sub-task stay', async () => {
    const clone = sandbox.reference('billing-api');
    const subtask = join(sandbox.storiesRoot, 'ACME-100', 'ACME-101');
    // The issue file and the four plan tickets, and nothing of the worktree.
    const filesOfSubtask = async () => (await readdir(subtask, { recursive: true })).filter((path) => path !== 'billing-api' && !path.startsWith('billing-api/')).sort();
    const before = await filesOfSubtask();
    expect(before).toEqual(['ticket.md', 'tickets', 'tickets/01-calculate-late-fee.md', 'tickets/02-expose-late-fee-in-api.md', 'tickets/03-round-per-invoice.md', 'tickets/04-record-fee-on-payment.md']);
    expect(await git.removeRegisteredWorktree(clone, acme101())).toEqual({ kind: 'removed' });
    await expect(readdir(acme101())).rejects.toMatchObject({ code: 'ENOENT' });
    expect(await worktreeList(clone)).not.toContain(acme101());
    expect(await filesOfSubtask()).toEqual(before);
  });

  it('leaves another worktree of the same repo listed and working', async () => {
    const clone = sandbox.reference('billing-api');
    const other = await extraWorktree(clone, 'ACME-9-other');
    expect(await git.removeRegisteredWorktree(clone, acme101())).toEqual({ kind: 'removed' });
    expect(await worktreeList(clone)).toContain(`worktree ${other}`);
    expect(await sandbox.git(other, 'status', '--porcelain')).toBe('');
  });

  it('refuses a folder that is no worktree, with the first line git gives, and does not delete it', async () => {
    const clone = sandbox.reference('billing-api');
    const leftover = join(folder, 'leftover');
    await mkdir(join(leftover, 'src'), { recursive: true });
    await writeFile(join(leftover, 'src', 'half.ts'), 'half\n');
    const result = await git.removeRegisteredWorktree(clone, leftover);
    expect(result).toEqual({ kind: 'failed', output: `fatal: '${leftover}' is not a working tree` });
    expect(await readFile(join(leftover, 'src', 'half.ts'), 'utf8')).toBe('half\n');
  });

  it('refuses ACME-201-invoice-filters as not merged, and the branch stays in the clone', async () => {
    const clone = sandbox.reference('web-app');
    await git.removeRegisteredWorktree(clone, acme201());
    const result = await git.deleteBranchIfMerged(clone, 'ACME-201-invoice-filters');
    // The first line is the one the core reads; the lines of advice after it change with the version of git, so only the one that says how to force the deletion is checked.
    expect(result.kind).toBe('notMerged');
    const output = result.kind === 'notMerged' ? result.output : '';
    expect(output.split('\n')[0]).toBe("error: the branch 'ACME-201-invoice-filters' is not fully merged");
    expect(output).toContain("hint: If you are sure you want to delete it, run 'git branch -D ACME-201-invoice-filters'");
    expect(await branchesOf(clone)).toContain('ACME-201-invoice-filters');
  });

  it('deletes a branch that is merged into the default, one the test makes', async () => {
    const clone = sandbox.reference('web-app');
    const worktree = await extraWorktree(clone, 'ACME-9-merged');
    await sandbox.git(worktree, 'commit', '--quiet', '--allow-empty', '-m', 'Work');
    await sandbox.git(clone, 'merge', '--quiet', '--no-ff', '-m', 'Merge ACME-9', 'ACME-9-merged');
    await git.removeRegisteredWorktree(clone, worktree);
    expect(await git.deleteBranchIfMerged(clone, 'ACME-9-merged')).toEqual({ kind: 'deleted' });
    expect(await branchesOf(clone)).not.toContain('ACME-9-merged');
  });

  it('compares a branch with the remote branch it tracks and not with the default of the clone: merged in main of the clone but not in origin/main, it is refused', async () => {
    const clone = sandbox.reference('web-app');
    const worktree = await extraWorktree(clone, 'ACME-9-tracking', true);
    await sandbox.git(worktree, 'commit', '--quiet', '--allow-empty', '-m', 'Work');
    await sandbox.git(clone, 'merge', '--quiet', '--no-ff', '-m', 'Merge ACME-9', 'ACME-9-tracking');
    await git.removeRegisteredWorktree(clone, worktree);
    const result = await git.deleteBranchIfMerged(clone, 'ACME-9-tracking');
    expect(result.kind === 'notMerged' && result.output).toMatch(/that is not yet merged to\s+'refs\/remotes\/origin\/main', even though it is merged to HEAD/);
    expect(await branchesOf(clone)).toContain('ACME-9-tracking');
  });

  it('deletes ACME-101-late-fee, which is the same as its own branch on the remote: gone from the clone, still on the remote', async () => {
    const clone = sandbox.reference('billing-api');
    await git.removeRegisteredWorktree(clone, acme101());
    expect(await git.deleteBranchIfMerged(clone, 'ACME-101-late-fee')).toEqual({ kind: 'deleted' });
    expect(await branchesOf(clone)).toEqual(['main']);
    expect(await sandbox.git(clone, 'ls-remote', '--heads', 'origin', 'ACME-101-late-fee')).toMatch(/refs\/heads\/ACME-101-late-fee$/);
  });

  it('fails, and not as not merged, for the branch a worktree is on, and for a branch the clone does not have', async () => {
    const clone = sandbox.reference('billing-api');
    expect(await git.deleteBranchIfMerged(clone, 'ACME-101-late-fee')).toEqual({ kind: 'failed', output: `error: cannot delete branch 'ACME-101-late-fee' used by worktree at '${acme101()}'` });
    expect(await git.deleteBranchIfMerged(clone, 'ACME-99-none')).toEqual({ kind: 'failed', output: "error: branch 'ACME-99-none' not found" });
  });

  it('runs the removal and the deletion in the clone with GIT_TERMINAL_PROMPT=0, whatever the environment says, with the commands of the spec', async () => {
    const env = await fakeGit(folder, 'echo "$PWD $GIT_TERMINAL_PROMPT $*" >> "$(dirname "$0")/calls"', { ...hermetic, GIT_TERMINAL_PROMPT: '1' });
    const faked = createNodeGit({ env });
    const clone = sandbox.reference('billing-api');
    await faked.removeRegisteredWorktree(clone, '/elsewhere/billing-api');
    await faked.deleteBranchIfMerged(clone, 'ACME-301-x');
    await faked.listIgnoredFiles(acme101());
    await faked.readCloneFolder(acme101());
    const bin = (env.PATH ?? '').split(':')[0] ?? '';
    expect((await readFile(join(bin, 'calls'), 'utf8')).trim().split('\n')).toEqual([
      `${clone} 0 worktree remove --force /elsewhere/billing-api`,
      `${clone} 0 branch -d ACME-301-x`,
      `${acme101()} 0 ls-files --others --ignored --exclude-standard -z`,
      `${acme101()} 0 rev-parse --path-format=absolute --git-common-dir`,
    ]);
  });
});
