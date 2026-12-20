import type { Confirmation } from './confirmation.ts';
import { conflictedFiles } from './conflicted-file.ts';
import { firstLineOfRefusal, linesOfRefusal } from './first-line.ts';
import type { GitPort, WorktreeStatus } from './ports.ts';
import type { UpdatePoint } from './update-point.ts';
import type { UpdateQueue } from './update-queue.ts';
import { SHOW_OUTPUT, type Notice, type Warning } from './warning.ts';
import type { WorktreeState } from './worktree-state.ts';

function plural(count: number, one: string, other: string): string {
  return count === 1 ? `1 ${one}` : `${count} ${other}`;
}

/** The command of the button `Abort update`, on the row whose kind has the mark `.merging`; it takes the row, whose `abortUpdate` says which worktree (DESIGN.md C4). */
export const ABORT_UPDATE = { command: 'ticketree.abortUpdate', title: 'Abort update' } as const;

/** The command of the button `Finish update`, on the row whose kind has the mark `.finish`; it takes the row, whose `finishUpdate` says which worktree (DESIGN.md C4). */
export const FINISH_UPDATE = { command: 'ticketree.finishUpdate', title: 'Finish update' } as const;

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

/** What every button of the Update needs, besides git: the window's reading of the worktree, the clicks of the button in progress, the worktrees on which an action runs, and its Update point. */
export interface UpdateClickPorts {
  /** Reads the worktree of the target again and gives the reading the rows are made with; undefined when it has none. */
  read(): Promise<WorktreeState | undefined>;
  /** Takes the worktree for this click until `release`: false when another click of the same button on it is not over, from its click to its end, which includes a modal. */
  claim(): boolean;
  /** Lets go of what `claim` took. */
  release(): void;
  /** Whether the worktree cannot be touched now: an action already runs on it, or its repo is in `unshallowing`. */
  busy(): boolean;
  /** Takes the worktree out of `running`. */
  finish(): void;
  /** The Update point the workspaceState has for the worktree; undefined when it has none. */
  point(): UpdatePoint | undefined;
  /** Keeps `point` as the Update point of the worktree, or takes it away when undefined. It never rejects: a failure to keep it goes to the output channel, with no notice. Gives whether it kept it. */
  keepPoint(point: UpdatePoint | undefined): Promise<boolean>;
}

/** What the Abort update needs: git, the modal, and putting the worktree in `running` with the reading of its click. */
export interface AbortUpdatePorts extends UpdateClickPorts {
  git: Pick<GitPort, 'abortMerge'>;
  /** Asks the confirmation: true only when the user picks its button. */
  confirm(confirmation: Confirmation): Promise<boolean>;
  /** Puts the worktree in `running` with the Update, keeping `state`, the reading of the click, for the file item; false, and nothing runs, when it could not. */
  start(state: WorktreeState | undefined): boolean;
}

/**
 * The Abort update of the target, in this order: a worktree that another click of the Abort has, or that is busy, stops before anything; it reads the worktree again, because the
 * row may be old, and with no merge in progress any more it stops with no question; it asks the confirmation, and a cancel stops; then, if the worktree is still not busy, it
 * puts it in `running` and aborts the merge, and takes the Update point of the worktree away when that worked. Whether it worked or not, it reads the worktree again before taking it
 * out of `running`, so its row never shows the merge of before. Gives the error notice of a refusal, and nothing when it stopped or worked, because the row already shows the result.
 */
export async function abortUpdate(ports: AbortUpdatePorts, target: UpdateTarget): Promise<Warning | undefined> {
  if (!ports.claim()) return undefined;
  try {
    if (ports.busy()) return undefined;
    const state = await ports.read();
    const confirmation = abortUpdateConfirmation(target, state?.status);
    if (confirmation === undefined || !(await ports.confirm(confirmation))) return undefined;
    // The modal may have been open for long: an Unshallow or another action may have started on the worktree meanwhile.
    if (ports.busy() || !ports.start(state)) return undefined;
    try {
      const result = await ports.git.abortMerge(target.worktree);
      // With no merge in progress any more, the commit of before has nothing to wait for.
      if (result.kind === 'aborted') await ports.keepPoint(undefined);
      await ports.read();
      return result.kind === 'failed' ? abortUpdateRefused(target, result) : undefined;
    } finally {
      ports.finish();
    }
  } finally {
    ports.release();
  }
}

/**
 * Whether the button `Finish update` is on the row of a worktree: a merge is in progress in it, started by the Update or anywhere else, and no file is in conflict any more, which
 * is when each was staged (`merging · ready to finish`). A worktree that was not read yet, or that has none, has no button.
 */
export function finishUpdateApplies(status: WorktreeStatus | undefined): boolean {
  return status?.kind === 'read' && status.merging && conflictedFiles(status.localChanges).length === 0;
}

/**
 * The error notice (DESIGN.md C11) of a Finish update that git refused, as when a hook of the repo stops the commit, or that did not run: `Finish failed in {repo} ({shortKey}).
 * {line}`, with the output channel as in the Abort.
 */
export function finishUpdateRefused(target: UpdateTarget, failure: { output: string }): Warning {
  const line = firstLineOfRefusal(failure.output);
  return { text: `Finish failed in ${target.repo} (${target.shortKey}). ${line}`, button: SHOW_OUTPUT, outputLine: `${target.worktree}: ${line}`, moreOutputLines: linesOfRefusal(failure.output) };
}

/** What the Finish update needs: git, and putting the worktree in `running` at the click, before any reading, with no modal, as the Finish asks nothing. */
export interface FinishUpdatePorts extends UpdateClickPorts {
  git: Pick<GitPort, 'finishMerge'>;
  /** Puts the worktree in `running` with the Update, keeping for the file item the reading the window has at the click; false, and nothing runs, when it could not. */
  start(): boolean;
}

/**
 * The Finish update of the target, in this order: a worktree that another click of the Finish has, or that is busy, stops before anything; it puts the worktree in `running` at
 * the click, so its row says `updating…` and no other button on it runs from then on; it reads the worktree again, because the row may be old, and with no merge in progress any
 * more, or with a file in conflict again, it takes the worktree out of `running` and the row shows that reading: this is what keeps a `git commit --no-edit` from running outside a
 * merge. Then, with no question, it commits the merge, and, whether it worked or not, reads the worktree again before taking it out of `running`. When it worked, and the Update
 * point of the worktree has as its commit of before the commit the merge started on, the point gets the new commit, the one that reading gives, and the Undo update applies to it.
 * Gives the error notice of a refusal, and nothing when it stopped or worked, because the row already shows the result.
 */
export async function finishUpdate(ports: FinishUpdatePorts, target: UpdateTarget): Promise<Warning | undefined> {
  if (!ports.claim()) return undefined;
  try {
    if (ports.busy() || !ports.start()) return undefined;
    try {
      const state = await ports.read();
      if (state?.status.kind !== 'read' || !finishUpdateApplies(state.status)) return undefined;
      // The commit the merge started on, which is the first parent of the commit the Finish makes.
      const started = state.status.commit;
      const result = await ports.git.finishMerge(target.worktree);
      const after = await ports.read();
      if (result.kind === 'failed') return finishUpdateRefused(target, result);
      // Only the point an Update kept for this very merge gets its commit, so that an old point never takes the Undo to a wrong commit, and a merge started anywhere else gets none.
      const point = ports.point();
      if (point?.before === started && after?.status.kind === 'read' && !after.status.merging) await ports.keepPoint({ ...point, merge: after.status.commit });
      return undefined;
    } finally {
      ports.finish();
    }
  } finally {
    ports.release();
  }
}

/** The command of the button `Update`, on the row whose kind has the mark `.update`; it takes the row, whose `update` says which worktree (DESIGN.md C4). */
export const UPDATE = { command: 'ticketree.update', title: 'Update' } as const;

/** Whether the row of the worktree shows the piece `↓`: a reading that worked, out of a shallow clone, with no merge in progress, with the default known and behind it. */
function showsBehind(status: Extract<WorktreeStatus, { kind: 'read' }>): boolean {
  return !status.shallow && !status.merging && status.defaultBranch !== undefined && status.behindDefault > 0;
}

/** Why a worktree is left out of an Update that is asked for, in the order the help text of the picker lists them: the first three are those of the tooltip of the row, then `merging`. */
export const UPDATE_SKIP_REASONS = ['detached HEAD', 'local changes', 'shallow clone', 'merging'] as const;

/** One of `UPDATE_SKIP_REASONS`. A reading that failed has none: it is not a reason of this type. */
export type UpdateSkipReason = (typeof UPDATE_SKIP_REASONS)[number];

/**
 * Why a worktree whose reading failed, or did not arrive, is left out: the Update does not run on a worktree it cannot see. It is the reason of the notice of the skip of the queue and
 * of the help text of the picker, and it is no `UpdateSkipReason`: it is not one of the tooltip of the row.
 */
export const UNREADABLE_REASON = 'could not read the worktree';

/** What the line of the tooltip of a row says before the reason of why the Update does not apply (DESIGN.md C4, "Botão desabilitado"). */
const UNAVAILABLE_PREFIX = 'Update unavailable: ';

/**
 * Why the Update does not apply to a worktree, in the order of the tooltip of its row: `detached HEAD` and `local changes` on a row with `↓`, as with no `↓` there is nothing to
 * update; `shallow clone` on every worktree of a shallow clone, with or without `↓`, as a shallow clone does not count it.
 */
function unavailableReasons(status: Extract<WorktreeStatus, { kind: 'read' }>): UpdateSkipReason[] {
  const behind = showsBehind(status);
  return [
    ...(behind && status.branch.kind !== 'branch' ? ['detached HEAD' as const] : []),
    ...(behind && status.localChanges.length > 0 ? ['local changes' as const] : []),
    ...(status.shallow ? ['shallow clone' as const] : []),
  ];
}

/**
 * The lines the tooltip of the row of a worktree gets for each reason the Update does not apply, in this order (DESIGN.md C4, "Botão desabilitado"): `detached HEAD` and
 * `local changes` on a row with `↓`, as with no `↓` there is nothing to update; `shallow clone` on every worktree of a shallow clone, with or without `↓`, as a shallow clone does
 * not count it. A merge in progress has none: its own line says it. A reading that failed, or that did not arrive, has none.
 */
export function updateUnavailableLines(status: WorktreeStatus | undefined): string[] {
  if (status?.kind !== 'read') return [];
  return unavailableReasons(status).map((reason) => `${UNAVAILABLE_PREFIX}${reason}`);
}

/**
 * The reason that leaves a worktree out of an Update that is asked for: the first of those of the lines of the tooltip, and then `merging` for a merge in progress, whose row has
 * no line of its own for it. Undefined when there is none, and for a reading that failed or did not arrive.
 */
export function updateSkipReason(status: WorktreeStatus | undefined): UpdateSkipReason | undefined {
  if (status?.kind !== 'read') return undefined;
  return unavailableReasons(status)[0] ?? (status.merging ? 'merging' : undefined);
}

/**
 * Whether the button `Update` is on the row of a worktree: its reading worked, on a branch, with no merge in progress, behind the default, with no local change and out of a
 * shallow clone. The repo being out of access does not count: the merge takes `origin/{default}` as the last fetch left it. A worktree that was not read yet, or that has none,
 * has no button.
 */
export function updateApplies(status: WorktreeStatus | undefined): boolean {
  return status?.kind === 'read' && showsBehind(status) && updateUnavailableLines(status).length === 0;
}

/**
 * The confirmation of the Update (DESIGN.md C13), asked with the reading the click made of the worktree and its preview: the title with the target and the default, then one fact
 * per line of the detail, how many commits come in and what the preview expects, with the files in conflict one per line, or that it could not be checked when the preview
 * failed. Undefined, and nothing to ask, when that reading says the Update no longer applies, as when a file was staged after the row was drawn.
 */
export function updateConfirmation(target: UpdateTarget, state: WorktreeState | undefined): Confirmation | undefined {
  const status = state?.status;
  if (status?.kind !== 'read' || status.branch.kind !== 'branch' || status.defaultBranch === undefined || !updateApplies(status)) return undefined;
  const preview = state?.preview;
  const expected =
    preview === undefined
      ? ['Conflicts could not be checked.']
      : preview.kind === 'clean'
        ? ['No conflicts expected.']
        : [`Conflicts expected in ${plural(preview.files.length, 'file', 'files')}:`, ...preview.files];
  return {
    title: `Update ${nameOf(target)} with ${status.defaultBranch}?`,
    detail: [`Merges ${plural(status.behindDefault, 'commit', 'commits')} from origin/${status.defaultBranch} into ${status.branch.name}.`, ...expected].join('\n'),
    button: UPDATE.title,
  };
}

/**
 * The error notice (DESIGN.md C11) of an Update that git refused, that a hook stopped, or that did not run: `Update failed in {repo} ({shortKey}). {line}`, with the output channel
 * as in the Pull (`pullRefused`). `undoing` is the failure of the Abort that undoes a merge a hook stopped: it adds one line to the channel, `{folder}: {line}`, after the whole error.
 */
export function updateRefused(target: UpdateTarget, failure: { output: string }, undoing?: { output: string }): Warning {
  const line = firstLineOfRefusal(failure.output);
  const undone = undoing === undefined ? [] : [`${target.worktree}: ${firstLineOfRefusal(undoing.output)}`];
  return { text: `Update failed in ${target.repo} (${target.shortKey}). ${line}`, button: SHOW_OUTPUT, outputLine: `${target.worktree}: ${line}`, moreOutputLines: [...linesOfRefusal(failure.output), ...undone] };
}

/** What the Update needs: the queue of the Updates of the window, the modal, and putting the worktree in `running` with the reading of its click. */
export interface UpdatePorts extends UpdateClickPorts {
  /** The only queue of the Updates of the window, which runs the merge when its turn comes. */
  queue: Pick<UpdateQueue, 'request'>;
  /** Asks the confirmation: true only when the user picks its button. */
  confirm(confirmation: Confirmation): Promise<boolean>;
  /** Puts the worktree in `running` with the Update, keeping `state`, the reading of the click, for the file item; false, and nothing runs, when it could not. */
  start(state: WorktreeState | undefined): boolean;
}

/** What an Update leaves to tell the user: the error notice of a refusal or of a hook, or the notice of an Update that skipped the worktree; nothing when it stopped, worked or is in conflict. */
export type UpdateOutcome = Warning | Notice | undefined;

/** What the turn of an Update in the queue needs of its worktree: its reading and its Update point. */
export type UpdateTurnPorts = Pick<UpdateClickPorts, 'read' | 'keepPoint'>;

/** The notice of an Update that left the worktree out, in the same mold for every reason (DESIGN.md C11, "Aviso do Update pulado"). */
function skipped(target: UpdateTarget, reason: string): Notice {
  return { text: `Update skipped in ${target.repo} (${target.shortKey}): ${reason}.` };
}

/**
 * The turn of the Update of the target in the queue, which asked for it when the worktree was last read: it reads the worktree and its preview again, with no fetch, because
 * others waited before it, and a worktree that got a reason to be left out, in the order of `updateSkipReason`, is skipped with the notice `Update skipped in {repo} ({shortKey}):
 * {reason}.`, and so is one whose reading failed or did not arrive, with the reason `could not read the worktree`: the Update does not run on a worktree it cannot see, and the
 * error of a failed reading is already in the channel, written by the reading. One that is no longer behind the default is skipped with no notice: there is nothing to merge, and
 * the row shows that reading. Otherwise it keeps the Update point of the worktree, its branch and commit of before, in place of any other, and merges `origin/{default}`. A merge
 * that stops in conflict stays, with no notice: the row shows it, and the point waits for the Finish. A merge that stops with no file in conflict is one whose commit a hook
 * refused: it is undone with the Abort, so nothing is left half done, and the point goes. A refusal with no merge left takes the point away too. A merge whose stop could not be read again is not undone, as it may be in conflict, and gives
 * the error notice. Whether it worked or not, it reads the worktree again; a merge that worked gives the point the commit that reading has, and the Undo update applies to it.
 * After a keeping of the point that failed, which writes its line to the channel, it tries no other, so that the line comes once for the Update.
 */
export async function runUpdate(git: Pick<GitPort, 'mergeDefault' | 'abortMerge'>, ports: UpdateTurnPorts, target: UpdateTarget): Promise<UpdateOutcome> {
  const state = await ports.read();
  const status = state?.status;
  const reason = updateSkipReason(status);
  if (reason !== undefined) return skipped(target, reason);
  // A reading that failed or did not arrive says nothing of the worktree, and the Update does not run on it; a reading that failed wrote the error of git to the channel.
  if (status?.kind !== 'read') return skipped(target, UNREADABLE_REASON);
  if (status.branch.kind !== 'branch' || status.defaultBranch === undefined || !updateApplies(status)) return undefined;
  // Kept before the merge, in place of any point of an Update before: a merge that stops in conflict leaves it waiting for the Finish.
  const waiting: UpdatePoint = { branch: status.branch.name, before: status.commit, merge: undefined };
  // After a keeping that failed, the Update tries no other, so that the channel has the line of the failure once.
  let keeping = true;
  const keep = async (point: UpdatePoint | undefined): Promise<void> => {
    if (keeping) keeping = await ports.keepPoint(point);
  };
  await keep(waiting);
  const result = await git.mergeDefault(target.worktree, status.defaultBranch);
  let warning: Warning | undefined;
  if (result.kind === 'failed' && result.merging === true && result.conflicted === false) {
    const undone = await git.abortMerge(target.worktree);
    warning = updateRefused(target, result, undone.kind === 'failed' ? undone : undefined);
    await keep(undefined);
  } else if (result.kind === 'failed' && result.conflicted !== true) {
    warning = updateRefused(target, result);
    // With no merge left, nothing waits; with what the merge left unknown, it may be in conflict, and the point waits for its Finish.
    if (result.merging === false) await keep(undefined);
  }
  const after = await ports.read();
  if (result.kind === 'merged' && after?.status.kind === 'read' && after.status.branch.kind === 'branch' && after.status.branch.name === waiting.branch && !after.status.merging) {
    await keep({ ...waiting, merge: after.status.commit });
  }
  return warning;
}

/**
 * The Update of the target, in this order: a worktree that another click of the Update has, or that is busy, stops before anything; it reads the worktree and its preview again,
 * with no fetch, because the row may be old, and when the Update no longer applies it stops with no question, and the row shows that reading; it asks the confirmation, made with
 * that reading, and a cancel stops; then, if the worktree is still not busy, it puts it in `running`, so its row says `updating…` from the confirmation, also while the Update waits
 * its turn in the queue, and asks the queue (`runUpdate`). It takes the worktree out of `running` when the Update of the queue is over, and the worktree was read again by it. Gives
 * what the queue gives: the error notice of a refusal or of a hook, the notice of a skip, and nothing when it stopped, worked or is in conflict.
 */
export async function update(ports: UpdatePorts, target: UpdateTarget): Promise<UpdateOutcome> {
  if (!ports.claim()) return undefined;
  try {
    if (ports.busy()) return undefined;
    const state = await ports.read();
    const confirmation = updateConfirmation(target, state);
    if (confirmation === undefined || !(await ports.confirm(confirmation))) return undefined;
    // The modal may have been open for long: an Unshallow or another action may have started on the worktree meanwhile.
    if (ports.busy() || !ports.start(state)) return undefined;
    try {
      return await ports.queue.request(target, ports);
    } finally {
      ports.finish();
    }
  } finally {
    ports.release();
  }
}

/** The command of the button `Undo update`, on the row whose kind has the mark `.undo`; it takes the row, whose `undoUpdate` says which worktree (DESIGN.md C4). */
export const UNDO_UPDATE = { command: 'ticketree.undoUpdate', title: 'Undo update' } as const;

/**
 * Whether the button `Undo update` is on the row of a worktree: there is an Update point for it with the commit of its merge, the worktree is on that commit, on the branch of the
 * point, with no merge in progress, and the commit is not pushed. Not pushed is `↑` above 0: `↑` counts the commits no branch of the remote has, and the commit of the merge
 * pushed sets it to 0. A commit on top of the merge, a push, or another branch take the button away, so the Undo never drops a commit of the user nor goes apart from the remote.
 * A change not committed does not count: the Undo keeps it, and git refuses one in a file the merge touched.
 */
export function undoUpdateApplies(status: WorktreeStatus | undefined, point: UpdatePoint | undefined): boolean {
  if (status?.kind !== 'read' || point?.merge === undefined) return false;
  return status.commit === point.merge && status.branch.kind === 'branch' && status.branch.name === point.branch && !status.merging && status.unpushed > 0;
}

/**
 * The confirmation of the Undo update (DESIGN.md C13), asked with the reading the click made of the worktree and its Update point: undefined, and nothing to ask, when that reading
 * says the Undo no longer applies, as when the branch was pushed after the row was drawn.
 */
export function undoUpdateConfirmation(target: UpdateTarget, status: WorktreeStatus | undefined, point: UpdatePoint | undefined): Confirmation | undefined {
  if (point === undefined || !undoUpdateApplies(status, point)) return undefined;
  return { title: `Undo the update of ${nameOf(target)}?`, detail: `Moves ${point.branch} back to where it was before the update. Uncommitted changes stay.`, button: UNDO_UPDATE.title };
}

/**
 * The error notice (DESIGN.md C11) of an Undo update that git refused, as with a change not committed in a file the merge touched, or that did not run: `Undo failed in {repo}
 * ({shortKey}). {line}`, with the output channel as in the Abort.
 */
export function undoUpdateRefused(target: UpdateTarget, failure: { output: string }): Warning {
  const line = firstLineOfRefusal(failure.output);
  return { text: `Undo failed in ${target.repo} (${target.shortKey}). ${line}`, button: SHOW_OUTPUT, outputLine: `${target.worktree}: ${line}`, moreOutputLines: linesOfRefusal(failure.output) };
}

/** What the Undo update needs: git, the modal, and putting the worktree in `running` with the reading of its click. */
export interface UndoUpdatePorts extends UpdateClickPorts {
  git: Pick<GitPort, 'undoMerge'>;
  /** Asks the confirmation: true only when the user picks its button. */
  confirm(confirmation: Confirmation): Promise<boolean>;
  /** Puts the worktree in `running` with the Update, keeping `state`, the reading of the click, for the file item; false, and nothing runs, when it could not. */
  start(state: WorktreeState | undefined): boolean;
}

/**
 * The Undo update of the target, in this order: a worktree that another click of the Undo has, or that is busy, stops before anything; it reads the worktree again, because the
 * row may be old, and when the Undo no longer applies, as after a push or a commit on top, it stops with no question; it asks the confirmation, and a cancel stops; then, if the
 * worktree is still not busy, it puts it in `running` and takes the branch back to the commit of before, and takes the Update point away when that worked. Whether it worked or
 * not, it reads the worktree again before taking it out of `running`. Gives the error notice of a refusal, and nothing when it stopped or worked, because the row already shows
 * the result.
 */
export async function undoUpdate(ports: UndoUpdatePorts, target: UpdateTarget): Promise<Warning | undefined> {
  if (!ports.claim()) return undefined;
  try {
    if (ports.busy()) return undefined;
    const state = await ports.read();
    const point = ports.point();
    const confirmation = undoUpdateConfirmation(target, state?.status, point);
    if (confirmation === undefined || point?.merge === undefined || !(await ports.confirm(confirmation))) return undefined;
    // The modal may have been open for long: an Unshallow or another action may have started on the worktree meanwhile.
    if (ports.busy() || !ports.start(state)) return undefined;
    try {
      const result = await ports.git.undoMerge(target.worktree, { branch: point.branch, before: point.before, merge: point.merge });
      if (result.kind === 'undone') await ports.keepPoint(undefined);
      await ports.read();
      return result.kind === 'failed' ? undoUpdateRefused(target, result) : undefined;
    } finally {
      ports.finish();
    }
  } finally {
    ports.release();
  }
}
