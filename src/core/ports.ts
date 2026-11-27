// What the core needs from the outside world. Paths are text, with `/` as the separator.

export interface DiskEntry {
  name: string;
  kind: 'directory' | 'file';
}

/** The disk, as the core sees it. */
export interface DiskPort {
  /** The entries of a folder. A folder that does not exist, or a path that is not a folder, gives an empty list; any other failure is thrown. */
  list(path: string): Promise<DiskEntry[]>;
  /** The text of a file. A file that is missing or cannot be read gives undefined. */
  readText(path: string): Promise<string | undefined>;
}

/** What `git` says about the branch a worktree is on. */
export type BranchReading =
  | { kind: 'branch'; name: string }
  /** The worktree is on no branch. */
  | { kind: 'detachedHead' }
  /** `git` failed; `detail` is the first line of its error. */
  | { kind: 'failed'; detail: string };

/** The answer to "is this folder the root of a worktree?". */
export interface WorktreeRootReading {
  root: boolean;
  /** Set only when `git` could not be asked at all (not installed, for example). It is for the output channel; the folder counts as no worktree. */
  problem?: string;
}

/** `git`, as the core sees it. Paths are text, with `/` as the separator. */
export interface GitPort {
  /** Whether `git` confirms the folder is the root of a worktree, not a folder inside one, nor a repo with no work tree, nor a folder with a fake `.git`. */
  isWorktreeRoot(path: string): Promise<WorktreeRootReading>;
  /** The branch the worktree in this folder is on. */
  currentBranch(path: string): Promise<BranchReading>;
}
