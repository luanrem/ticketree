import type { Confirmation } from './confirmation.ts';
import { firstLineOfRefusal, linesOfRefusal } from './first-line.ts';
import type { WorktreeStatus } from './ports.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';

/** The command of the button `Abort update`, on the row whose kind has the mark `.merging`; it takes the row, whose `abortUpdate` says which worktree (DESIGN.md C4). */
export const ABORT_UPDATE = { command: 'ticketree.abortUpdate', title: 'Abort update' } as const;

/** What a click on a button of the Update of a row needs: where the worktree of the row is, whose it is, and whether it is an extra, whose repo goes in the title of a confirmation. The thin layer hands it to the command and decides nothing. */
export interface UpdateTarget {
  /** The folder of the worktree. */
  worktree: string;
  /** The name of the repo. */
  repo: string;
  /** The short key of the Sub-task, such as `201`. */
  shortKey: string;
  /** The worktree is an extra of the Sub-task, and not its primary. */
  extra: boolean;
}

/**
 * Whether the button `Abort update` is on the row of a worktree: its reading worked and a merge is in progress in it, started by the Update or anywhere else, with files in conflict
 * or ready to finish. A worktree that was not read yet, or that has none, has no button.
 */
export function abortUpdateApplies(status: WorktreeStatus | undefined): boolean {
  return status?.kind === 'read' && status.merging;
}

/** The target as the title of a confirmation names it: the short key, and the repo after it for an extra (`101 web-app`). */
function nameOf(target: UpdateTarget): string {
  return target.extra ? `${target.shortKey} ${target.repo}` : target.shortKey;
}

/**
 * The confirmation of the Abort update (DESIGN.md C13), asked with the reading the click made of the worktree: undefined, and nothing to ask, when that reading says the Abort no
 * longer applies, as when the merge was finished or aborted in the terminal after the row was drawn.
 */
export function abortUpdateConfirmation(target: UpdateTarget, status: WorktreeStatus | undefined): Confirmation | undefined {
  if (!abortUpdateApplies(status)) return undefined;
  return { title: `Abort the update of ${nameOf(target)}?`, detail: 'Discards the merge in progress, including the files already resolved.', button: ABORT_UPDATE.title };
}

/**
 * The error notice (DESIGN.md C11) of an Abort update that git refused, or that did not run: `Abort failed in {repo} ({shortKey}). {line}`, with the output channel as in the Pull
 * (`pullRefused`): `{folder}: {line}` and then the whole error, with no `hint:` line.
 */
export function abortUpdateRefused(target: UpdateTarget, failure: { output: string }): Warning {
  const line = firstLineOfRefusal(failure.output);
  return { text: `Abort failed in ${target.repo} (${target.shortKey}). ${line}`, button: SHOW_OUTPUT, outputLine: `${target.worktree}: ${line}`, moreOutputLines: linesOfRefusal(failure.output) };
}
