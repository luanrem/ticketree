import { execFile } from 'node:child_process';
import { realpath } from 'node:fs/promises';
import { promisify } from 'node:util';
import type { BranchReading, GitPort, ReferenceReading, WorktreeRootReading } from '../core/ports.ts';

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

  const isWorktreeRoot = async (path: string): Promise<WorktreeRootReading> => {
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
  };

  return {
    isWorktreeRoot,

    async currentBranch(path): Promise<BranchReading> {
      return git(path, 'branch', '--show-current').then(
        (stdout) => {
          const name = stdout.trim();
          return name === '' ? { kind: 'detachedHead' } : { kind: 'branch', name };
        },
        (error: unknown) => ({ kind: 'failed', detail: describeFailure(error) }),
      );
    },

    async readReference(path): Promise<ReferenceReading> {
      // A folder that is not there is no clone. The `problem` of the answer, which is also what a missing folder gives, is not told apart from a
      // git that does not run: that is the failure of a reading, and it comes with the other reasons a Reference needs action.
      if (!(await isWorktreeRoot(path)).root) return { kind: 'notARepo' };
      const [branch, head, shallow] = await Promise.all([
        git(path, 'branch', '--show-current'),
        git(path, 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD'),
        git(path, 'rev-parse', '--is-shallow-repository'),
      ]);
      const name = branch.trim();
      return {
        kind: 'repo',
        branch: name === '' ? { kind: 'detachedHead' } : { kind: 'branch', name },
        // `origin/master` is the remote-tracking name; the default branch is what comes after the remote.
        defaultBranch: head.trim().replace(/^origin\//, ''),
        shallow: shallow.trim() === 'true',
      };
    },
  };
}
