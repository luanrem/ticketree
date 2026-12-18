/**
 * The worktrees whose page to create the pull request was opened, and that have not been asked about it yet (DESIGN.md C4, `Create PR`). The thin layer hands it each page opened and each time the window gets
 * the focus back; it decides nothing.
 */
export interface AwaitingPr {
  /** The page to create the pull request of this worktree was opened in the browser. Marking it twice is the same as once. */
  pageOpened(worktree: string): void;
  /** The window got the focus back: gives the worktrees to ask gh about, in the order they were marked, each once, and takes every mark off, so that the next return gives none. */
  windowReturned(): string[];
}

/** An `AwaitingPr` with no worktree marked. */
export function createAwaitingPr(): AwaitingPr {
  const marked = new Set<string>();
  return {
    pageOpened: (worktree) => void marked.add(worktree),
    windowReturned() {
      const worktrees = [...marked];
      marked.clear();
      return worktrees;
    },
  };
}
