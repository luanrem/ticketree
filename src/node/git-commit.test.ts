import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { commit, commitRefused, type CommitPorts, type CommitTarget } from '../core/commit.ts';
import { indicatorsOf } from '../core/indicators.ts';
import { fakeGit } from './fake-git.ts';
import { createNodeGit } from './git.ts';

// The machine's git configuration never counts (CODING_STANDARDS.md 15); the commit needs someone to be its author.
const hermetic = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_TERMINAL_PROMPT: '0',
  GIT_AUTHOR_NAME: 'Sandbox',
  GIT_AUTHOR_EMAIL: 'sandbox@example.test',
  GIT_COMMITTER_NAME: 'Sandbox',
  GIT_COMMITTER_EMAIL: 'sandbox@example.test',
};

describe('what the git adapter does to commit what is staged in a worktree', () => {
  let folder: string;
  let sandbox: Sandbox;
  const git = createNodeGit({ env: hermetic });

  /** The worktree of ACME-101, with 2 files staged. The tests put it back where it was, as the sandbox takes long to build. */
  const acme101 = (): string => sandbox.worktree('ACME-100', 'ACME-101', 'billing-api');
  const acme202 = (): string => sandbox.worktree('ACME-200', 'ACME-202', 'shared-types');
  const headOf = (path: string): Promise<string> => sandbox.git(path, 'rev-parse', 'HEAD').then((text) => text.trim());
  const countSince = (path: string, before: string): Promise<string> => sandbox.git(path, 'rev-list', '--count', `${before}..HEAD`).then((text) => text.trim());
  /** What the worktree has to commit, as `status --porcelain` says it, one `XY path` for each file, sorted. */
  const statusOf = async (path: string): Promise<string[]> => {
    const status = await git.readWorktreeStatus(path);
    return status.kind === 'read' ? status.localChanges.map(({ code, path: file }) => `${code} ${file}`).sort() : [];
  };
  const descriptionOf = async (path: string): Promise<string> => indicatorsOf(await git.readWorktreeStatus(path), path).description;

  /** The hook that refuses every commit, put where the repo of the worktree runs its hooks (`core.hooksPath` of Husky, `.husky/_`, ignored by git), and its path. */
  async function installRefusingHook(worktree: string): Promise<string> {
    const hook = join(worktree, await sandbox.git(worktree, 'rev-parse', '--git-path', 'hooks/pre-commit').then((text) => text.trim()));
    await writeFile(hook, '#!/bin/sh\necho "pre-commit: lint found 2 errors" >&2\necho "src/late-fee.ts: missing return type" >&2\nexit 1\n');
    await chmod(hook, 0o755);
    return hook;
  }

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-git-commit-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it('creates exactly one commit in ACME-101, with the 2 files that were staged and the message as typed, and leaves nothing staged', async () => {
    const worktree = acme101();
    const before = await headOf(worktree);
    try {
      expect(await descriptionOf(worktree)).toBe('↓3 ●2');
      expect(await git.commit(worktree, 'ACME-101: calculate the late fee')).toEqual({ kind: 'committed' });
      expect(await countSince(worktree, before)).toBe('1');
      expect((await sandbox.git(worktree, 'log', '-1', '--format=%B')).trimEnd()).toBe('ACME-101: calculate the late fee');
      expect((await sandbox.git(worktree, 'show', '--name-only', '--format=', 'HEAD')).split('\n').sort()).toEqual(['src/late-fee.test.ts', 'src/late-fee.ts']);
      expect(await statusOf(worktree)).toEqual([]);
      expect(await descriptionOf(worktree)).toBe('↓3 ↑1');
    } finally {
      // Back to the commit of the sandbox, with the two files staged as they were.
      await sandbox.git(worktree, 'reset', '--quiet', '--soft', before);
    }
    expect(await statusOf(worktree)).toEqual(['A  src/late-fee.test.ts', 'M  src/late-fee.ts']);
  });

  it('takes nothing that is out of the stage, neither a file changed without stage nor a new file that git does not follow, and passes no path', async () => {
    const worktree = acme101();
    const before = await headOf(worktree);
    await writeFile(join(worktree, 'src/invoice.ts'), 'export interface Invoice {\n  id: string;\n}\n');
    await writeFile(join(worktree, 'notes.txt'), 'a note\n');
    try {
      expect(await git.commit(worktree, 'ACME-101: only what was staged')).toEqual({ kind: 'committed' });
      expect((await sandbox.git(worktree, 'show', '--name-only', '--format=', 'HEAD')).split('\n').sort()).toEqual(['src/late-fee.test.ts', 'src/late-fee.ts']);
      expect(await statusOf(worktree)).toEqual([' M src/invoice.ts', '?? notes.txt']);
    } finally {
      await sandbox.git(worktree, 'reset', '--quiet', '--soft', before);
      await sandbox.git(worktree, 'checkout', '--', 'src/invoice.ts');
      await rm(join(worktree, 'notes.txt'), { force: true });
    }
    expect(await statusOf(worktree)).toEqual(['A  src/late-fee.test.ts', 'M  src/late-fee.ts']);
  });

  it('writes a message with only the key as ACME-101:, because git commit -m cleans the end of the message', async () => {
    const worktree = acme101();
    const before = await headOf(worktree);
    try {
      expect(await git.commit(worktree, 'ACME-101: ')).toEqual({ kind: 'committed' });
      expect(await sandbox.git(worktree, 'log', '-1', '--format=%B')).toBe('ACME-101:');
    } finally {
      await sandbox.git(worktree, 'reset', '--quiet', '--soft', before);
    }
  });

  it('keeps a message with quotes, a dollar sign and a newline as it is, since git gets it as one argument and no shell reads it', async () => {
    const worktree = acme101();
    const before = await headOf(worktree);
    const message = 'ACME-101: add "late" fee, don\'t round $HOME `date`!\n\nWith a body.';
    try {
      expect(await git.commit(worktree, message)).toEqual({ kind: 'committed' });
      expect((await sandbox.git(worktree, 'log', '-1', '--format=%B')).trimEnd()).toBe(message);
    } finally {
      await sandbox.git(worktree, 'reset', '--quiet', '--soft', before);
    }
  });

  it('runs the hooks of the repo, and fails with all of the error when one refuses: no commit, and the 2 files still staged', async () => {
    const worktree = acme101();
    const before = await headOf(worktree);
    const hook = await installRefusingHook(worktree);
    try {
      const refusal = await git.commit(worktree, 'ACME-101: calculate the late fee');
      expect(refusal).toEqual({ kind: 'failed', output: 'pre-commit: lint found 2 errors\nsrc/late-fee.ts: missing return type' });
      expect(await headOf(worktree)).toBe(before);
      expect(await statusOf(worktree)).toEqual(['A  src/late-fee.test.ts', 'M  src/late-fee.ts']);
      expect(await descriptionOf(worktree)).toBe('↓3 ●2');
      const target = { worktree, repo: 'billing-api', shortKey: '101' };
      expect(refusal.kind === 'failed' && commitRefused(target, refusal)).toEqual({
        text: 'Commit failed in billing-api (101). pre-commit: lint found 2 errors',
        button: 'Show output',
        outputLine: `${worktree}: pre-commit: lint found 2 errors`,
        moreOutputLines: ['pre-commit: lint found 2 errors', 'src/late-fee.ts: missing return type'],
      });
    } finally {
      await rm(hook, { force: true });
    }
    // With the hook gone the same commit works, so it was the hook that stopped it.
    try {
      expect(await git.commit(worktree, 'ACME-101: calculate the late fee')).toEqual({ kind: 'committed' });
    } finally {
      await sandbox.git(worktree, 'reset', '--quiet', '--soft', before);
    }
  });

  it('fails, and commits nothing, with nothing staged, even with a tracked file changed out of the stage, as it never stages', async () => {
    const worktree = acme202();
    const before = await headOf(worktree);
    await writeFile(join(worktree, 'src/filters.ts'), "export type InvoiceFilter = 'all' | 'paid' | 'overdue';\n");
    try {
      const refusal = await git.commit(worktree, 'ACME-202: add the overdue filter');
      expect(refusal.kind).toBe('failed');
      expect(refusal.kind === 'failed' && refusal.output).toContain('no changes added to commit');
      expect(await headOf(worktree)).toBe(before);
      expect(await statusOf(worktree)).toEqual([' M src/filters.ts']);
    } finally {
      await sandbox.git(worktree, 'checkout', '--', 'src/filters.ts');
    }
  });

  it('asks git for git commit -m {message} and nothing else: no --no-verify, no -n, no -a, no path, in the folder of the worktree, with no prompt for a password, and as one argument', async () => {
    // The fake git says what it was asked, on its error, which is all of the failure.
    const env = await fakeGit(folder, 'echo "prompt=$GIT_TERMINAL_PROMPT cwd=${PWD##*/} count=$# first=$1 second=$2 third=$3" >&2; exit 1', hermetic);
    const worktree = acme101();
    expect(await createNodeGit({ env }).commit(worktree, 'ACME-101: two words')).toEqual({ kind: 'failed', output: 'prompt=0 cwd=billing-api count=3 first=commit second=-m third=ACME-101: two words' });
  });

  describe('the Commit of the core over this git, when the person gives up', () => {
    /** The ports of the Commit with the real git and the reading of the worktree, the box and the modal answering as the test says. */
    const portsOf = (worktree: string, answers: { typed: string | undefined; confirmed: boolean }): CommitPorts => ({
      git,
      read: async () => ({ status: await git.readWorktreeStatus(worktree), preview: undefined }),
      claim: () => true,
      release: () => undefined,
      busy: () => false,
      installCommands: () => ({}),
      template: () => undefined,
      ask: () => Promise.resolve(answers.typed),
      confirm: () => Promise.resolve(answers.confirmed),
      start: () => true,
      finish: () => undefined,
    });
    const target = (worktree: string): CommitTarget => ({ worktree, repo: 'billing-api', shortKey: '101', subtaskKey: 'ACME-101', doneLines: [] });

    it('commits nothing and leaves the 2 files staged when the box is closed with Esc', async () => {
      const worktree = acme101();
      const before = await headOf(worktree);
      expect(await commit(portsOf(worktree, { typed: undefined, confirmed: true }), target(worktree))).toEqual({ kind: 'skipped' });
      expect(await headOf(worktree)).toBe(before);
      expect(await statusOf(worktree)).toEqual(['A  src/late-fee.test.ts', 'M  src/late-fee.ts']);
    });

    it('commits nothing and leaves the 2 files staged when the confirmation is cancelled', async () => {
      const worktree = acme101();
      const before = await headOf(worktree);
      expect(await commit(portsOf(worktree, { typed: 'ACME-101: calculate the late fee', confirmed: false }), target(worktree))).toEqual({ kind: 'skipped' });
      expect(await headOf(worktree)).toBe(before);
      expect(await statusOf(worktree)).toEqual(['A  src/late-fee.test.ts', 'M  src/late-fee.ts']);
    });
  });

  it('fails when the folder is not a worktree', async () => {
    const refusal = await git.commit(join(folder, 'not-a-folder'), 'ACME-101: x');
    expect(refusal.kind).toBe('failed');
  });
});
