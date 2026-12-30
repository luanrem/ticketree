/**
 * Why a worktree whose reading failed, or did not arrive, is left out: the Update does not run on a worktree it cannot see. It is the reason of the notice of the skip of the queue and
 * of the help text of the picker, and it is no `UpdateSkipReason`: it is not one of the tooltip of the row. It lives here, with no import, so that the line of the output channel for
 * the picker can tell it without importing the module of the Update.
 */
export const UNREADABLE_REASON = 'could not read the worktree';
