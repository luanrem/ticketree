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

/**
 * The state after the request for this worktree failed, whether it is still in the list or not, and whether this failure is new. A
 * worktree can have more than one request out (it left the list and came back while the first waited), and each one can fail: only the
 * first failure is new, so that the output channel gets one line per worktree.
 */
export function openRequestFailed(before: OpenRequests, path: string): { state: OpenRequests; isNew: boolean } {
  const requested = new Set(before.requested);
  requested.delete(path);
  return { state: { requested, failed: new Set([...before.failed, path]) }, isNew: !before.failed.has(path) };
}

/** Why a request to the VS Code Git did not end with an open repository. */
export type OpenFailure =
  /** The extension of the Git is not there, or its exports say it is not enabled. */
  | { kind: 'off' }
  /** The VS Code Git answered with no repository, without saying why. */
  | { kind: 'not-opened' }
  /** Some step of the request threw. */
  | { kind: 'error'; error: unknown };

/** The line of the output channel for a worktree whose request failed: the folder, and the reason in a few words (DESIGN.md C11). */
export function openFailureLine(path: string, failure: OpenFailure): string {
  return `Could not open ${path} in the Git of VS Code: ${reason(failure)}`;
}

function reason(failure: OpenFailure): string {
  if (failure.kind === 'off') return 'the Git extension is off';
  if (failure.kind === 'not-opened') return 'it did not open the repository';
  const text = failure.error instanceof Error ? failure.error.message : String(failure.error);
  return text.split('\n')[0]?.trim() ?? '';
}
