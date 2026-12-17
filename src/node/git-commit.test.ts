import { chmod, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { commit, commitRefused, copyCommitCommand, type CommitPorts, type CommitTarget, type CopyCommitPorts } from '../core/commit.ts';
import { indicatorsOf } from '../core/indicators.ts';
import { fakeGit } from './fake-git.ts';
import { createNodeGit } from './git.ts';
import type { WorktreeStatus } from '../core/ports.ts';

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
      log: () => undefined,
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

  describe('the messages of the commits of the branch', () => {
    const acme201 = (): string => sandbox.worktree('ACME-200', 'ACME-201', 'web-app');

    it('gives the whole message of the commits the branch has and origin/main does not, and none of the commits main has that the branch lacks', async () => {
      expect(await git.readBranchMessages(acme101(), 'main')).toEqual({ kind: 'messages', messages: ['ACME-101: add the daily rate\n'] });
      expect(await git.readBranchMessages(acme201(), 'main')).toEqual({ kind: 'messages', messages: ['ACME-201: name the page\n', 'ACME-201: keep the filter in the URL\n', 'ACME-201: add status filter to the invoice list\n'] });
    });

    it('gives no message when the branch has no commit that origin/{default} lacks', async () => {
      // The worktree of ACME-202 is 4 commits behind its own remote branch: the range from that branch to HEAD is empty.
      expect(await git.readBranchMessages(acme202(), 'ACME-202-filter-types')).toEqual({ kind: 'messages', messages: [] });
      expect(await git.readBranchMessages(acme202(), 'main')).toEqual({ kind: 'messages', messages: ['ACME-202: add the paid filter\n'] });
    });

    it('gives the new commit first, with its body and with the end of the message as git cleaned it, after a commit', async () => {
      const worktree = acme101();
      const before = await headOf(worktree);
      try {
        expect(await git.commit(worktree, 'ACME-101: calculate the late fee\n\nWith a body.  ')).toEqual({ kind: 'committed' });
        expect(await git.readBranchMessages(worktree, 'main')).toEqual({ kind: 'messages', messages: ['ACME-101: calculate the late fee\n\nWith a body.\n', 'ACME-101: add the daily rate\n'] });
      } finally {
        await sandbox.git(worktree, 'reset', '--quiet', '--soft', before);
      }
      expect(await git.readBranchMessages(worktree, 'main')).toEqual({ kind: 'messages', messages: ['ACME-101: add the daily rate\n'] });
    });

    it('gives only the message of the last commit when the default branch is unknown', async () => {
      const worktree = acme101();
      const before = await headOf(worktree);
      expect(await git.readBranchMessages(worktree, undefined)).toEqual({ kind: 'messages', messages: ['ACME-101: add the daily rate\n'] });
      expect(await git.readBranchMessages(acme201(), undefined)).toEqual({ kind: 'messages', messages: ['ACME-201: name the page\n'] });
      try {
        await git.commit(worktree, 'ACME-101: calculate the late fee');
        expect(await git.readBranchMessages(worktree, undefined)).toEqual({ kind: 'messages', messages: ['ACME-101: calculate the late fee\n'] });
      } finally {
        await sandbox.git(worktree, 'reset', '--quiet', '--soft', before);
      }
    });

    it('fails with the first line of the error when origin/{default} is not there, and when the folder is not a worktree', async () => {
      expect(await git.readBranchMessages(acme101(), 'nowhere')).toEqual({ kind: 'failed', detail: "fatal: ambiguous argument 'origin/nowhere..HEAD': unknown revision or path not in the working tree." });
      const outside = await git.readBranchMessages(join(folder, 'not-a-folder'), 'main');
      expect(outside.kind).toBe('failed');
    });

    it('only reads: the status of the worktree, with its 2 staged files, is the same after', async () => {
      const worktree = acme101();
      await git.readBranchMessages(worktree, 'main');
      await git.readBranchMessages(worktree, undefined);
      expect(await statusOf(worktree)).toEqual(['A  src/late-fee.test.ts', 'M  src/late-fee.ts']);
    });

    it('asks git for git log -z --format=%B origin/{default}..HEAD, or -1 HEAD with no default, in the folder of the worktree, and nothing else', async () => {
      const env = await fakeGit(folder, 'echo "cwd=${PWD##*/} args=$*" >&2; exit 1', hermetic);
      const faked = createNodeGit({ env });
      expect(await faked.readBranchMessages(acme101(), 'main')).toEqual({ kind: 'failed', detail: 'cwd=billing-api args=log -z --format=%B origin/main..HEAD' });
      expect(await faked.readBranchMessages(acme101(), undefined)).toEqual({ kind: 'failed', detail: 'cwd=billing-api args=log -z --format=%B -1 HEAD' });
    });

    describe('the suggestion over this git', () => {
      const doneLines = [{ number: '01', repo: '', text: '2026-11-21, ACME-101: add the daily rate' }];
      const copyPorts = (worktree: string, over: Partial<WorktreeStatus & { kind: 'read' }> = {}): { ports: CopyCommitPorts; copied: string[]; lines: string[] } => {
        const copied: string[] = [];
        const lines: string[] = [];
        return {
          copied,
          lines,
          ports: {
            git,
            read: async () => {
              const status = await git.readWorktreeStatus(worktree);
              return status.kind === 'read' ? { ...status, ...over } : status;
            },
            installCommands: () => ({}),
            template: () => undefined,
            copy: (text) => (copied.push(text), Promise.resolve()),
            log: (line) => void lines.push(line),
          },
        };
      };

      it('suggests only the key when a commit of the branch has the message of the done line, and the message when none has', async () => {
        const worktree = acme101();
        const target: CommitTarget = { worktree, repo: 'billing-api', shortKey: '101', subtaskKey: 'ACME-101', doneLines };
        const used = copyPorts(worktree);
        await copyCommitCommand(used.ports, target);
        expect(used.copied).toEqual([`git -C '${worktree}' commit -m 'ACME-101: '`]);
        const fresh = copyPorts(worktree);
        await copyCommitCommand(fresh.ports, { ...target, doneLines: [{ number: '01', repo: '', text: '2026-11-21, ACME-101: calculate the late fee' }] });
        expect(fresh.copied).toEqual([`git -C '${worktree}' commit -m 'ACME-101: calculate the late fee'`]);
        expect(used.lines).toEqual([]);
      });

      it('suggests only the key by the last commit alone when the default branch is unknown', async () => {
        const worktree = acme101();
        const unknown = copyPorts(worktree, { defaultBranch: undefined });
        await copyCommitCommand(unknown.ports, { worktree, repo: 'billing-api', shortKey: '101', subtaskKey: 'ACME-101', doneLines });
        expect(unknown.copied).toEqual([`git -C '${worktree}' commit -m 'ACME-101: '`]);
      });

      it('keeps the message of the done line and writes {worktree}: {first line of the error} in the channel when git cannot read the messages', async () => {
        const worktree = acme101();
        const broken = copyPorts(worktree, { defaultBranch: 'nowhere' });
        await copyCommitCommand(broken.ports, { worktree, repo: 'billing-api', shortKey: '101', subtaskKey: 'ACME-101', doneLines });
        expect(broken.copied).toEqual([`git -C '${worktree}' commit -m 'ACME-101: add the daily rate'`]);
        expect(broken.lines).toEqual([`${worktree}: fatal: ambiguous argument 'origin/nowhere..HEAD': unknown revision or path not in the working tree.`]);
      });
    });
  });

  describe('the Commit of the core over this git, when the worktree changes while the confirmation is open', () => {
    const portsOf = (worktree: string, whileAsking: () => Promise<void>): CommitPorts => ({
      git,
      read: async () => ({ status: await git.readWorktreeStatus(worktree), preview: undefined }),
      claim: () => true,
      release: () => undefined,
      busy: () => false,
      installCommands: () => ({ 'billing-api': 'pnpm install' }),
      template: () => undefined,
      ask: () => Promise.resolve('ACME-101: calculate the late fee'),
      confirm: async () => (await whileAsking(), true),
      start: () => true,
      finish: () => undefined,
      log: () => undefined,
    });
    const target = (worktree: string): CommitTarget => ({ worktree, repo: 'billing-api', shortKey: '101', subtaskKey: 'ACME-101', doneLines: [] });

    it('commits nothing and leaves the stage as the session left it when src/invoice.ts is staged with the confirmation open', async () => {
      const worktree = acme101();
      const before = await headOf(worktree);
      const stage = async (): Promise<void> => {
        await writeFile(join(worktree, 'src/invoice.ts'), 'export interface Invoice {\n  id: string;\n}\n');
        await sandbox.git(worktree, 'add', 'src/invoice.ts');
      };
      try {
        expect(await commit(portsOf(worktree, stage), target(worktree))).toEqual({ kind: 'stagedChanged', text: 'The staged files in billing-api (101) changed. Nothing was committed.' });
        expect(await headOf(worktree)).toBe(before);
        expect(await statusOf(worktree)).toEqual(['A  src/late-fee.test.ts', 'M  src/invoice.ts', 'M  src/late-fee.ts']);
      } finally {
        await sandbox.git(worktree, 'reset', '--quiet', 'HEAD', '--', 'src/invoice.ts');
        await sandbox.git(worktree, 'checkout', '--', 'src/invoice.ts');
      }
      expect(await statusOf(worktree)).toEqual(['A  src/late-fee.test.ts', 'M  src/late-fee.ts']);
    });

    it('commits nothing, and gives the notice of the hooks, when the generated folder of Husky is gone with the confirmation open', async () => {
      const worktree = acme101();
      const before = await headOf(worktree);
      const generated = join(worktree, '.husky/_');
      const away = join(folder, 'husky-generated');
      try {
        const outcome = await commit(portsOf(worktree, () => rename(generated, away)), target(worktree));
        expect(outcome).toMatchObject({ kind: 'hooksMissing', notice: { text: 'Commit hooks are missing in billing-api (101). Install them first.', install: { command: 'pnpm install' } } });
        expect(await headOf(worktree)).toBe(before);
        expect(await statusOf(worktree)).toEqual(['A  src/late-fee.test.ts', 'M  src/late-fee.ts']);
      } finally {
        await rename(away, generated);
      }
    });

    it('commits when what changed is out of the stage, and the commit has the 2 files that were shown', async () => {
      const worktree = acme101();
      const before = await headOf(worktree);
      try {
        const outcome = await commit(portsOf(worktree, () => writeFile(join(worktree, 'notes.txt'), 'a note\n')), target(worktree));
        expect(outcome).toEqual({ kind: 'done' });
        expect((await sandbox.git(worktree, 'show', '--name-only', '--format=', 'HEAD')).split('\n').sort()).toEqual(['src/late-fee.test.ts', 'src/late-fee.ts']);
      } finally {
        await sandbox.git(worktree, 'reset', '--quiet', '--soft', before);
        await rm(join(worktree, 'notes.txt'), { force: true });
      }
      expect(await statusOf(worktree)).toEqual(['A  src/late-fee.test.ts', 'M  src/late-fee.ts']);
    });
  });

  it('fails when the folder is not a worktree', async () => {
    const refusal = await git.commit(join(folder, 'not-a-folder'), 'ACME-101: x');
    expect(refusal.kind).toBe('failed');
  });
});
