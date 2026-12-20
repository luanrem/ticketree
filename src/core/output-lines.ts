import { FIRST_RUN_DONE_KEY } from './first-run.ts';
import { LAST_FETCH_KEY } from './last-fetch.ts';
import { UNREADABLE_REASON } from './update.ts';
import { OWNED_ENTRIES_FOLDER_KEY } from './workspace-settings.ts';

/*
 * The lines of failure of the output channel `Ticketree` that the thin layer, or the Sync queue, writes for a step of its own that failed (DESIGN.md C11,
 * "Linhas de falha do canal de saída"). Each one takes what changes, and the first line of the error as `firstLineOfFailure` gives it,
 * with no user and no password in an address.
 */

/** When the File item of the status bar (C8) cannot be made. */
export function fileItemFailureLine(firstLine: string): string {
  return `Could not show the file item: ${firstLine}`;
}

/** When the decoration of a file in the Explorer or in a tab fails. */
export function decorationFailureLine(path: string, firstLine: string): string {
  return `Could not decorate ${path}: ${firstLine}`;
}

/** When VS Code does not take the context key of the buttons at the top of the editor (C7). */
export function editorButtonsContextFailureLine(firstLine: string): string {
  return `Could not set the context of the buttons at the top of the editor: ${firstLine}`;
}

/** When the reading of the copies of the active file, for the view `Where am I`, fails as a whole. */
export function copiesReadingFailureLine(firstLine: string): string {
  return `Could not read the copies of the active file: ${firstLine}`;
}

/** When VS Code does not take the context key `ticketree.issueUrlBaseValid` (C14). */
export function issueLinkContextFailureLine(firstLine: string): string {
  return `Could not set the context of Open in Jira: ${firstLine}`;
}

/** When the reading of the worktrees fails as a whole. */
export function worktreesReadingFailureLine(firstLine: string): string {
  return `Could not read the worktrees: ${firstLine}`;
}

/** When the reading of the Stories folder fails as a whole, or the First run or Run setup again cannot see whether it is there, with the folder it looked at: `Could not read z-tickets: …`. */
export function storiesFolderReadingFailureLine(storiesFolder: string, firstLine: string): string {
  return `Could not read ${storiesFolder}: ${firstLine}`;
}

/** When the First run cannot list the workspace root for the picker of Reference repos: `Could not read /work: …`. */
export function workspaceRootReadingFailureLine(workspaceRoot: string, firstLine: string): string {
  return `Could not read ${workspaceRoot}: ${firstLine}`;
}

/** When the reading of the Reference repos fails as a whole. */
export function referenceReposReadingFailureLine(firstLine: string): string {
  return `Could not read the Reference repos: ${firstLine}`;
}

/** When VS Code does not show a notice. */
export function noticeFailureLine(firstLine: string): string {
  return `Could not show a notice: ${firstLine}`;
}

/** When the First run, Run setup again or `Choose repos…` fails in a way it does not expect, outside the look at the Stories folder: it stops there. */
export function setupFailureLine(firstLine: string): string {
  return `Could not finish the setup: ${firstLine}`;
}

/** When VS Code does not open the folder dialog of `Choose folder…` in the First run: it stops there, as with the dialog cancelled. */
export function folderDialogFailureLine(firstLine: string): string {
  return `Could not open the folder dialog: ${firstLine}`;
}

/** When the writing of the settings of the workspace fails in a way the extension does not expect. */
export function workspaceSettingsFailureLine(firstLine: string): string {
  return `Could not update the settings of the workspace: ${firstLine}`;
}

/** When the watchers do not read a worktree. */
export function worktreeReadingFailureLine(worktree: string, firstLine: string): string {
  return `Could not read the worktree ${worktree}: ${firstLine}`;
}

/** When the watchers of the worktrees cannot be set up. */
export function worktreesWatchingFailureLine(firstLine: string): string {
  return `Could not watch the worktrees: ${firstLine}`;
}

/** When git fails on a worktree: its status, its git folders, or the preview of conflict (C5); and when a question to gh about the pull requests of a worktree fails (C4, `pr`). */
export function worktreeFailureLine(worktree: string, firstLine: string): string {
  return `${worktree}: ${firstLine}`;
}

/** When the picker of the Update of a Story shows its list with a worktree of the Story whose reading failed or did not arrive, one line for each: `{folder of the worktree}: left out of the Update of Story 200: could not read the worktree` (DESIGN.md C11). */
export function updatePickerUnreadableLine(worktree: string, shortKey: string): string {
  return `${worktree}: left out of the Update of Story ${shortKey}: ${UNREADABLE_REASON}`;
}

/** When the workspace state does not keep that the First run is done. */
export function firstRunDoneStoringFailureLine(firstLine: string): string {
  return `${FIRST_RUN_DONE_KEY}: ${firstLine}`;
}

/** When the workspace state does not keep the Stories folder whose registry is in use. */
export function ownedEntriesFolderStoringFailureLine(firstLine: string): string {
  return `${OWNED_ENTRIES_FOLDER_KEY}: ${firstLine}`;
}

/** When the Update point of a worktree cannot be kept, or taken away, in the workspace state: `{folder of the worktree}: {first line}` (DESIGN.md C11). */
export function updatePointStoringFailureLine(worktree: string, firstLine: string): string {
  return `${worktree}: ${firstLine}`;
}

/** When the time of the last fetch cannot be stored in the workspace state. */
export function lastFetchStoringFailureLine(firstLine: string): string {
  return `${LAST_FETCH_KEY}: ${firstLine}`;
}

/**
 * When VS Code takes the request of the bar of progress of a view and the bar fails later, in a Sync or in `Add existing Sub-task…`: `ticketree.stories: …`. In
 * `Add existing Sub-task…`, also when VS Code refuses the request.
 */
export function progressFailureLine(viewId: string, firstLine: string): string {
  return `${viewId}: ${firstLine}`;
}

/**
 * When the Sync queue cannot show where the round is (C8) or its end, or when VS Code refuses at the request the bar of progress of a view in a Sync (C2), one line for
 * each view: the round goes on to its end.
 */
export function syncProgressFailureLine(firstLine: string): string {
  return `Could not show the progress of the Sync: ${firstLine}`;
}
