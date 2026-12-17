import type { Confirmation } from './confirmation.ts';
import { conflictedFiles } from './conflicted-file.ts';
import { firstLineOfRefusal, linesOfRefusal } from './first-line.ts';
import type { GitPort, WorktreeStatus } from './ports.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';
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

/** What every button of the Update needs, besides git: the window's reading of the worktree, the clicks of the button in progress, and the worktrees on which an action runs. */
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
 * puts it in `running` and aborts the merge. Whether it worked or not, it reads the worktree again before taking it out of `running`, so its row never shows the merge of before.
 * Gives the error notice of a refusal, and nothing when it stopped or worked, because the row already shows the result.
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
 * merge. Then, with no question, it commits the merge, and, whether it worked or not, reads the worktree again before taking it out of `running`. Gives the error notice of a
 * refusal, and nothing when it stopped or worked, because the row already shows the result.
 */
export async function finishUpdate(ports: FinishUpdatePorts, target: UpdateTarget): Promise<Warning | undefined> {
  if (!ports.claim()) return undefined;
  try {
    if (ports.busy() || !ports.start()) return undefined;
    try {
      const state = await ports.read();
      if (!finishUpdateApplies(state?.status)) return undefined;
      const result = await ports.git.finishMerge(target.worktree);
      await ports.read();
      return result.kind === 'failed' ? finishUpdateRefused(target, result) : undefined;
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

/**
 * The lines the tooltip of the row of a worktree gets for each reason the Update does not apply, in this order (DESIGN.md C4, "Botão desabilitado"): `detached HEAD` and
 * `local changes` on a row with `↓`, as with no `↓` there is nothing to update; `shallow clone` on every worktree of a shallow clone, with or without `↓`, as a shallow clone does
 * not count it. A merge in progress has none: its own line says it. A reading that failed, or that did not arrive, has none.
 */
export function updateUnavailableLines(status: WorktreeStatus | undefined): string[] {
  if (status?.kind !== 'read') return [];
  const behind = showsBehind(status);
  return [
    ...(behind && status.branch.kind !== 'branch' ? ['Update unavailable: detached HEAD'] : []),
    ...(behind && status.localChanges.length > 0 ? ['Update unavailable: local changes'] : []),
    ...(status.shallow ? ['Update unavailable: shallow clone'] : []),
  ];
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

/** What the Update needs: git, the modal, and putting the worktree in `running` with the reading of its click. */
export interface UpdatePorts extends UpdateClickPorts {
  git: Pick<GitPort, 'mergeDefault' | 'abortMerge'>;
  /** Asks the confirmation: true only when the user picks its button. */
  confirm(confirmation: Confirmation): Promise<boolean>;
  /** Puts the worktree in `running` with the Update, keeping `state`, the reading of the click, for the file item; false, and nothing runs, when it could not. */
  start(state: WorktreeState | undefined): boolean;
}

/**
 * The Update of the target, in this order: a worktree that another click of the Update has, or that is busy, stops before anything; it reads the worktree and its preview again,
 * with no fetch, because the row may be old, and when the Update no longer applies it stops with no question, and the row shows that reading; it asks the confirmation, made with
 * that reading, and a cancel stops; then, if the worktree is still not busy, it puts it in `running` and merges `origin/{default}`. A merge that stops in conflict stays, with no
 * notice: the row shows it. A merge that stops with no file in conflict is one whose commit a hook refused: it is undone with the Abort, so nothing is left half done. A merge
 * whose stop could not be read again is not undone, as it may be in conflict, and gives the error notice. Whether it worked or not, it reads the worktree again before taking it
 * out of `running`. Gives the error notice of a refusal or of a hook, and nothing when it stopped, worked or is in conflict.
 */
export async function update(ports: UpdatePorts, target: UpdateTarget): Promise<Warning | undefined> {
  if (!ports.claim()) return undefined;
  try {
    if (ports.busy()) return undefined;
    const state = await ports.read();
    const confirmation = updateConfirmation(target, state);
    const defaultBranch = state?.status.kind === 'read' ? state.status.defaultBranch : undefined;
    if (confirmation === undefined || defaultBranch === undefined || !(await ports.confirm(confirmation))) return undefined;
    // The modal may have been open for long: an Unshallow or another action may have started on the worktree meanwhile.
    if (ports.busy() || !ports.start(state)) return undefined;
    try {
      const result = await ports.git.mergeDefault(target.worktree, defaultBranch);
      let warning: Warning | undefined;
      if (result.kind === 'failed' && result.merging === true && result.conflicted === false) {
        const undone = await ports.git.abortMerge(target.worktree);
        warning = updateRefused(target, result, undone.kind === 'failed' ? undone : undefined);
      } else if (result.kind === 'failed' && result.conflicted !== true) warning = updateRefused(target, result);
      await ports.read();
      return warning;
    } finally {
      ports.finish();
    }
  } finally {
    ports.release();
  }
}
