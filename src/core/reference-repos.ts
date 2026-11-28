/**
 * The names to read as Reference, from the value of `ticketree.referenceRepos` as the configuration gave it. A name loses the spaces
 * at its ends, an empty name is dropped, and a name that repeats counts once, where it first appears. A value that is not a list is
 * an empty list, and an item that is not text is dropped, so that a bad value in settings.json cannot break the view.
 */
export function referenceRepos(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const names: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const name = item.trim();
    if (name !== '' && !names.includes(name)) names.push(name);
  }
  return names;
}

/**
 * Whether the name can be a folder of the workspace root. A name with a separator, or `.` or `..`, points somewhere else, and `git`
 * must not be asked about it: the Reference list names repos that are folders of the workspace root and nothing else.
 */
export function isFolderName(name: string): boolean {
  return !/[/\\]/.test(name) && name !== '.' && name !== '..';
}

/**
 * What a reading of the Reference list found out, for the entries the extension keeps in the settings of the workspace: the names git
 * confirmed as the root of a clone, and the names whose reading failed. A name that is neither is not a repo (or not a folder at all).
 */
export interface ReferenceFindings {
  repos: string[];
  failed: string[];
}
