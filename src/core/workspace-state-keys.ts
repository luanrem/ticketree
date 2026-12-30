/*
 * The keys of the workspaceState that the extension writes. They live here, with no import, so that the lines of the output channel can tell them without importing the module of
 * the feature that owns each one, and that module imports the lines back.
 */

/** Where the workspaceState keeps that the First run of the workspace is done: `true` once its summary appeared. */
export const FIRST_RUN_DONE_KEY = 'ticketree.firstRunDone';

/** Where the workspaceState keeps the time of the last fetch that counted, in milliseconds since 1970: it is what the item shows when no repo reaches the remote. */
export const LAST_FETCH_KEY = 'ticketree.lastFetch';

/** The key of the `workspaceState` that keeps the Stories folder whose registry the extension uses. */
export const OWNED_ENTRIES_FOLDER_KEY = 'ticketree.ownedEntriesFolder';
