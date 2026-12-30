import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { GIT_FAILED } from '../core/git-failed.ts';
import { indicatorsOf } from '../core/indicators.ts';
import { createUpdateQueue } from '../core/update-queue.ts';
import type { UpdatePoint } from '../core/update-point.ts';
import { abortUpdateRefused, finishUpdateRefused, undoUpdateApplies, undoUpdateRefused, update, updateRefused, type UpdatePorts, type UpdateTarget, type UpdateTurnPorts } from '../core/update.ts';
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

describe('what the git adapter does to finish the update of a worktree', () => {
  let folder: string;
  let sandbox: Sandbox;
  // A commit needs a name and an email, which the machine's configuration would give and the hermetic one does not.
  const git = createNodeGit({ env: { ...hermetic, GIT_AUTHOR_NAME: 'Sandbox', GIT_AUTHOR_EMAIL: 'sandbox@example.test', GIT_COMMITTER_NAME: 'Sandbox', GIT_COMMITTER_EMAIL: 'sandbox@example.test' } });

  /** The worktree of ACME-201, 5 commits behind main, with which it conflicts in two files. The tests put it back where it was, as the sandbox takes long to build. */
  const acme201 = (): string => sandbox.worktree('ACME-200', 'ACME-201', 'web-app');
  const refOf = (path: string, ref: string): Promise<string> => sandbox.git(path, 'rev-parse', ref).then((text) => text.trim());
  const descriptionOf = async (path: string): Promise<string> => indicatorsOf(await git.readWorktreeStatus(path), path).description;

  /** Merges origin/main into ACME-201 as someone does in the terminal, which stops in conflict in its two files, and resolves and stages both: ready to finish. */
  async function readyToFinish(): Promise<void> {
    const worktree = acme201();
    // git exits 1 when the merge stops in conflict, which the git of the sandbox takes as a failure.
    await sandbox.git(worktree, 'merge', '--no-edit', 'origin/main').catch(() => undefined);
    await writeFile(join(worktree, 'src/invoices/filters.tsx'), "export const filters = ['all', 'paid', 'overdue', 'draft'];\n");
    await writeFile(join(worktree, 'src/invoices/list.tsx'), "export const emptyMessage = 'Nothing to show.';\n");
    await sandbox.git(worktree, 'add', 'src/invoices/filters.tsx', 'src/invoices/list.tsx');
  }

  /** The hook that refuses every message of a commit, put where the repo of the worktree runs its hooks (`core.hooksPath` of Husky, ignored by git), and its path. */
  async function installRefusingHook(): Promise<string> {
    const worktree = acme201();
    const hook = join(worktree, await sandbox.git(worktree, 'rev-parse', '--git-path', 'hooks/commit-msg').then((text) => text.trim()));
    await writeFile(hook, '#!/bin/sh\necho "commit-msg: the message must start with a key" >&2\nexit 1\n');
    await chmod(hook, 0o755);
    return hook;
  }

  /** Takes away the merge, or the commit of the merge, the test left, so that the next test starts from the sandbox as it was. */
  async function cleanUp(before: string): Promise<void> {
    await sandbox.git(acme201(), 'merge', '--abort').catch(() => undefined);
    await sandbox.git(acme201(), 'reset', '--hard', before);
  }

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-git-finish-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it('commits the merge of ACME-201 ready to finish with the default message and two parents, the commit of before and origin/main, and the row loses ↓ and merging', async () => {
    const worktree = acme201();
    const before = await refOf(worktree, 'HEAD');
    const main = await refOf(worktree, 'origin/main');
    await readyToFinish();
    try {
      expect(await descriptionOf(worktree)).toBe('merging · ready to finish ↑2');
      expect(await git.finishMerge(worktree)).toEqual({ kind: 'finished' });
      expect(await sandbox.git(worktree, 'log', '-1', '--format=%P%n%s')).toBe(`${before} ${main}\nMerge remote-tracking branch 'origin/main' into ACME-201-invoice-filters`);
      expect(await refOf(worktree, 'HEAD~1')).toBe(before);
      expect(await git.readWorktreeStatus(worktree)).toMatchObject({ kind: 'read', merging: false, behindDefault: 0, localChanges: [] });
      expect(await descriptionOf(worktree)).toBe('↑3');
    } finally {
      await cleanUp(before);
    }
  });

  it('fails with the line of the hook when a hook of the repo refuses the commit, and leaves the merge in progress with what was resolved', async () => {
    const worktree = acme201();
    const before = await refOf(worktree, 'HEAD');
    await readyToFinish();
    const hook = await installRefusingHook();
    try {
      const refusal = await git.finishMerge(worktree);
      expect(refusal).toEqual({ kind: 'failed', output: 'commit-msg: the message must start with a key' });
      expect(await refOf(worktree, 'HEAD')).toBe(before);
      expect(await git.readWorktreeStatus(worktree)).toMatchObject({ kind: 'read', merging: true });
      expect(await descriptionOf(worktree)).toBe('merging · ready to finish ↑2');
      expect(await sandbox.git(worktree, 'diff', '--cached', '--name-only')).toBe('docs/CHANGELOG.md\nsrc/invoices/filters.tsx\nsrc/invoices/list.tsx');
      const target: UpdateTarget = { worktree, repo: 'web-app', shortKey: '201', extra: false };
      expect(refusal.kind === 'failed' && finishUpdateRefused(target, refusal).text).toBe('Finish failed in web-app (201). commit-msg: the message must start with a key');
    } finally {
      await rm(hook, { force: true });
      await cleanUp(before);
    }
  });

  it('fails, and commits nothing, with a file still in conflict', async () => {
    const worktree = acme201();
    const before = await refOf(worktree, 'HEAD');
    await sandbox.git(worktree, 'merge', '--no-edit', 'origin/main').catch(() => undefined);
    try {
      const refusal = await git.finishMerge(worktree);
      expect(refusal).toMatchObject({ kind: 'failed', output: expect.stringMatching(/^error: Committing is not possible because you have unmerged files\./) as string });
      expect(await refOf(worktree, 'HEAD')).toBe(before);
      expect(await descriptionOf(worktree)).toBe('merging · conflict in 2 files ↑2');
    } finally {
      await cleanUp(before);
    }
  });

  it('fails, and commits nothing, with no merge in progress, even with a file staged: git has no message to use', async () => {
    const worktree = acme201();
    const before = await refOf(worktree, 'HEAD');
    await writeFile(join(worktree, 'src/invoices/page.tsx'), "export const title = 'Staged';\n");
    await sandbox.git(worktree, 'add', 'src/invoices/page.tsx');
    try {
      expect(await git.finishMerge(worktree)).toEqual({ kind: 'failed', output: 'Aborting commit due to empty commit message.' });
      expect(await refOf(worktree, 'HEAD')).toBe(before);
    } finally {
      await cleanUp(before);
    }
  });

  it('fails with nothing in the error, and commits nothing, with no merge in progress and nothing staged: git says nothing to commit on its output, not on its error', async () => {
    const worktree = acme201();
    const before = await refOf(worktree, 'HEAD');
    expect(await git.finishMerge(worktree)).toEqual({ kind: 'failed', output: '' });
    expect(await refOf(worktree, 'HEAD')).toBe(before);
  });

  it('runs git commit --no-edit in the folder of the worktree, with no prompt for a password even when the environment asks for one', async () => {
    const env = await fakeGit(folder, 'echo "prompt=$GIT_TERMINAL_PROMPT cwd=${PWD##*/} args=$*" >&2; exit 1', hermetic);
    const asked = createNodeGit({ env: { ...env, GIT_TERMINAL_PROMPT: '1' } });
    expect(await asked.finishMerge(acme201())).toEqual({ kind: 'failed', output: 'prompt=0 cwd=web-app args=commit --no-edit' });
  });

  it('has no limit of time: a git that takes a second, longer than the limit of the fetch, is waited for', async () => {
    const env = await fakeGit(folder, 'sleep 1', hermetic);
    expect(await createNodeGit({ env, fetchTimeoutMs: 200 }).finishMerge(acme201())).toEqual({ kind: 'finished' });
  });

  it('fails, and does not throw, when git cannot run at all', async () => {
    const without = createNodeGit({ env: { ...hermetic, PATH: join(folder, 'no-git-here') } });
    const result = await without.finishMerge(acme201());
    expect(result).toEqual({ kind: 'failed', output: expect.stringMatching(/\S/) as string });
    expect(result).not.toMatchObject({ output: GIT_FAILED });
  });
});

describe('what the git adapter does to update a worktree with the default branch', () => {
  let folder: string;
  let sandbox: Sandbox;
  // The commit of the merge needs a name and an email, which the machine's configuration would give and the hermetic one does not.
  const git = createNodeGit({ env: { ...hermetic, GIT_AUTHOR_NAME: 'Sandbox', GIT_AUTHOR_EMAIL: 'sandbox@example.test', GIT_COMMITTER_NAME: 'Sandbox', GIT_COMMITTER_EMAIL: 'sandbox@example.test' } });

  /** The worktree of ACME-101, 3 commits behind main, with two files staged; and that of ACME-201, 5 behind, with which it conflicts in two files. The tests put them back where they were. */
  const acme101 = (): string => sandbox.worktree('ACME-100', 'ACME-101', 'billing-api');
  const acme201 = (): string => sandbox.worktree('ACME-200', 'ACME-201', 'web-app');
  const target101: UpdateTarget = { worktree: '', repo: 'billing-api', shortKey: '101', extra: false };
  const refOf = (path: string, ref: string): Promise<string> => sandbox.git(path, 'rev-parse', ref).then((text) => text.trim());
  const descriptionOf = async (path: string): Promise<string> => indicatorsOf(await git.readWorktreeStatus(path), path).description;

  /** The commit of the sandbox ACME-101 is on, and the one with its two files committed, which the tests make and then go back from. */
  interface Commits {
    before: string;
    committed: string;
  }

  /** Commits the two staged files of ACME-101, as the tests of the preview do, so that the Update applies to it. */
  async function commitAcme101(): Promise<Commits> {
    const before = await refOf(acme101(), 'HEAD');
    await sandbox.git(acme101(), '-c', 'user.name=Sandbox', '-c', 'user.email=sandbox@example.test', 'commit', '--quiet', '-m', 'Add the late fee');
    return { before, committed: await refOf(acme101(), 'HEAD') };
  }

  /** Takes ACME-101 back to the commit of the sandbox, with its two files staged as they were, whatever the test left: a merge, or its commit. */
  async function restoreAcme101({ before, committed }: Commits): Promise<void> {
    await sandbox.git(acme101(), 'merge', '--abort').catch(() => undefined);
    await sandbox.git(acme101(), 'reset', '--quiet', '--hard', committed);
    await sandbox.git(acme101(), 'reset', '--quiet', '--soft', before);
  }

  /** The hook that refuses every message of a commit, put where the repo of the worktree runs its hooks (`core.hooksPath` of Husky, ignored by git), and its path. */
  async function installRefusingHook(worktree: string): Promise<string> {
    const hook = join(worktree, await sandbox.git(worktree, 'rev-parse', '--git-path', 'hooks/commit-msg').then((text) => text.trim()));
    await writeFile(hook, '#!/bin/sh\necho "commit-msg: the message must start with a key" >&2\nexit 1\n');
    await chmod(hook, 0o755);
    return hook;
  }

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-git-merge-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it('leaves ACME-101 as it was when the Update is cancelled: the reading and the preview the click makes change no commit and start no merge', async () => {
    const worktree = acme101();
    const commits = await commitAcme101();
    try {
      const head = await refOf(worktree, 'HEAD');
      const status = await git.readWorktreeStatus(worktree);
      if (status.kind !== 'read' || status.defaultCommit === undefined) throw new Error('no reading');
      expect(await git.previewConflicts(worktree, { commit: status.commit, defaultCommit: status.defaultCommit })).toEqual({ kind: 'clean' });
      expect(await refOf(worktree, 'HEAD')).toBe(head);
      expect(await git.readWorktreeStatus(worktree)).toMatchObject({ kind: 'read', merging: false, localChanges: [] });
      expect(await descriptionOf(worktree)).toBe('↓3 ↑1');
    } finally {
      await restoreAcme101(commits);
    }
  });

  it('merges origin/main into ACME-101 committed: exactly one new commit, with two parents, the commit of before and origin/main, the default message, the commits of before kept, and the row loses ↓', async () => {
    const worktree = acme101();
    const commits = await commitAcme101();
    try {
      const head = await refOf(worktree, 'HEAD');
      const main = await refOf(worktree, 'origin/main');
      const history = await sandbox.git(worktree, 'rev-list', 'HEAD');
      expect(await git.mergeDefault(worktree, 'main')).toEqual({ kind: 'merged' });
      expect(await sandbox.git(worktree, 'log', '-1', '--format=%P%n%s')).toBe(`${head} ${main}\nMerge remote-tracking branch 'origin/main' into ACME-101-late-fee`);
      expect(await sandbox.git(worktree, 'rev-list', '--count', `${head}..HEAD`, '--not', main)).toBe('1');
      expect(await sandbox.git(worktree, 'rev-list', 'HEAD^1')).toBe(history);
      expect(await git.readWorktreeStatus(worktree)).toMatchObject({ kind: 'read', merging: false, behindDefault: 0, localChanges: [] });
      expect(await descriptionOf(worktree)).toBe('↑2');
    } finally {
      await restoreAcme101(commits);
    }
  });

  it('fails with the error of git, and changes nothing, when a new file is in the way of the merge: no merge in progress and nothing in conflict', async () => {
    const worktree = acme101();
    const commits = await commitAcme101();
    const inTheWay = join(worktree, 'docs/CHANGELOG.md');
    await mkdir(join(worktree, 'docs'), { recursive: true });
    await writeFile(inTheWay, 'Mine.\n');
    try {
      const head = await refOf(worktree, 'HEAD');
      const refusal = await git.mergeDefault(worktree, 'main');
      expect(refusal).toMatchObject({ kind: 'failed', merging: false, conflicted: false, output: expect.stringMatching(/^error: The following untracked working tree files would be overwritten by merge:\n\tdocs\/CHANGELOG.md\n/) as string });
      expect(await refOf(worktree, 'HEAD')).toBe(head);
      expect(await readFile(inTheWay, 'utf8')).toBe('Mine.\n');
      expect(await git.readWorktreeStatus(worktree)).toMatchObject({ kind: 'read', merging: false, localChanges: [{ path: 'docs/CHANGELOG.md', code: '??' }] });
      const target = { ...target101, worktree };
      expect(refusal.kind === 'failed' && updateRefused(target, refusal).text).toBe('Update failed in billing-api (101). error: The following untracked working tree files would be overwritten by merge:');
    } finally {
      await rm(join(worktree, 'docs'), { recursive: true, force: true });
      await restoreAcme101(commits);
    }
  });

  it('leaves the merge a hook stopped in progress with no file in conflict, and the Update undoes it: the branch on the commit of before, no merge, no local change, and the line of the hook', async () => {
    const worktree = acme101();
    const commits = await commitAcme101();
    const hook = await installRefusingHook(worktree);
    try {
      const head = await refOf(worktree, 'HEAD');
      expect(await git.mergeDefault(worktree, 'main')).toEqual({ kind: 'failed', output: "commit-msg: the message must start with a key\nNot committing merge; use 'git commit' to complete the merge.", merging: true, conflicted: false });
      await git.abortMerge(worktree);

      // The Update as a whole, with the reading and the guards of the window imitated, on the git of the sandbox.
      const ports: UpdatePorts = {
        queue: createUpdateQueue(git),
        read: async () => ({ status: await git.readWorktreeStatus(worktree), preview: undefined }),
        claim: () => true,
        release: () => undefined,
        busy: () => false,
        confirm: () => Promise.resolve(true),
        start: () => true,
        finish: () => undefined,
        point: () => undefined,
        keepPoint: () => Promise.resolve(true),
      };
      const warning = await update(ports, { ...target101, worktree });
      expect(warning?.text).toBe('Update failed in billing-api (101). commit-msg: the message must start with a key');
      expect(await refOf(worktree, 'HEAD')).toBe(head);
      expect(await git.readWorktreeStatus(worktree)).toMatchObject({ kind: 'read', merging: false, localChanges: [] });
      expect(await descriptionOf(worktree)).toBe('↓3 ↑1');
    } finally {
      await rm(hook, { force: true });
      await restoreAcme101(commits);
    }
  });

  it('leaves ACME-201 with a merge in progress and its two files in conflict, which the row shows', async () => {
    const worktree = acme201();
    const before = await refOf(worktree, 'HEAD');
    try {
      expect(await git.mergeDefault(worktree, 'main')).toMatchObject({ kind: 'failed', merging: true, conflicted: true });
      expect(await refOf(worktree, 'HEAD')).toBe(before);
      expect(await descriptionOf(worktree)).toBe('merging · conflict in 2 files ↑2');
    } finally {
      await sandbox.git(worktree, 'merge', '--abort').catch(() => undefined);
    }
  });

  it('updates ACME-101 through the queue although ACME-201, asked first, stops in conflict: ACME-201 keeps its merge in progress and its point waiting, ACME-101 gets the commit of the merge and its point', async () => {
    const commits = await commitAcme101();
    const before201 = await refOf(acme201(), 'HEAD');
    const before101 = await refOf(acme101(), 'HEAD');
    try {
      const queue = createUpdateQueue(git);
      const points = new Map<string, UpdatePoint | undefined>();
      const portsOf = (worktree: string): UpdateTurnPorts => ({
        read: async () => ({ status: await git.readWorktreeStatus(worktree), preview: undefined }),
        keepPoint: (point) => (points.set(worktree, point), Promise.resolve(true)),
      });
      const first = queue.request({ ...target101, worktree: acme201(), repo: 'web-app', shortKey: '201' }, portsOf(acme201()));
      const second = queue.request({ ...target101, worktree: acme101() }, portsOf(acme101()));
      expect(await Promise.all([first, second])).toEqual([undefined, undefined]);
      expect(await git.readWorktreeStatus(acme201())).toMatchObject({ kind: 'read', merging: true, commit: before201 });
      expect(await descriptionOf(acme201())).toBe('merging · conflict in 2 files ↑2');
      expect(points.get(acme201())).toEqual({ branch: 'ACME-201-invoice-filters', before: before201, merge: undefined });
      expect(await sandbox.git(acme101(), 'log', '-1', '--format=%P')).toBe(`${before101} ${await refOf(acme101(), 'origin/main')}`);
      expect(await git.readWorktreeStatus(acme101())).toMatchObject({ kind: 'read', merging: false, behindDefault: 0 });
      expect(points.get(acme101())).toEqual({ branch: 'ACME-101-late-fee', before: before101, merge: await refOf(acme101(), 'HEAD') });
    } finally {
      await sandbox.git(acme201(), 'merge', '--abort').catch(() => undefined);
      await restoreAcme101(commits);
    }
  });

  it('runs git merge --no-edit --no-autostash origin/{default} in the folder of the worktree, with no prompt for a password even when the environment asks for one', async () => {
    const env = await fakeGit(folder, 'if [ "$1" = merge ]; then echo "prompt=$GIT_TERMINAL_PROMPT cwd=${PWD##*/} args=$*" >&2; exit 2; fi; exit 1', hermetic);
    const asked = createNodeGit({ env: { ...env, GIT_TERMINAL_PROMPT: '1' } });
    expect(await asked.mergeDefault(acme201(), 'main')).toEqual({ kind: 'failed', output: 'prompt=0 cwd=web-app args=merge --no-edit --no-autostash origin/main', merging: false, conflicted: false });
  });

  it('has no limit of time: a git that takes a second, longer than the limit of the fetch, is waited for', async () => {
    const env = await fakeGit(folder, 'sleep 1', hermetic);
    expect(await createNodeGit({ env, fetchTimeoutMs: 200 }).mergeDefault(acme201(), 'main')).toEqual({ kind: 'merged' });
  });

  it('fails, and does not throw, when git cannot run at all, with whether a merge is in progress unknown', async () => {
    const without = createNodeGit({ env: { ...hermetic, PATH: join(folder, 'no-git-here') } });
    const result = await without.mergeDefault(acme201(), 'main');
    expect(result).toMatchObject({ kind: 'failed', merging: undefined, conflicted: undefined, output: expect.stringMatching(/\S/) as string });
  });

  it('leaves unknown what a reading that failed after the merge was to say, and adds what git said of it to the output', async () => {
    const merge = 'if [ "$1" = merge ]; then echo "CONFLICT (content): Merge conflict in src/invoices/list.tsx" >&2; exit 1; fi;';
    const statusFails = await fakeGit(folder, `${merge} if [ "$1" = rev-parse ]; then exit 0; fi; echo "fatal: index file corrupt" >&2; exit 128`, hermetic);
    expect(await createNodeGit({ env: statusFails }).mergeDefault(acme201(), 'main')).toEqual({
      kind: 'failed',
      output: 'CONFLICT (content): Merge conflict in src/invoices/list.tsx\nfatal: index file corrupt',
      merging: true,
      conflicted: undefined,
    });
    const revParseFails = await fakeGit(folder, `${merge} exit 128`, hermetic);
    expect(await createNodeGit({ env: revParseFails }).mergeDefault(acme201(), 'main')).toEqual({
      kind: 'failed',
      output: 'CONFLICT (content): Merge conflict in src/invoices/list.tsx\ngit failed',
      merging: undefined,
      conflicted: undefined,
    });
  });
});

describe('what the git adapter does to undo the update of a worktree', () => {
  let folder: string;
  let sandbox: Sandbox;
  // The commit of the merge needs a name and an email, which the machine's configuration would give and the hermetic one does not.
  const git = createNodeGit({ env: { ...hermetic, GIT_AUTHOR_NAME: 'Sandbox', GIT_AUTHOR_EMAIL: 'sandbox@example.test', GIT_COMMITTER_NAME: 'Sandbox', GIT_COMMITTER_EMAIL: 'sandbox@example.test' } });
  const BRANCH = 'ACME-101-late-fee';

  /** The worktree of ACME-101, 3 commits behind main, with two files staged. The tests put it back where it was. */
  const acme101 = (): string => sandbox.worktree('ACME-100', 'ACME-101', 'billing-api');
  const target101: UpdateTarget = { worktree: '', repo: 'billing-api', shortKey: '101', extra: false };
  const refOf = (path: string, ref: string): Promise<string> => sandbox.git(path, 'rev-parse', ref).then((text) => text.trim());
  const descriptionOf = async (path: string): Promise<string> => indicatorsOf(await git.readWorktreeStatus(path), path).description;

  /** ACME-101 with its two files committed, as the tests of the Update do, and then updated with main: the Update point of that Update. */
  async function updateAcme101(): Promise<{ sandboxCommit: string; point: UpdatePoint & { merge: string } }> {
    const worktree = acme101();
    const sandboxCommit = await refOf(worktree, 'HEAD');
    await sandbox.git(worktree, '-c', 'user.name=Sandbox', '-c', 'user.email=sandbox@example.test', 'commit', '--quiet', '-m', 'Add the late fee');
    const before = await refOf(worktree, 'HEAD');
    expect(await git.mergeDefault(worktree, 'main')).toEqual({ kind: 'merged' });
    return { sandboxCommit, point: { branch: BRANCH, before, merge: await refOf(worktree, 'HEAD') } };
  }

  /** Takes ACME-101 back to the commit of the sandbox, with its two files staged as they were, and with no file of the test, whatever the test left. */
  async function restoreAcme101(sandboxCommit: string, committed: string): Promise<void> {
    await sandbox.git(acme101(), 'reset', '--quiet', '--hard', committed);
    await sandbox.git(acme101(), 'clean', '--quiet', '-fd');
    await sandbox.git(acme101(), 'reset', '--quiet', '--soft', sandboxCommit);
  }

  /** The files the merge of the point changed, against the commit of before. */
  const touchedBy = async (point: UpdatePoint & { merge: string }): Promise<string[]> => (await sandbox.git(acme101(), 'diff', '--name-only', point.before, point.merge)).split('\n');

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-git-undo-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it('takes the branch of ACME-101 back from the commit of the merge to the commit of before, and the row back to ↓3', async () => {
    const worktree = acme101();
    const { sandboxCommit, point } = await updateAcme101();
    try {
      expect(await descriptionOf(worktree)).toBe('↑2');
      expect(await git.undoMerge(worktree, point)).toEqual({ kind: 'undone' });
      expect(await refOf(worktree, `refs/heads/${BRANCH}`)).toBe(point.before);
      expect(await refOf(worktree, 'HEAD')).toBe(point.before);
      expect(await sandbox.git(worktree, 'reflog', '-1', '--format=%gs', `refs/heads/${BRANCH}`)).toBe('ticketree: undo update');
      expect(await git.readWorktreeStatus(worktree)).toMatchObject({ kind: 'read', merging: false, localChanges: [] });
      expect(await descriptionOf(worktree)).toBe('↓3 ↑1');
    } finally {
      await restoreAcme101(sandboxCommit, point.before);
    }
  });

  it('keeps every change not committed after the Update in a file the merge did not touch: not staged stays not staged, staged stays staged, and a new file stays', async () => {
    const worktree = acme101();
    const { sandboxCommit, point } = await updateAcme101();
    try {
      expect(await touchedBy(point)).not.toEqual(expect.arrayContaining(['src/late-fee.ts']));
      expect(await touchedBy(point)).not.toEqual(expect.arrayContaining(['src/late-fee.test.ts']));
      await writeFile(join(worktree, 'src/late-fee.ts'), 'export const lateFee = 2;\n');
      await writeFile(join(worktree, 'src/late-fee.test.ts'), 'test("late fee", () => {});\n');
      await sandbox.git(worktree, 'add', 'src/late-fee.test.ts');
      await writeFile(join(worktree, 'notes-of-mine.md'), 'Mine.\n');
      expect(await git.undoMerge(worktree, point)).toEqual({ kind: 'undone' });
      expect(await refOf(worktree, 'HEAD')).toBe(point.before);
      const status = await git.readWorktreeStatus(worktree);
      expect(status.kind === 'read' && [...status.localChanges].sort((a, b) => a.path.localeCompare(b.path))).toEqual([
        { path: 'notes-of-mine.md', oldPath: undefined, code: '??' },
        { path: 'src/late-fee.test.ts', oldPath: undefined, code: 'M ' },
        { path: 'src/late-fee.ts', oldPath: undefined, code: ' M' },
      ]);
      expect(await readFile(join(worktree, 'src/late-fee.ts'), 'utf8')).toBe('export const lateFee = 2;\n');
      expect(await readFile(join(worktree, 'src/late-fee.test.ts'), 'utf8')).toBe('test("late fee", () => {});\n');
      expect(await readFile(join(worktree, 'notes-of-mine.md'), 'utf8')).toBe('Mine.\n');
    } finally {
      await restoreAcme101(sandboxCommit, point.before);
    }
  });

  it('refuses, and changes nothing, with a change not committed in a file the merge touched, staged or not', async () => {
    const worktree = acme101();
    const { sandboxCommit, point } = await updateAcme101();
    try {
      const [touched = ''] = await touchedBy(point);
      for (const staged of [false, true]) {
        await writeFile(join(worktree, touched), 'Mine.\n');
        if (staged) await sandbox.git(worktree, 'add', touched);
        const refusal = await git.undoMerge(worktree, point);
        expect(refusal).toEqual({ kind: 'failed', output: expect.stringMatching(new RegExp(`^error: Entry '${touched}' (not uptodate|would be overwritten by merge)\\. Cannot merge\\.$`)) as string });
        expect(await refOf(worktree, 'HEAD')).toBe(point.merge);
        expect(await readFile(join(worktree, touched), 'utf8')).toBe('Mine.\n');
        expect(await git.readWorktreeStatus(worktree)).toMatchObject({ kind: 'read', merging: false, localChanges: [{ path: touched, code: staged ? 'M ' : ' M' }] });
        const target = { ...target101, worktree };
        expect(refusal.kind === 'failed' && undoUpdateRefused(target, refusal).text).toMatch(new RegExp(`^Undo failed in billing-api \\(101\\)\\. error: Entry '${touched}' `));
        await sandbox.git(worktree, 'reset', '--quiet', '--hard', point.merge);
      }
    } finally {
      await restoreAcme101(sandboxCommit, point.before);
    }
  });

  it('applies while the merge is the last commit of the branch and is not pushed, also with a change out of the way, and not after a push to the remote of the sandbox or a commit on top', async () => {
    const worktree = acme101();
    const { sandboxCommit, point } = await updateAcme101();
    const remote = join(sandbox.remotes, 'billing-api.git');
    const remoteBefore = await sandbox.git(remote, 'rev-parse', '--verify', '--quiet', `refs/heads/${BRANCH}`).catch(() => '');
    const trackingBefore = await sandbox.git(worktree, 'rev-parse', '--verify', '--quiet', `refs/remotes/origin/${BRANCH}`).catch(() => '');
    try {
      expect(undoUpdateApplies(await git.readWorktreeStatus(worktree), point)).toBe(true);
      await writeFile(join(worktree, 'notes-of-mine.md'), 'Mine.\n');
      expect(undoUpdateApplies(await git.readWorktreeStatus(worktree), point)).toBe(true);

      await sandbox.git(worktree, 'push', '--quiet', 'origin', `HEAD:refs/heads/${BRANCH}`);
      expect(await git.readWorktreeStatus(worktree)).toMatchObject({ commit: point.merge, unpushed: 0 });
      expect(undoUpdateApplies(await git.readWorktreeStatus(worktree), point)).toBe(false);

      await sandbox.git(worktree, 'add', 'notes-of-mine.md');
      await sandbox.git(worktree, '-c', 'user.name=Sandbox', '-c', 'user.email=sandbox@example.test', 'commit', '--quiet', '-m', 'Add my notes');
      expect(undoUpdateApplies(await git.readWorktreeStatus(worktree), point)).toBe(false);
    } finally {
      // The remote and what the worktree knows of it go back to where they were, so that no other test depends on the order they run in.
      if (remoteBefore === '') await sandbox.git(remote, 'update-ref', '-d', `refs/heads/${BRANCH}`);
      else await sandbox.git(remote, 'update-ref', `refs/heads/${BRANCH}`, remoteBefore);
      if (trackingBefore === '') await sandbox.git(worktree, 'update-ref', '-d', `refs/remotes/origin/${BRANCH}`);
      else await sandbox.git(worktree, 'update-ref', `refs/remotes/origin/${BRANCH}`, trackingBefore);
      await restoreAcme101(sandboxCommit, point.before);
    }
  });

  it('puts the files back on the commit of the merge, with the changes not committed, when the branch cannot be moved, and fails with the error of update-ref', async () => {
    const worktree = acme101();
    const { sandboxCommit, point } = await updateAcme101();
    const lock = join(await refOf(worktree, '--git-common-dir').then((common) => (common.startsWith('/') ? common : join(worktree, common))), `refs/heads/${BRANCH}.lock`);
    try {
      await writeFile(join(worktree, 'notes-of-mine.md'), 'Mine.\n');
      await writeFile(lock, '');
      const refusal = await git.undoMerge(worktree, point);
      expect(refusal).toEqual({ kind: 'failed', output: expect.stringMatching(new RegExp(`^fatal: update_ref failed for ref 'refs/heads/${BRANCH}': cannot lock ref 'refs/heads/${BRANCH}': Unable to create '.*${BRANCH}\\.lock': File exists\\.`)) as string });
      expect(await refOf(worktree, 'HEAD')).toBe(point.merge);
      expect(await git.readWorktreeStatus(worktree)).toMatchObject({ kind: 'read', merging: false, localChanges: [{ path: 'notes-of-mine.md', code: '??' }] });
    } finally {
      await rm(lock, { force: true });
      await restoreAcme101(sandboxCommit, point.before);
    }
  });

  it('runs read-tree -m -u HEAD {before}, then update-ref with its message and the old commit, in the folder of the worktree, with no prompt for a password even when the environment asks for one', async () => {
    const log = join(folder, 'undo-calls.log');
    const env = await fakeGit(folder, `echo "prompt=$GIT_TERMINAL_PROMPT cwd=\${PWD##*/} $*" >> '${log}'; exit 0`, hermetic);
    const asked = createNodeGit({ env: { ...env, GIT_TERMINAL_PROMPT: '1' } });
    expect(await asked.undoMerge(acme101(), { branch: BRANCH, before: 'b1', merge: 'm2' })).toEqual({ kind: 'undone' });
    expect((await readFile(log, 'utf8')).trim().split('\n')).toEqual(['prompt=0 cwd=billing-api read-tree -m -u HEAD b1', `prompt=0 cwd=billing-api update-ref -m ticketree: undo update refs/heads/${BRANCH} b1 m2`]);
  });

  it('puts the files back with read-tree -m -u {before} {merge} when update-ref fails, and adds what git said of that to the output when it fails too', async () => {
    const log = join(folder, 'undo-back-calls.log');
    const script = `echo "$*" >> '${log}'; if [ "$1" = update-ref ]; then echo "fatal: cannot lock ref" >&2; exit 128; fi; if [ "$4" = b1 ]; then echo "fatal: could not put back" >&2; exit 128; fi; exit 0`;
    const env = await fakeGit(folder, script, hermetic);
    expect(await createNodeGit({ env }).undoMerge(acme101(), { branch: BRANCH, before: 'b1', merge: 'm2' })).toEqual({ kind: 'failed', output: 'fatal: cannot lock ref\nfatal: could not put back' });
    expect((await readFile(log, 'utf8')).trim().split('\n')).toEqual(['read-tree -m -u HEAD b1', `update-ref -m ticketree: undo update refs/heads/${BRANCH} b1 m2`, 'read-tree -m -u b1 m2']);
  });

  it('has no limit of time: a git that takes a second, longer than the limit of the fetch, is waited for', async () => {
    const env = await fakeGit(folder, 'sleep 1', hermetic);
    expect(await createNodeGit({ env, fetchTimeoutMs: 200 }).undoMerge(acme101(), { branch: BRANCH, before: 'b1', merge: 'm2' })).toEqual({ kind: 'undone' });
  });

  it('fails, and does not throw, when git cannot run at all', async () => {
    const without = createNodeGit({ env: { ...hermetic, PATH: join(folder, 'no-git-here') } });
    expect(await without.undoMerge(acme101(), { branch: BRANCH, before: 'b1', merge: 'm2' })).toEqual({ kind: 'failed', output: expect.stringMatching(/\S/) as string });
  });
});
