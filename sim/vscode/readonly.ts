// The rule of `files.readonlyInclude`, as docs/reference/vscode-api.md describes it from the documentation of VS Code: a glob pattern
// marks the files it matches as read-only, and a pattern is relative to the folder of the workspace unless it is an absolute path.
// A value of false takes the pattern out. `files.readonlyExclude` and the permissions of the disk are not imitated: nothing uses them.

import { globMatches } from './glob.ts';
import { configurationValue, state } from './state.ts';

/** The file of a tab and the folder of the workspace that holds it, if any. Paths have `/` as the separator. */
export interface LockableFile {
  path: string;
  folder: { path: string } | undefined;
}

/** Whether the patterns of `files.readonlyInclude` lock the file. */
export function isReadonlyFile(patterns: unknown, file: LockableFile): boolean {
  if (typeof patterns !== 'object' || patterns === null || Array.isArray(patterns)) return false;
  const root = file.folder?.path.replace(/\/+$/, '');
  const relative = root !== undefined && file.path.startsWith(`${root}/`) ? file.path.slice(root.length + 1) : undefined;
  return Object.entries(patterns).some(([pattern, value]) => {
    if (value !== true) return false;
    if (pattern.startsWith('/')) return globMatches(pattern.slice(1), file.path.slice(1));
    return relative !== undefined && globMatches(pattern, relative);
  });
}

/** Whether `files.readonlyInclude`, as the workspace holds it now, locks the file at this path of the disk. */
export function isReadonlyPath(path: string): boolean {
  const folder = state.workspaceFolders.map((root) => ({ path: root })).find((root) => path.startsWith(`${root.path.replace(/\/+$/, '')}/`));
  return isReadonlyFile(configurationValue('files.readonlyInclude'), { path, folder });
}
