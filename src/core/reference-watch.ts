import { isFolderName } from './reference-repos.ts';

/**
 * The glob, relative to the workspace root, of what the Reference view reads about each Reference: everything inside its folder.
 * A branch switch writes only inside `.git` and a change of a file writes in the work tree, so a pattern for the whole folder hears
 * both; the reading itself does not write there, so it does not wake the watcher it comes from.
 *
 * A name that is not a folder of the workspace root, or has a character a glob reads as its own, is left out: it would point somewhere
 * else or change what the other names cover. Undefined when no name is left, because there is nothing to watch. The window getting
 * the focus back still reads every Reference of the list.
 */
export function referenceWatchPattern(names: readonly string[]): string | undefined {
  const folders = names.filter((name) => isFolderName(name) && !/[*?{}[\],!]/.test(name));
  if (folders.length === 0) return undefined;
  return `{${folders.join(',')}}/**`;
}
