import { withoutSecret } from './no-access.ts';
import type { WorktreeStatus } from './ports.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';

/** The command of the button `Pull`, on the `subtask.behindRemote` row; it takes the row, whose `pull` says what to pull (DESIGN.md C4). */
export const PULL = { command: 'ticketree.pull', title: 'Pull' } as const;

/** What a click on the button `Pull` of a row needs: where the worktree is and whose it is. The thin layer hands it to the command and decides nothing. */
export interface PullTarget {
  /** The folder of the worktree. */
  worktree: string;
  /** The name of the repo. */
  repo: string;
  /** The short key of the Sub-task, such as `202`. */
  shortKey: string;
  /** The whole key of the Sub-task, such as `ACME-202`. */
  key: string;
}

/**
 * Whether the button `Pull` is on the row of a worktree: its reading worked, it is on a branch, it is not a shallow clone, and it is behind the branch it has on the
 * remote. Its own commits, its local changes and the repo being out of access do not count. It is the condition of the piece `⇣` of the indicators, which
 * `indicatorsOf` takes from here, so the button and the piece cannot disagree. A worktree that was not read yet, or that has none, has no button.
 */
export function pullApplies(status: WorktreeStatus | undefined): boolean {
  return status?.kind === 'read' && status.branch.kind === 'branch' && !status.shallow && status.behindRemote > 0;
}

/**
 * The error notice (DESIGN.md C11) of a Pull that git refused, or that did not run: `Pull failed in {repo} ({shortKey}). {first line}`, where the first line is the first
 * one of the error that is not a `hint:` (git opens a refusal to fast-forward with advice). The output channel gets `{folder}: {first line}` and then the whole error, with no
 * `hint:` line, one line of the channel for each line of the error, so that the files that blocked the Pull are there. Every line is cleaned of the user and the password of an address.
 */
export function pullRefused(target: PullTarget, failure: { detail: string; output: string }): Warning {
  const lines = withoutSecret(failure.output)
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith('hint:'));
  while (lines[0]?.trim() === '') lines.shift();
  while (lines.at(-1)?.trim() === '') lines.pop();
  // An error that is all hints, or empty, still says something: what the adapter took as its first line.
  const error = lines.length > 0 ? lines : [withoutSecret(failure.detail)];
  const first = error[0]?.trim() ?? '';
  return { text: `Pull failed in ${target.repo} (${target.shortKey}). ${first}`, button: SHOW_OUTPUT, outputLine: `${target.worktree}: ${first}`, moreOutputLines: error };
}
