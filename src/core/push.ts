import type { Confirmation } from './confirmation.ts';
import { firstLineOfFailure, firstLineOfRefusal, linesOfRefusal } from './first-line.ts';
import type { CommittedFileReading, GitPort, WorktreeStatus } from './ports.ts';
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

/** What the line of alpha of the confirmation and the output channel take from the `package.json` of the last commit: the version to warn about, and the line of the channel when the file does not read. Both are undefined for a version with no alpha, or a file the last commit does not have. */
export interface AlphaReading {
  version: string | undefined;
  outputLine: string | undefined;
}

/** What git says, by the first line of its error, for a path that the last commit does not have: it is not in the tree, or it is on the disk and not in the commit. The adapter asks git for that reading in English (`LC_ALL=C`, no `LANGUAGE`), so the two lines are always the English ones; any other text is a failure of its own and goes to the channel. */
const NOT_IN_COMMIT = /^fatal: path '.*' (?:does not exist in|exists on disk, but not in) 'HEAD'$/;

/**
 * The alpha warning (DESIGN.md C13) from the reading of `package.json` in the last commit of the worktree, never the disk. The version is the field `version` of the root manifest, and it is
 * to warn about when it is text that holds `alpha`, in any combination of cases, as it is written. A manifest the last commit does not have gives nothing and says nothing; a manifest that
 * does not read, as JSON that is broken, a `version` that is missing or is not text, or a failure of git, gives nothing for the confirmation and the line `{folder}: package.json: {error}` for the output channel.
 */
export function alphaVersionOf(worktree: string, reading: CommittedFileReading): AlphaReading {
  const unreadable = (error: string): AlphaReading => ({ version: undefined, outputLine: `${worktree}: package.json: ${error}` });
  if (reading.kind === 'failed') return NOT_IN_COMMIT.test(reading.detail.trim()) ? { version: undefined, outputLine: undefined } : unreadable(firstLineOfFailure(reading.detail));
  let manifest: unknown;
  try {
    manifest = JSON.parse(new TextDecoder().decode(reading.bytes));
  } catch (error) {
    return unreadable(firstLineOfFailure(error));
  }
  const version = typeof manifest === 'object' && manifest !== null && !Array.isArray(manifest) ? (manifest as Record<string, unknown>).version : undefined;
  if (version === undefined) return unreadable('version is missing');
  if (typeof version !== 'string') return unreadable('version is not text');
  return { version: /alpha/i.test(version) ? version : undefined, outputLine: undefined };
}

/**
 * The confirmation of the Push (DESIGN.md C13), asked with the reading the click made of the worktree: the title with the branch and the remote, then one fact per line of the detail, how
 * many commits are not on the remote yet, which is no line with none, that the branch is created on the remote when it is not there, and, last, the alpha warning when there is a version of it.
 * Undefined, and nothing to ask, when that reading says the Push no longer applies, as when the branch was pushed in the terminal after the row was drawn.
 */
export function pushConfirmation(status: WorktreeStatus | undefined, alphaVersion?: string): Confirmation | undefined {
  const branch = branchOf(status);
  if (status?.kind !== 'read' || branch === undefined) return undefined;
  const lines = [
    ...(status.unpushed > 0 ? [`${plural(status.unpushed, 'commit', 'commits')} not on the remote yet.`] : []),
    ...(status.localOnly ? ['Creates the branch on the remote.'] : []),
    ...(alphaVersion !== undefined ? [`Version ${alphaVersion} contains "alpha": this push may publish a package.`] : []),
  ];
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

/** What the Push needs: git, the reading of the worktree, the modal, the output channel, and the guards of the worktree. */
export interface PushPorts {
  git: Pick<GitPort, 'push' | 'readCommittedFile'>;
  /** Reads the worktree of the target again and gives the reading the rows are made with; undefined when it has none. */
  read(): Promise<WorktreeState | undefined>;
  /** Takes the worktree for this click until `release`: false when another click of the Push on it is not over, from its click to its end, which includes the modal. */
  claim(): boolean;
  /** Lets go of what `claim` took. */
  release(): void;
  /** Whether the worktree cannot be touched now: an action already runs on it, or its repo is in `unshallowing`. */
  busy(): boolean;
  /** Writes a line in the output channel. */
  log(line: string): void;
  /** Asks the confirmation: true only when the user picks its button. */
  confirm(confirmation: Confirmation): Promise<boolean>;
  /** Puts the worktree in `running` with the Push, keeping `state`, the reading of the click, for the file item; false, and nothing runs, when it could not. */
  start(state: WorktreeState | undefined): boolean;
  /** Takes the worktree out of `running`. */
  finish(): void;
}

/**
 * The Push of the target, in this order: a worktree that another click of the Push has, or that is busy, stops before anything; it reads the worktree again, because the row may be old,
 * and with the Push no longer applying it stops with no question and no notice, and the row shows that reading; it reads the version of the last commit for the alpha line, and asks the confirmation, made with that reading, and a cancel stops; then,
 * if the worktree is still not busy, it puts it in `running`, so its row says `pushing…` from the confirmation, and pushes the branch the confirmation showed, whatever the worktree is on by
 * then. Whether it worked or not, it reads the worktree again before taking it out of `running`, so its row never shows the `↑{n}` or the `local only` of before. Gives the error notice of a
 * refusal, and nothing when it stopped or worked, because the row already shows the result.
 */
export async function push(ports: PushPorts, target: PushTarget): Promise<Warning | undefined> {
  if (!ports.claim()) return undefined;
  try {
    if (ports.busy()) return undefined;
    const state = await ports.read();
    const branch = branchOf(state?.status);
    if (branch === undefined) return undefined;
    // The version is the one of the last commit, read after the worktree, and a manifest that does not read leaves the usual question and a line in the channel.
    const alpha = alphaVersionOf(target.worktree, await ports.git.readCommittedFile(target.worktree, 'package.json'));
    if (alpha.outputLine !== undefined) ports.log(alpha.outputLine);
    const confirmation = pushConfirmation(state?.status, alpha.version);
    if (confirmation === undefined || !(await ports.confirm(confirmation))) return undefined;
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
