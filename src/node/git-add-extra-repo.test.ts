import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { addExtraRepo, type AddExtraRepoTarget } from '../core/add-extra-repo.ts';
import { createSystemClock } from './clock.ts';
import { createNodeDisk } from './disk.ts';
import { createNodeGit } from './git.ts';

// The machine's git configuration never counts (CODING_STANDARDS.md 15).
const hermetic = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };

describe('what the git adapter does to add a worktree of web-app to ACME-101, which has the worktree of billing-api', () => {
  let folder: string;
  let sandbox: Sandbox;
  const git = createNodeGit({ env: hermetic });
  const ports = { git, disk: createNodeDisk(), clock: createSystemClock() };

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-git-add-extra-repo-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  const acme101 = (): AddExtraRepoTarget => {
    const subtask = join(sandbox.storiesRoot, 'ACME-100', 'ACME-101');
    return {
      key: 'ACME-101',
      shortKey: '101',
      folder: subtask,
      repo: 'billing-api',
      title: '[billing-api] Calculate late fees',
      prBranch: undefined,
      worktree: join(subtask, 'billing-api'),
      used: ['billing-api'],
      planRepos: ['billing-api'],
    };
  };
  const webApp = () => ({ name: 'web-app', clone: sandbox.reference('web-app'), defaultBranch: 'main', shallow: false, referenceBranch: undefined, noAccess: false });
  const primaryFile = () => join(sandbox.storiesRoot, '.ticketree', 'primary-repos.json');
  /** What git says of a worktree: its commit, its branch and its changed files. */
  const stateOf = async (worktree: string) => [
    await sandbox.git(worktree, 'rev-parse', 'HEAD'),
    await sandbox.git(worktree, 'branch', '--show-current'),
    await sandbox.git(worktree, 'status', '--porcelain'),
  ];

  it('leaves nothing half made when git refuses the name: the folder of ACME-101 as it was, no new worktree of web-app, and the primary repo it saved taken out: criterion 33', async () => {
    const target = acme101();
    const before = (await readdir(target.folder)).sort();
    const worktrees = await sandbox.git(sandbox.reference('web-app'), 'worktree', 'list', '--porcelain');
    try {
      const outcome = await addExtraRepo(ports, sandbox.storiesRoot, { target, repo: webApp(), branch: 'bad..name' });
      expect(outcome.kind === 'failed' && outcome.warning.text).toBe("Start failed in web-app (101). fatal: 'bad..name' is not a valid branch name");
      expect((await readdir(target.folder)).sort()).toEqual(before);
      expect(await sandbox.git(sandbox.reference('web-app'), 'worktree', 'list', '--porcelain')).toBe(worktrees);
      expect(JSON.parse(await readFile(primaryFile(), 'utf8'))).toEqual({ version: 1, subtasks: {} });
    } finally {
      await rm(primaryFile(), { force: true });
    }
  });

  it('creates the worktree of web-app in the folder of ACME-101, next to billing-api, which keeps its commit, its branch and its changed files, and saves billing-api as the primary: criteria 29 and 31', async () => {
    const target = acme101();
    const billingApi = await stateOf(target.worktree);
    const worktree = join(target.folder, 'web-app');
    try {
      const outcome = await addExtraRepo(ports, sandbox.storiesRoot, { target, repo: webApp(), branch: 'ACME-101-invoice' });
      expect(outcome).toEqual({ kind: 'added', worktree });
      expect(await git.isWorktreeRoot(worktree)).toEqual({ root: true });
      expect(await git.currentBranch(worktree)).toEqual({ kind: 'branch', name: 'ACME-101-invoice' });
      expect(await sandbox.git(sandbox.reference('web-app'), 'worktree', 'list', '--porcelain')).toContain(`worktree ${worktree}`);
      expect(await stateOf(target.worktree)).toEqual(billingApi);
      expect(JSON.parse(await readFile(primaryFile(), 'utf8'))).toEqual({ version: 1, subtasks: { 'ACME-101': 'billing-api' } });
    } finally {
      // The sandbox does not change: the test takes the worktree and its branch away.
      await sandbox.git(sandbox.reference('web-app'), 'worktree', 'remove', '--force', worktree);
      await sandbox.git(sandbox.reference('web-app'), 'branch', '-D', 'ACME-101-invoice');
      await rm(primaryFile(), { force: true });
    }
  });
});
