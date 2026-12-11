import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readPrList } from '../core/gh-pr-list.ts';
import type { GhPort, PrListReading } from '../core/ports.ts';

const run = promisify(execFile);

/** How long a question to gh may take before it is stopped (DESIGN.md C11). The text of the failure says 30 seconds whatever the limit a test gives. */
export const DEFAULT_GH_TIMEOUT_MS = 30 * 1000;
const TIMED_OUT = 'timed out after 30 seconds';
const NOT_INSTALLED = 'gh is not installed';

/** The fields the core reads of each pull request (`readPrList`). */
const FIELDS = 'number,title,state,isDraft,url,isCrossRepository,statusCheckRollup';

interface GhFailure {
  /** The exit code of gh; a text like `ENOENT` when gh could not be started. */
  code?: number | string;
  /** Set when the process was stopped by the limit of time. */
  killed?: boolean;
  stderr?: string;
  message?: string;
}

/** What a failure of gh says: the limit of time, a gh that is not there, the message of the system for a gh that did not start, or what gh wrote on its error output. */
function describeFailure(failure: GhFailure): string {
  if (failure.killed === true) return TIMED_OUT;
  if (failure.code === 'ENOENT') return NOT_INSTALLED;
  // The message of a gh that ran and failed is the line that Node makes of the whole command (`Command failed: gh …`), which is no reason and is never shown.
  if (typeof failure.code === 'string') return (failure.message ?? '').trim();
  return (failure.stderr ?? '').trim();
}

/**
 * `gh` on this machine. It only reads: the only command it runs is `gh pr list`. `env` is the environment gh runs with, from which it takes its token; `timeoutMs` is how long a
 * question may take, 30 seconds unless a test makes it short.
 */
export function createNodeGh(options: { env?: NodeJS.ProcessEnv; timeoutMs?: number } = {}): GhPort {
  return {
    async listBranchPrs(worktree, branch): Promise<PrListReading> {
      // No shell, so that a branch is one argument whatever it holds. gh finds the repo by the remote of the folder it runs in. `GH_PROMPT_DISABLED=1` makes it fail, and not
      // wait, where it would ask something, such as which repo is the default of a clone with two remotes. A long list is no failure, so the limit of output is lifted.
      const answer = await run('gh', ['pr', 'list', '--head', branch, '--state', 'all', '--limit', '100', '--json', FIELDS], {
        cwd: worktree,
        env: { ...(options.env ?? process.env), GH_PROMPT_DISABLED: '1' },
        maxBuffer: Infinity,
        timeout: options.timeoutMs ?? DEFAULT_GH_TIMEOUT_MS,
      }).then(
        ({ stdout }) => ({ stdout }),
        (error: unknown) => ({ failure: error as GhFailure }),
      );
      if ('failure' in answer) return { kind: 'failed', detail: describeFailure(answer.failure) };
      return readPrList(answer.stdout);
    },
  };
}
