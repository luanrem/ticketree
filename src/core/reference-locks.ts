import { planEntries, type EntriesPlan } from './entries-plan.ts';
import type { ReferenceFindings } from './reference-repos.ts';

/** The setting that holds the lock entries; the notices name it in the output channel. */
export const READONLY_INCLUDE_SETTING = 'files.readonlyInclude';

/** What the plan of the lock entries starts from. */
export interface ReferenceLocksInput {
  /** What the last reading of the Reference list found; undefined while it has not been read, or when the reading as a whole failed. */
  references: ReferenceFindings | undefined;
  /** The value of the setting at the level of the workspace, as it is; undefined when the workspace does not set it. */
  current: unknown;
  /** The entries the extension wrote and has not seen changed: the pattern and the value it wrote. */
  registered: ReadonlyMap<string, boolean>;
}

/** What to write, and whether it is worth writing. */
export interface ReferenceLocksPlan {
  /** The new value of `files.readonlyInclude` at the level of the workspace; undefined when no entry is left, which clears the setting. Only to be written when `settingsChanged`. */
  readonlyInclude: Record<string, unknown> | undefined;
  /** The entries of the extension after the reading. */
  registry: Map<string, boolean>;
  settingsChanged: boolean;
  registryChanged: boolean;
}

/** The pattern that covers every file of the folder of a repo, relative to the folder of the workspace, as the setting reads it. */
function lockPattern(repo: string): string {
  return `${repo}/**`;
}

/**
 * The lock entries after this reading: one for each Reference that git confirmed as a repo, with the rules of owner the tab labels
 * follow. A Reference whose reading failed keeps the entry it had, and gets none if it had none, because nothing was found out about it.
 */
export function planReferenceLocks(input: ReferenceLocksInput): ReferenceLocksPlan {
  const { references } = input;
  const failed = new Set((references?.failed ?? []).map(lockPattern));
  const wanted = new Map((references?.repos ?? []).map((repo) => [lockPattern(repo), true]));
  const { entries, ...rest }: EntriesPlan<boolean> = planEntries({
    current: input.current,
    registered: input.registered,
    wanted,
    unread: (pattern) => references === undefined || failed.has(pattern),
  });
  return { readonlyInclude: entries, ...rest };
}
