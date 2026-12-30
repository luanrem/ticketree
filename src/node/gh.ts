import { execFile } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { promisify } from 'node:util';
import type { CallEnvironmentSource } from '../core/call-environment.ts';
import { firstLineOfFailure } from '../core/first-line.ts';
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
  /** What a failure that did not come from gh says by itself: the first line of the error of the source of the environment. */
  reason?: string;
}

function firstLine(text: string | undefined): string {
  return (text ?? '').trim().split(/\r?\n/)[0]?.trim() ?? '';
}

/** What a failure of gh says: the limit of time, a gh that is not there, the message of the system for a gh that did not start, or the first line with text that gh wrote on its error output. */
function describeFailure(failure: GhFailure): string {
  if (failure.reason !== undefined) return failure.reason || GH_FAILED;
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
 * `gh` on this machine. It only reads: the only commands it runs are `gh pr list`, `gh pr view` and `gh repo view`. `environment` is asked at each call and gives the environment gh runs
 * with, from which it takes its token; when it fails, the call fails with the first line of its error and gh does not run. With no `environment`, `env` is the environment of every call, the
 * one of the process unless a test gives another. `timeoutMs` is how long a question may take, 30 seconds unless a test makes it short.
 */
export function createNodeGh(options: { environment?: CallEnvironmentSource; env?: NodeJS.ProcessEnv; timeoutMs?: number } = {}): GhPort {
  /**
   * What gh wrote on its output for these arguments, run in `folder`, or how it failed. No shell, so that a branch or an address is one argument whatever it holds.
   * `GH_PROMPT_DISABLED=1` makes it fail, and not wait, where it would ask something, such as which repo is the default of a clone with two remotes. A long list is no
   * failure, so the limit of output is lifted. An error that Node throws at once, before the promise, is a failure like the others.
   */
  const ask = async (folder: string, args: string[]): Promise<{ stdout: string } | { failure: GhFailure }> => {
    let environment: NodeJS.ProcessEnv;
    try {
      environment = options.environment ? options.environment().environment : (options.env ?? process.env);
    } catch (error) {
      return { failure: { reason: firstLineOfFailure(error) } };
    }
    try {
      const { stdout } = await run('gh', args, { cwd: folder, env: { ...environment, GH_PROMPT_DISABLED: '1' }, maxBuffer: Infinity, timeout: options.timeoutMs ?? DEFAULT_GH_TIMEOUT_MS });
      return { stdout };
    } catch (error) {
      return { failure: error as GhFailure };
    }
  };

  /**
   * What gh wrote for these arguments, asked in the folder of a worktree, or the text of how it failed. The error of a gh that does not start is the same for a gh that is not installed and for a
   * folder that does not exist (`spawn gh ENOENT`), and a folder that is a file makes Node throw `spawn ENOTDIR` at once (docs/reference/git-commands.md): so the folder is checked before, and again
   * when gh does not start, which is a folder that went away after the first check. gh finds the repo by the remote of the folder it runs in.
   */
  const askInWorktree = async (worktree: string, args: string[]): Promise<{ stdout: string } | { detail: string }> => {
    if (await surelyNoFolder(worktree)) return { detail: FOLDER_NOT_FOUND };
    const answer = await ask(worktree, args);
    if (!('failure' in answer)) return answer;
    if (typeof answer.failure.code === 'string' && (await surelyNoFolder(worktree))) return { detail: FOLDER_NOT_FOUND };
    return { detail: describeFailure(answer.failure) };
  };

  return {
    async listBranchPrs(worktree, branch): Promise<PrListReading> {
      const answer = await askInWorktree(worktree, ['pr', 'list', '--head', branch, '--state', 'all', '--limit', '100', '--json', FIELDS]);
      return 'detail' in answer ? { kind: 'failed', detail: answer.detail } : readPrList(answer.stdout);
    },

    async readPr(folder, url): Promise<PrViewReading> {
      // The whole address tells gh the repo, so the remote of the folder does not count.
      const answer = await ask(folder, ['pr', 'view', url, '--json', VIEW_FIELDS]);
      return 'failure' in answer ? { kind: 'failed', detail: describeFailure(answer.failure) } : readPrView(answer.stdout);
    },

    async repoUrl(worktree): Promise<RepoUrlReading> {
      const answer = await askInWorktree(worktree, ['repo', 'view', '--json', 'url']);
      return 'detail' in answer ? { kind: 'failed', detail: answer.detail } : readRepoUrl(answer.stdout);
    },
  };
}
