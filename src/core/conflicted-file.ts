import type { ChangedFile } from './ports.ts';

// Codes of `status` with a file that two sides changed, which a conflict leaves for the person to solve. Staging the file takes it out of them.
const UNMERGED = new Set(['DD', 'AU', 'UD', 'UA', 'DU', 'AA', 'UU']);

/** Whether `status` gives the file as not merged: a file in conflict, which leaves the conflict when it is staged. The tree and the diff both tell it here. */
export function isConflicted(file: ChangedFile): boolean {
  return UNMERGED.has(file.code);
}

/** The files in conflict among the changed files, in the order given. */
export function conflictedFiles(files: readonly ChangedFile[]): ChangedFile[] {
  return files.filter(isConflicted);
}
