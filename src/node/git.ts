import { execFile } from 'node:child_process';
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
      // `--show-prefix` alone also answers "root" (an empty line, exit 0) for a bare repo and for the inside of a `.git` folder.
      // `--is-inside-work-tree` is what tells those apart (docs/reference/git-commands.md).
      const answer = await git(path, 'rev-parse', '--is-inside-work-tree', '--show-prefix').then(
        (stdout) => ({ stdout }),
        (error: unknown) => ({ error: error as GitFailure }),
      );
      if ('error' in answer) {
        // An exit code is git saying "no": not a repo, or a fake `.git`. Anything else means git did not run.
        return typeof answer.error.code === 'number' ? { root: false } : { root: false, problem: describeFailure(answer.error) };
      }
      const [inside = '', prefix = ''] = answer.stdout.split(/\r?\n/);
      return { root: inside === 'true' && prefix === '' };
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
