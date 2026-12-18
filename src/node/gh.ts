import { execFile } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { promisify } from 'node:util';
import { readPrList } from '../core/gh-pr-list.ts';
import { readPrView } from '../core/gh-pr-view.ts';
import { readRepoUrl } from '../core/gh-repo-url.ts';
import type { GhPort, PrListReading, PrViewReading, RepoUrlReading } from '../core/ports.ts';

const run = promisify(execFile);

/** How long a question to gh may take before it is stopped (DESIGN.md C11). The text of the failure says 30 seconds whatever the limit a test gives. */
export const DEFAULT_GH_TIMEOUT_MS = 30 * 1000;
const TIMED_OUT = 'timed out after 30 seconds';
const NOT_INSTALLED = 'gh is not installed';
const FOLDER_NOT_FOUND = 'worktree folder not found';
const GH_FAILED = 'gh failed';

/** The fields the core reads of each pull request (`readPrList`). */
const FIELDS = 'number,title,state,isDraft,url,isCrossRepository,statusCheckRollup';

/** The fields the core reads of the pull request of an address (`readPrView`). */
const VIEW_FIELDS = 'number,title,headRefName,isCrossRepository';

interface GhFailure {
  /** The exit code of gh; a text like `ENOENT` when gh could not be started. */
  code?: number | string;
  /** Set when the process was stopped by the limit of time. */
  killed?: boolean;
  stderr?: string;
  message?: string;
}

function firstLine(text: string | undefined): string {
  return (text ?? '').trim().split(/\r?\n/)[0]?.trim() ?? '';
}

/** What a failure of gh says: the limit of time, a gh that is not there, the message of the system for a gh that did not start, or the first line with text that gh wrote on its error output. */
function describeFailure(failure: GhFailure): string {
  if (failure.killed === true) return TIMED_OUT;
  if (failure.code === 'ENOENT') return NOT_INSTALLED;
  // The message of a gh that ran and failed is the line that Node makes of the whole command (`Command failed: gh …`), which is no reason and is never shown.
  if (typeof failure.code === 'string') return (failure.message ?? '').trim();
  return firstLine(failure.stderr) || GH_FAILED;
}

/**
 * Whether the path is surely no folder: it is missing, or it is a file, or it is below a file. Any other failure of the check (no permission, say) decides nothing, and gh is
 * asked as if the folder were there.
 */
async function surelyNoFolder(path: string): Promise<boolean> {
  try {
    return !(await stat(path)).isDirectory();
  } catch (error) {
    const code = (error as { code?: string }).code;
    return code === 'ENOENT' || code === 'ENOTDIR';
  }
}

/**
 * `gh` on this machine. It only reads: the only commands it runs are `gh pr list`, `gh pr view` and `gh repo view`. `env` is the environment gh runs with, from which it takes its token;
 * `timeoutMs` is how long a question may take, 30 seconds unless a test makes it short.
 */
export function createNodeGh(options: { env?: NodeJS.ProcessEnv; timeoutMs?: number } = {}): GhPort {
  /**
   * What gh wrote on its output for these arguments, run in `folder`, or how it failed. No shell, so that a branch or an address is one argument whatever it holds.
   * `GH_PROMPT_DISABLED=1` makes it fail, and not wait, where it would ask something, such as which repo is the default of a clone with two remotes. A long list is no
   * failure, so the limit of output is lifted. An error that Node throws at once, before the promise, is a failure like the others.
   */
  const ask = (folder: string, args: string[]): Promise<{ stdout: string } | { failure: GhFailure }> =>
    Promise.resolve()
      .then(() =>
        run('gh', args, {
          cwd: folder,
          env: { ...(options.env ?? process.env), GH_PROMPT_DISABLED: '1' },
          maxBuffer: Infinity,
          timeout: options.timeoutMs ?? DEFAULT_GH_TIMEOUT_MS,
        }),
      )
      .then(
        ({ stdout }) => ({ stdout }),
        (error: unknown) => ({ failure: error as GhFailure }),
      );

  return {
    async listBranchPrs(worktree, branch): Promise<PrListReading> {
      // The error of a gh that does not start is the same for a gh that is not installed and for a folder that does not exist (`spawn gh ENOENT`), and a folder that is a file
      // makes Node throw `spawn ENOTDIR` at once (docs/reference/git-commands.md): so the folder is checked before, and again when gh does not start.
      if (await surelyNoFolder(worktree)) return { kind: 'failed', detail: FOLDER_NOT_FOUND };
      // gh finds the repo by the remote of the folder it runs in.
      const answer = await ask(worktree, ['pr', 'list', '--head', branch, '--state', 'all', '--limit', '100', '--json', FIELDS]);
      if ('failure' in answer) {
        // A gh that did not start, in a folder that went away after the check.
        if (typeof answer.failure.code === 'string' && (await surelyNoFolder(worktree))) return { kind: 'failed', detail: FOLDER_NOT_FOUND };
        return { kind: 'failed', detail: describeFailure(answer.failure) };
      }
      return readPrList(answer.stdout);
    },

    async readPr(folder, url): Promise<PrViewReading> {
      // The whole address tells gh the repo, so the remote of the folder does not count.
      const answer = await ask(folder, ['pr', 'view', url, '--json', VIEW_FIELDS]);
      return 'failure' in answer ? { kind: 'failed', detail: describeFailure(answer.failure) } : readPrView(answer.stdout);
    },

    async repoUrl(worktree): Promise<RepoUrlReading> {
      // As in `listBranchPrs`: gh finds the repo by the remote of the folder it runs in, and a folder that is not there is checked before gh is asked.
      if (await surelyNoFolder(worktree)) return { kind: 'failed', detail: FOLDER_NOT_FOUND };
      const answer = await ask(worktree, ['repo', 'view', '--json', 'url']);
      if ('failure' in answer) {
        if (typeof answer.failure.code === 'string' && (await surelyNoFolder(worktree))) return { kind: 'failed', detail: FOLDER_NOT_FOUND };
        return { kind: 'failed', detail: describeFailure(answer.failure) };
      }
      return readRepoUrl(answer.stdout);
    },
  };
}
