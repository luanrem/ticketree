import type { Confirmation } from './confirmation.ts';
import { firstLineOfRefusal, linesOfRefusal } from './first-line.ts';
import type { GitPort, WorktreeStatus } from './ports.ts';
import type { UpdateTarget } from './update.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';
import type { WorktreeState } from './worktree-state.ts';

/** The command of the button `Push`, on the row whose kind has the mark `.push`; it takes the row, whose `push` says which worktree (DESIGN.md C4). */
export const PUSH = { command: 'ticketree.push', title: 'Push' } as const;

/** What a click on the button `Push` of a row needs: the same as the buttons of the Update, which worktree it is, whose, and whether it is an extra. The thin layer hands it to the command and decides nothing. */
export type PushTarget = UpdateTarget;

/**
 * Whether the button `Push` is on the row of a worktree: its reading worked, it is on a branch, it is not a shallow clone, no merge is in progress, and there is something to send, either a
 * branch the remote does not have (`local only`) or commits it does not have (`↑{n}`). It is the condition of the pieces `↑{n}` and `local only` of the indicators, which are on the row
 * with the merge in progress as well, with no button. The repo being out of access does not count: the network may be back. A worktree that was not read yet, or that has none, has no button.
 */
export function pushApplies(status: WorktreeStatus | undefined): boolean {
  return status?.kind === 'read' && status.branch.kind === 'branch' && !status.shallow && !status.merging && (status.localOnly || status.unpushed > 0);
}

function plural(count: number, one: string, other: string): string {
  return count === 1 ? `1 ${one}` : `${count} ${other}`;
}

/** The branch the Push of a reading sends: the branch the worktree is on; undefined for a reading the Push does not apply to. */
function branchOf(status: WorktreeStatus | undefined): string | undefined {
  return status?.kind === 'read' && status.branch.kind === 'branch' && pushApplies(status) ? status.branch.name : undefined;
}

/**
 * The confirmation of the Push (DESIGN.md C13), asked with the reading the click made of the worktree: the title with the branch and the remote, then one fact per line of the detail, how
 * many commits are not on the remote yet, which is no line with none, and that the branch is created on the remote when it is not there. Undefined, and nothing to ask, when that reading says
 * the Push no longer applies, as when the branch was pushed in the terminal after the row was drawn.
 */
export function pushConfirmation(_target: PushTarget, status: WorktreeStatus | undefined): Confirmation | undefined {
  const branch = branchOf(status);
  if (status?.kind !== 'read' || branch === undefined) return undefined;
  const lines = [...(status.unpushed > 0 ? [`${plural(status.unpushed, 'commit', 'commits')} not on the remote yet.`] : []), ...(status.localOnly ? ['Creates the branch on the remote.'] : [])];
  return { title: `Push ${branch} to origin?`, detail: lines.join('\n'), button: PUSH.title };
}

/** The line of `[rejected]` that git writes when the remote has commits the branch does not: `(fetch first)` when the commit is not known here yet, `(non-fast-forward)` when it is. */
const REMOTE_AHEAD = /\[rejected\].*\((?:fetch first|non-fast-forward)\)/;

/**
 * The error notice (DESIGN.md C11) of a Push that git refused, or that did not run. A refusal because the remote has commits the branch does not is `Push rejected: the remote has
 * commits you do not have.`; any other, with no access or a hook that stops it, is `Push failed in {repo} ({shortKey}). {line}`, where the line is the one `firstLineOfRefusal` chooses from
 * the error as git said it. The output channel gets `{folder}: {line}` and then the whole error, as in the Pull (`pullRefused`).
 */
export function pushRefused(target: PushTarget, failure: { output: string }): Warning {
  const line = firstLineOfRefusal(failure.output);
  const text = REMOTE_AHEAD.test(failure.output) ? 'Push rejected: the remote has commits you do not have.' : `Push failed in ${target.repo} (${target.shortKey}). ${line}`;
  return { text, button: SHOW_OUTPUT, outputLine: `${target.worktree}: ${line}`, moreOutputLines: linesOfRefusal(failure.output) };
}

/** What the Push needs: git, the reading of the worktree, the modal, and the guards of the worktree. */
export interface PushPorts {
  git: Pick<GitPort, 'push'>;
  /** Reads the worktree of the target again and gives the reading the rows are made with; undefined when it has none. */
  read(): Promise<WorktreeState | undefined>;
  /** Takes the worktree for this click until `release`: false when another click of the Push on it is not over, from its click to its end, which includes the modal. */
  claim(): boolean;
  /** Lets go of what `claim` took. */
  release(): void;
  /** Whether the worktree cannot be touched now: an action already runs on it, or its repo is in `unshallowing`. */
  busy(): boolean;
  /** Asks the confirmation: true only when the user picks its button. */
  confirm(confirmation: Confirmation): Promise<boolean>;
  /** Puts the worktree in `running` with the Push, keeping `state`, the reading of the click, for the file item; false, and nothing runs, when it could not. */
  start(state: WorktreeState | undefined): boolean;
  /** Takes the worktree out of `running`. */
  finish(): void;
}

/**
 * The Push of the target, in this order: a worktree that another click of the Push has, or that is busy, stops before anything; it reads the worktree again, because the row may be old,
 * and with the Push no longer applying it stops with no question and no notice, and the row shows that reading; it asks the confirmation, made with that reading, and a cancel stops; then,
 * if the worktree is still not busy, it puts it in `running`, so its row says `pushing…` from the confirmation, and pushes the branch the confirmation showed, whatever the worktree is on by
 * then. Whether it worked or not, it reads the worktree again before taking it out of `running`, so its row never shows the `↑{n}` or the `local only` of before. Gives the error notice of a
 * refusal, and nothing when it stopped or worked, because the row already shows the result.
 */
export async function push(ports: PushPorts, target: PushTarget): Promise<Warning | undefined> {
  if (!ports.claim()) return undefined;
  try {
    if (ports.busy()) return undefined;
    const state = await ports.read();
    const confirmation = pushConfirmation(target, state?.status);
    const branch = branchOf(state?.status);
    if (confirmation === undefined || branch === undefined || !(await ports.confirm(confirmation))) return undefined;
    // The modal may have been open for long: an Unshallow or another action may have started on the worktree meanwhile.
    if (ports.busy() || !ports.start(state)) return undefined;
    try {
      const result = await ports.git.push(target.worktree, branch);
      await ports.read();
      return result.kind === 'failed' ? pushRefused(target, result) : undefined;
    } finally {
      ports.finish();
    }
  } finally {
    ports.release();
  }
}
