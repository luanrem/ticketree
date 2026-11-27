import { execFile } from 'node:child_process';
import { realpath } from 'node:fs/promises';
import { promisify } from 'node:util';
import type { BranchReading, GitPort } from '../core/ports.ts';

const run = promisify(execFile);

interface GitFailure {
  /** The exit code of git; a text like `ENOENT` when git could not be started. */
  code?: number | string;
  stderr?: string;
  message?: string;
}

function firstLine(text: string | undefined): string {
  return (text ?? '').trim().split(/\r?\n/)[0]?.trim() ?? '';
}

function describeFailure(error: unknown): string {
  const failure = error as GitFailure;
  return firstLine(failure.stderr) || firstLine(failure.message) || 'git failed';
}

/** `git` on this machine. `env` is the environment git runs with: the tests pass one that leaves the machine's git configuration out. */
export function createNodeGit(options: { env?: NodeJS.ProcessEnv } = {}): GitPort {
  const git = (cwd: string, ...args: string[]): Promise<string> =>
    run('git', args, { cwd, env: options.env ?? process.env }).then(({ stdout }) => stdout);

  return {
    async isWorktreeRoot(path) {
      // From a subfolder `--show-toplevel` gives the folder above, so the folder is a root only when the answer is the folder itself.
      // It exits 128 for a bare repo, for the inside of a `.git` folder and for a fake `.git` outside a repo (docs/reference/git-commands.md).
      const answer = await git(path, 'rev-parse', '--show-toplevel').then(
        (stdout) => ({ stdout }),
        (error: unknown) => ({ error: error as GitFailure }),
      );
      if ('error' in answer) {
        // An exit code is git saying "no". Anything else means git did not run.
        return typeof answer.error.code === 'number' ? { root: false } : { root: false, problem: describeFailure(answer.error) };
      }
      const [top, here] = await Promise.all([realpath(answer.stdout.trim()), realpath(path)]);
      return { root: top === here };
    },

    async currentBranch(path): Promise<BranchReading> {
      return git(path, 'branch', '--show-current').then(
        (stdout) => {
          const name = stdout.trim();
          return name === '' ? { kind: 'detachedHead' } : { kind: 'branch', name };
        },
        (error: unknown) => ({ kind: 'failed', detail: describeFailure(error) }),
      );
    },
  };
}
