/** What the plan of the entries of one setting starts from. */
export interface EntriesInput<V extends string | boolean> {
  /** The value of the setting at the level of the workspace, as it is; undefined when the workspace does not set it. */
  current: unknown;
  /** The entries the extension wrote and has not seen changed: the pattern and the value it wrote. */
  registered: ReadonlyMap<string, V>;
  /** The entry each thing that should have one has, by pattern. */
  wanted: ReadonlyMap<string, V>;
  /** Whether a registered pattern belongs to a part that was not read this time. Its entry is left exactly as it was. */
  unread(pattern: string): boolean;
}

/** What to write, and whether it is worth writing. */
export interface EntriesPlan<V extends string | boolean> {
  /** The new value of the setting at the level of the workspace; undefined when no entry is left, which clears the setting. Only to be written when `settingsChanged`. */
  entries: Record<string, unknown> | undefined;
  /** The entries of the extension after the reading. */
  registry: Map<string, V>;
  settingsChanged: boolean;
  registryChanged: boolean;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sameEntries(a: ReadonlyMap<string, unknown>, b: ReadonlyMap<string, unknown>): boolean {
  return a.size === b.size && [...a].every(([key, value]) => b.has(key) && Object.is(b.get(key), value));
}

/**
 * The entries of a setting that holds patterns after this reading. An entry is the extension's only while the setting has the value
 * the extension wrote; one changed by hand becomes the user's and is forgotten, and the user's entries, even for a pattern the
 * extension wants, are never touched.
 */
export function planEntries<V extends string | boolean>(input: EntriesInput<V>): EntriesPlan<V> {
  // A value that is not an object is not something the extension can add to without losing it.
  if (input.current !== undefined && !isPlainObject(input.current)) {
    return { entries: undefined, registry: new Map(input.registered), settingsChanged: false, registryChanged: false };
  }
  const base = input.current ?? {};
  const next: Record<string, unknown> = { ...base };
  const registry = new Map<string, V>();

  for (const [pattern, written] of input.registered) {
    if (input.unread(pattern)) {
      registry.set(pattern, written);
      continue;
    }
    const want = input.wanted.get(pattern);
    if (!Object.hasOwn(next, pattern)) {
      // Deleted by hand while its owner is there: it comes back. With the owner gone, there is nothing to take out.
      if (want !== undefined) {
        next[pattern] = want;
        registry.set(pattern, want);
      }
    } else if (next[pattern] === written) {
      if (want === undefined) delete next[pattern];
      else {
        next[pattern] = want;
        registry.set(pattern, want);
      }
    }
    // Any other value was put there by the user: the entry is theirs and the extension forgets it.
  }
  for (const [pattern, want] of input.wanted) {
    if (input.registered.has(pattern) || Object.hasOwn(next, pattern)) continue;
    next[pattern] = want;
    registry.set(pattern, want);
  }

  return {
    entries: Object.keys(next).length === 0 ? undefined : next,
    registry,
    settingsChanged: !sameEntries(new Map(Object.entries(base)), new Map(Object.entries(next))),
    registryChanged: !sameEntries(input.registered, registry),
  };
}
