import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { indicatorsOf } from '../core/indicators.ts';
import { startSubtask, type StartTarget } from '../core/start-subtask.ts';
import { fakeGit } from './fake-git.ts';
import { createNodeGit } from './git.ts';

// The machine's git configuration never counts (CODING_STANDARDS.md 15).
const hermetic = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };

describe('what the git adapter does to start a Sub-task on a new branch', () => {
  let folder: string;
  let sandbox: Sandbox;
  const git = createNodeGit({ env: hermetic });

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
    const result = await startSubtask(git, { target: acme102(), repo: webApp(), branch: 'ACME-102-show-late-fee' });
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
    const result = await startSubtask(git, { target: acme102(), repo: webApp(), branch: 'bad..name' });
    expect(result.kind === 'failed' && result.warning.text).toBe("Start failed in web-app (102). fatal: 'bad..name' is not a valid branch name");
  });

  it('refuses a name the clone already has, with the error of git, and creates nothing', async () => {
    const target: StartTarget = { ...acme102(), key: 'ACME-301', shortKey: '301', folder: join(sandbox.storiesRoot, 'ACME-300', 'ACME-301') };
    const before = await readdir(target.folder);
    const result = await startSubtask(git, { target, repo: webApp(), branch: 'ACME-201-invoice-filters' });
    expect(result.kind === 'failed' && result.warning.text).toBe("Start failed in web-app (301). fatal: a branch named 'ACME-201-invoice-filters' already exists");
    expect(await readdir(target.folder)).toEqual(before);
  });

  it('runs both commands in the clone with GIT_TERMINAL_PROMPT=0, whatever the environment says, so that git never waits for a password', async () => {
    const env = await fakeGit(folder, 'echo "$PWD $GIT_TERMINAL_PROMPT $*" >> "$(dirname "$0")/calls"', { ...hermetic, GIT_TERMINAL_PROMPT: '1' });
    const faked = createNodeGit({ env });
    const clone = sandbox.reference('billing-api');
    await faked.listLocalBranches(clone);
    await faked.addWorktreeOnNewBranch(clone, '/elsewhere/billing-api', 'ACME-301-x', 'main');
    const bin = (env.PATH ?? '').split(':')[0] ?? '';
    expect((await readFile(join(bin, 'calls'), 'utf8')).trim().split('\n')).toEqual([
      `${clone} 0 for-each-ref --format=%(refname:short) refs/heads/`,
      `${clone} 0 worktree add --quiet --no-track -b ACME-301-x /elsewhere/billing-api origin/main`,
    ]);
  });
});
