/**
 * What the window knows about the requests to the VS Code Git to open the repository of a worktree. Requests are by the path of the
 * worktree folder, as the list of worktrees gives it.
 */
export interface OpenRequests {
  /** The worktrees of the list that were asked for, and answered or not yet. A worktree that leaves the list leaves this set. */
  readonly requested: ReadonlySet<string>;
  /** The worktrees whose request failed in this window. They stay here for good: a worktree that failed is not asked for again. */
  readonly failed: ReadonlySet<string>;
}

/** The state of a window that asked for nothing. */
export const NO_OPEN_REQUESTS: OpenRequests = { requested: new Set(), failed: new Set() };

/**
 * The worktrees to ask for after a reading of the tree that listed `listed`, in the order of the list, and the state after asking.
 * A worktree of the list is asked for once: not again while it stays in the list, and not at all after its request failed. One that
 * leaves the list is forgotten, so that it is asked for again if it comes back.
 */
export function planOpenRequests(listed: readonly string[], before: OpenRequests): { paths: string[]; state: OpenRequests } {
  const inList = new Set(listed);
  const paths = [...inList].filter((path) => !before.requested.has(path) && !before.failed.has(path));
  const requested = new Set([...before.requested].filter((path) => inList.has(path)));
  for (const path of paths) requested.add(path);
  return { paths, state: { requested, failed: before.failed } };
}

/** The state after the request for this worktree failed, whether it is still in the list or not. */
export function openRequestFailed(before: OpenRequests, path: string): OpenRequests {
  const requested = new Set(before.requested);
  requested.delete(path);
  return { requested, failed: new Set([...before.failed, path]) };
}
