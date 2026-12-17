import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { GIT_FAILED } from '../core/first-line.ts';
import { indicatorsOf } from '../core/indicators.ts';
import { abortUpdateRefused, type UpdateTarget } from '../core/update.ts';
import { fakeGit } from './fake-git.ts';
import { createNodeGit } from './git.ts';

// The machine's git configuration never counts (CODING_STANDARDS.md 15).
const hermetic = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };

describe('what the git adapter does to abort the update of a worktree', () => {
  let folder: string;
  let sandbox: Sandbox;
  const git = createNodeGit({ env: hermetic });

  /** The worktree of ACME-201, 5 commits behind main, with which it conflicts in two files. The tests put it back where it was, as the sandbox takes long to build. */
  const acme201 = (): string => sandbox.worktree('ACME-200', 'ACME-201', 'web-app');
  const refOf = (path: string, ref: string): Promise<string> => sandbox.git(path, 'rev-parse', ref).then((text) => text.trim());
  const descriptionOf = async (path: string): Promise<string> => indicatorsOf(await git.readWorktreeStatus(path), path).description;

  /** Merges origin/main into ACME-201 as the Update does, or as someone does in the terminal, which stops in conflict in its two files. */
  async function mergeAcme201(): Promise<void> {
    // git exits 1 when the merge stops in conflict, which the git of the sandbox takes as a failure.
    await sandbox.git(acme201(), 'merge', '--no-edit', 'origin/main').catch(() => undefined);
  }

  /** Takes away a merge the test left, if any, so that the next test starts from the sandbox as it was. */
  async function cleanUp(): Promise<void> {
    await sandbox.git(acme201(), 'merge', '--abort').catch(() => undefined);
  }

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-git-update-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it('takes ACME-201 in conflict back to the commit it was on, with no merge in progress and no local change, and the row back to ↓5 ↑2', async () => {
    const worktree = acme201();
    const before = await refOf(worktree, 'HEAD');
    await mergeAcme201();
    try {
      expect(await descriptionOf(worktree)).toBe('merging · conflict in 2 files ↑2');
      expect(await git.abortMerge(worktree)).toEqual({ kind: 'aborted' });
      expect(await refOf(worktree, 'HEAD')).toBe(before);
      expect(await git.readWorktreeStatus(worktree)).toMatchObject({ kind: 'read', merging: false, localChanges: [] });
      expect(await descriptionOf(worktree)).toBe('↓5 ↑2');
    } finally {
      await cleanUp();
    }
  });

  it('discards the files already resolved and staged too, and the merge with them', async () => {
    const worktree = acme201();
    const before = await refOf(worktree, 'HEAD');
    await mergeAcme201();
    try {
      await writeFile(join(worktree, 'src/invoices/filters.tsx'), 'export const filters = [];\n');
      await writeFile(join(worktree, 'src/invoices/list.tsx'), 'export const list = [];\n');
      await sandbox.git(worktree, 'add', 'src/invoices/filters.tsx', 'src/invoices/list.tsx');
      expect(await descriptionOf(worktree)).toBe('merging · ready to finish ↑2');
      expect(await git.abortMerge(worktree)).toEqual({ kind: 'aborted' });
      expect(await refOf(worktree, 'HEAD')).toBe(before);
      expect(await git.readWorktreeStatus(worktree)).toMatchObject({ kind: 'read', merging: false, localChanges: [] });
    } finally {
      await cleanUp();
    }
  });

  it('fails with all of the error, and changes nothing, when no merge is in progress any more', async () => {
    const worktree = acme201();
    const before = await refOf(worktree, 'HEAD');
    const refusal = await git.abortMerge(worktree);
    expect(refusal).toEqual({ kind: 'failed', output: 'fatal: There is no merge to abort (MERGE_HEAD missing).' });
    expect(await refOf(worktree, 'HEAD')).toBe(before);
    const target: UpdateTarget = { worktree, repo: 'web-app', shortKey: '201', extra: false };
    expect(refusal.kind === 'failed' && abortUpdateRefused(target, refusal).text).toBe('Abort failed in web-app (201). fatal: There is no merge to abort (MERGE_HEAD missing).');
  });

  it('runs git merge --abort in the folder of the worktree, with no prompt for a password even when the environment asks for one', async () => {
    const env = await fakeGit(folder, 'echo "prompt=$GIT_TERMINAL_PROMPT cwd=${PWD##*/} args=$*" >&2; exit 1', hermetic);
    const asked = createNodeGit({ env: { ...env, GIT_TERMINAL_PROMPT: '1' } });
    expect(await asked.abortMerge(acme201())).toEqual({ kind: 'failed', output: 'prompt=0 cwd=web-app args=merge --abort' });
  });

  it('has no limit of time: a git that takes a second, longer than the limit of the fetch, is waited for', async () => {
    const env = await fakeGit(folder, 'sleep 1', hermetic);
    expect(await createNodeGit({ env, fetchTimeoutMs: 200 }).abortMerge(acme201())).toEqual({ kind: 'aborted' });
  });

  it('fails, and does not throw, when git cannot run at all', async () => {
    const without = createNodeGit({ env: { ...hermetic, PATH: join(folder, 'no-git-here') } });
    const result = await without.abortMerge(acme201());
    expect(result).toEqual({ kind: 'failed', output: expect.stringMatching(/\S/) as string });
    expect(result).not.toMatchObject({ output: GIT_FAILED });
  });

  it('fails with nothing in all of the error when git exits 128 and writes nothing', async () => {
    const env = await fakeGit(folder, 'exit 128', hermetic);
    expect(await createNodeGit({ env }).abortMerge(acme201())).toEqual({ kind: 'failed', output: '' });
  });
});
