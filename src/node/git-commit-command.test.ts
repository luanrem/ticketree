import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { commitCommandText } from '../core/commit.ts';

const run = promisify(execFile);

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

describe('the command that Copy command copies, run by sh in the worktree of ACME-101 of the sandbox', () => {
  let folder: string;
  let sandbox: Sandbox;
  const acme101 = (): string => sandbox.worktree('ACME-100', 'ACME-101', 'billing-api');

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-git-commit-command-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  /** Runs the text as the terminal of the user does, from a folder that is not the worktree, since the command carries its own. */
  const paste = (text: string): Promise<unknown> => run('sh', ['-c', text], { cwd: folder, env: hermetic });

  it.each([
    ['the key alone', 'ACME-101:'],
    ['the message of a done line', 'ACME-101: calculate the late fee'],
    ['a single quote', "ACME-101: don't round the fee"],
    ['two single quotes in a row', "ACME-101: ''"],
    ['double quotes', 'ACME-101: add "late" fee'],
    ['a dollar sign', 'ACME-101: charge $HOME and $(id) and ${PATH}'],
    ['a backtick', 'ACME-101: run `date` first'],
    ['exclamation marks', 'ACME-101: fix it!! and !$'],
    ['a backslash', 'ACME-101: a\\nb\\'],
    ['an accent and an emoji', 'ACME-101: multa por atraso ✓'],
  ])('creates the commit with the message exactly as it is, with %s, and takes only what was staged', async (_name, message) => {
    const worktree = acme101();
    const before = (await sandbox.git(worktree, 'rev-parse', 'HEAD')).trim();
    try {
      await paste(commitCommandText(worktree, message));
      expect((await sandbox.git(worktree, 'log', '-1', '--format=%B')).trimEnd()).toBe(message);
      expect((await sandbox.git(worktree, 'rev-list', '--count', `${before}..HEAD`)).trim()).toBe('1');
      expect((await sandbox.git(worktree, 'show', '--name-only', '--format=', 'HEAD')).split('\n').sort()).toEqual(['src/late-fee.test.ts', 'src/late-fee.ts']);
      expect((await sandbox.git(worktree, 'status', '--porcelain')).trim()).toBe('');
    } finally {
      // Back to the commit of the sandbox, with the two files staged as they were.
      await sandbox.git(worktree, 'reset', '--quiet', '--soft', before);
    }
    expect((await sandbox.git(worktree, 'status', '--porcelain')).split('\n').sort()).toEqual(['A  src/late-fee.test.ts', 'M  src/late-fee.ts']);
  });

  it('writes the suggestion of the key, with its space at the end, as ACME-101:, because git commit -m cleans the end of the message', async () => {
    const worktree = acme101();
    const before = (await sandbox.git(worktree, 'rev-parse', 'HEAD')).trim();
    try {
      await paste(commitCommandText(worktree, 'ACME-101: '));
      expect(await sandbox.git(worktree, 'log', '-1', '--format=%B')).toBe('ACME-101:');
    } finally {
      await sandbox.git(worktree, 'reset', '--quiet', '--soft', before);
    }
  });

  it('commits from any folder, because the command names the worktree itself, also when its path has a single quote', async () => {
    const worktree = acme101();
    const before = (await sandbox.git(worktree, 'rev-parse', 'HEAD')).trim();
    const link = join(folder, "it's here");
    try {
      await run('ln', ['-s', worktree, link]);
      await paste(commitCommandText(link, 'ACME-101: through a link with a quote'));
      expect((await sandbox.git(worktree, 'log', '-1', '--format=%B')).trimEnd()).toBe('ACME-101: through a link with a quote');
    } finally {
      await sandbox.git(worktree, 'reset', '--quiet', '--soft', before);
      await rm(link, { force: true });
    }
  });
});
