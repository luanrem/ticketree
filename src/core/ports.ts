// What the core needs from the outside world. Paths are text, with `/` as the separator.

export interface DiskEntry {
  name: string;
  kind: 'directory' | 'file';
}

/** What the disk says about a text file, telling a file that is not there from one that cannot be read. */
export type TextReading =
  | { kind: 'missing' }
  | { kind: 'text'; text: string }
  /** The file is there but cannot be read; `detail` is the first line of the error. */
  | { kind: 'failed'; detail: string };

/** The disk, as the core sees it. */
export interface DiskPort {
  /** The entries of a folder. A folder that does not exist, or a path that is not a folder, gives an empty list; any other failure is thrown. */
  list(path: string): Promise<DiskEntry[]>;
  /** Whether the path is a folder. A path that is missing, or below a file, is no folder; any other failure is thrown. */
  isDirectory(path: string): Promise<boolean>;
  /** The text of a file. A file that is missing or cannot be read gives undefined. */
  readText(path: string): Promise<string | undefined>;
  /** The text of a file, with a file that is not there told apart from one that cannot be read. */
  tryReadText(path: string): Promise<TextReading>;
  /** Writes the text to the file, replacing what was there and creating the folders that are missing. A failure is thrown. */
  writeText(path: string, text: string): Promise<void>;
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
