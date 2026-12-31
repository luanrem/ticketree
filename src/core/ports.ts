// What the core needs from the outside world. Paths are text, with `/` as the separator.
import type { Credential } from './call-environment.ts';

export interface DiskEntry {
  name: string;
  /** What the entry is, or what it points to when it is a symbolic link: a link to a folder is a folder, and one to a file, or to nothing, is a file. */
  kind: 'directory' | 'file';
  /** Whether the entry is a symbolic link. */
  link: boolean;
}

/** What the disk says about a text file, telling a file that is not there from one that cannot be read. */
export type TextReading =
  | { kind: 'missing' }
  | { kind: 'text'; text: string }
  /** The file is there but cannot be read; `detail` is the first line of the error. */
  | { kind: 'failed'; detail: string };

/** What the disk says about a file read as bytes, telling a file that is not there from one that cannot be read. */
export type BytesReading =
  | { kind: 'missing' }
  /** The file as the disk has it, byte for byte, with no conversion of any kind. */
  | { kind: 'bytes'; bytes: Uint8Array }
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
  /** The bytes of a file, with a file that is not there told apart from one that cannot be read. Two files are the same when their bytes are, whatever the text they hold. */
  tryReadBytes(path: string): Promise<BytesReading>;
  /** Writes the text to the file, replacing what was there and creating the folders that are missing. A failure is thrown. */
  writeText(path: string, text: string): Promise<void>;
  /**
   * Creates an empty folder and the folders that are missing above it; with `parents: false`, a folder missing above it fails instead. A path that is already there,
   * folder or file, fails, as does any other failure: a failure is thrown.
   */
  createFolder(path: string, options?: { parents: boolean }): Promise<void>;
  /**
   * How much a folder takes on the disk: the sum of the sizes of the files in it and in every folder below it, in bytes. A symbolic link is not followed and counts for nothing, so what
   * it points to is not counted, and a link to a folder above does not loop. A folder that is missing, a path that is no folder or one that cannot be read is a failure, not an exception.
   */
  sizeOf(folder: string): Promise<SizeReading>;
}

/** What the disk says about how much a folder takes. */
export type SizeReading =
  | { kind: 'size'; bytes: number }
  /** The folder is missing, is no folder, or cannot be read; `detail` is the first line of the error. */
  | { kind: 'failed'; detail: string };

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

/** What `git` says about a folder of the Reference list. */
export type ReferenceReading =
  /** The folder is not the root of a clone: it is missing, is no folder, is inside another repo or has no repo. */
  | { kind: 'notARepo' }
  /** `git` did not run, or failed on a folder it confirmed as a clone. `detail` is the first line of its error. */
  | { kind: 'failed'; detail: string }
  | {
      kind: 'repo';
      /** The branch the clone is on, or no branch at all. */
      branch: Exclude<BranchReading, { kind: 'failed' }>;
      /**
       * The branch that `origin` points to, as the clone itself says (`origin/HEAD`), without the `origin/`. A clone that does not say
       * has `main` if it kept `origin/main`, else `master` if it kept `origin/master`, else none: undefined.
       */
      defaultBranch: string | undefined;
      /** A file of the work tree is changed, or is new and not ignored. */
      localChanges: boolean;
      /**
       * How many commits of the default branch the clone has that its `origin/<default>`, as the last fetch left it, does not. Counted only when
       * the clone is on the default and the default is known: 0 anywhere else. Nothing here asks the remote.
       */
      localCommits: number;
      shallow: boolean;
    };

/** A file with a change that is not committed in a worktree, as `status` lists it: facts only, nothing here says what to show. */
export interface ChangedFile {
  /** Relative to the repo, as the file is named now: the new name of a renamed file. The name comes as it is, with no quotes. */
  path: string;
  /** The path a renamed file had in the last commit; undefined for a file that was not renamed. */
  oldPath: string | undefined;
  /**
   * The two letters of `status --porcelain`: what the index says of the file, then what the disk says of it against the index
   * (`A ` new and staged, ` M` changed and not staged, `??` new and not followed, ` D` deleted, `R ` renamed and staged). They tell
   * whether the file is in the last commit and whether it is on the disk.
   */
  code: string;
}

/**
 * What `git` says about a worktree, as facts: nothing here says what to show. Every count comes from what is on the disk, from the last
 * fetch anyone did; nothing asks the remote.
 */
export type WorktreeStatus =
  /** `git` did not run, or failed on the worktree. `detail` is the first line of its error. */
  | { kind: 'failed'; detail: string }
  | {
      kind: 'read';
      /** The branch the worktree is on, or no branch at all. */
      branch: Exclude<BranchReading, { kind: 'failed' }>;
      /** The branch `origin` points to, as the clone says, else `main` or `master` as for a Reference; undefined when there is none. */
      defaultBranch: string | undefined;
      /** The commit the worktree is on (`HEAD`), whole, as git says it. */
      commit: string;
      /** The commit of `origin/<default>`, as the last fetch left it, whole; undefined when the default is unknown. Together with `commit` it names what a preview of a conflict is a preview of. */
      defaultCommit: string | undefined;
      /** The commits of the default branch of the remote that the worktree does not have; 0 when the default is unknown. */
      behindDefault: number;
      /** The commits of the branch of the worktree on the remote that the worktree does not have; 0 when there is no such branch. */
      behindRemote: number;
      /** The commits that no branch of the remote has. */
      unpushed: number;
      /** The worktree is on a branch that the remote has not got (`refs/remotes/origin/{branch}` is not there). False on no branch. */
      localOnly: boolean;
      /** The files with a change that is not committed, staged or not, with each new file that git does not follow and not those it ignores. The `●{n}` counts them. */
      localChanges: ChangedFile[];
      shallow: boolean;
      /**
       * A merge stopped in the worktree (`MERGE_HEAD` is there), started by the Update or anywhere else: its files in conflict are those of `localChanges` that `status` gives
       * as not merged (`isConflicted`).
       */
      merging: boolean;
      /** The last commit of the worktree has the folder `.husky`, with a file in it: the repo has hooks of Husky. */
      huskyCommitted: boolean;
      /** The folder that Husky generates, `.husky/_`, is in the worktree. */
      huskyGenerated: boolean;
      /** The `core.hooksPath` that git reads in the worktree, as it is written; undefined when it is not set. */
      hooksPath: string | undefined;
      /** The lockfiles at the root of the worktree, of `pnpm-lock.yaml`, `yarn.lock` and `package-lock.json`, in that order: those that are there, whatever git says of them. */
      lockfiles: string[];
      /** The last commit of the worktree has the folder `node_modules`: the repo keeps its dependencies in git. */
      dependenciesCommitted: boolean;
    };

/** The two commits a preview of a conflict is a preview of: the one the worktree is on and the one of `origin/<default>`, as one reading of the worktree gave them. */
export interface CommitPair {
  commit: string;
  defaultCommit: string;
}

/** What merging `origin/<default>` into a worktree would do, worked out from what is committed: nothing is merged and nothing in the worktree changes. */
export type ConflictPreview =
  | { kind: 'clean' }
  /** `files` are the paths of the files in conflict, whole and relative to the repo, in the order `git` gave them. */
  | { kind: 'conflict'; files: string[] };

/** What `git` says about the preview of a conflict in a folder. */
export type ConflictPreviewResult =
  | ConflictPreview
  /** `git` did not run, or failed: `detail` is the first line of its error. */
  | { kind: 'failed'; detail: string };

/** What `git` says about where the folders of a worktree are. */
export type WorktreeGitFoldersReading =
  /** `git` did not run, or failed on the folder. `detail` is the first line of its error. */
  | { kind: 'failed'; detail: string }
  | {
      kind: 'folders';
      /** The folder of git that is the worktree's own, as an absolute path: its `HEAD`, its index and its log. */
      gitDir: string;
      /** The folder of git that the clone shares among its worktrees, as an absolute path: the refs, `packed-refs` and the objects. */
      commonDir: string;
    };

/** What `git` says about a file in the last commit of a worktree. */
export type CommittedFileReading =
  /** The file as the last commit stores it, byte for byte, with no conversion of line endings or of anything else. */
  | { kind: 'bytes'; bytes: Uint8Array }
  /** `git` did not run, or failed: the last commit does not have the path, among other reasons. `detail` is the first line of its error. */
  | { kind: 'failed'; detail: string };

/** What `git` says about a fetch in a folder. */
export type FetchResult =
  | { kind: 'fetched' }
  /**
   * The fetch found the lock of another fetch in the same repo, such as the autofetch of the Git of VS Code. It is not a failure of the repo, and it is worth trying
   * again; `detail` is the first line of the error, and `output` all of it.
   */
  | { kind: 'locked'; detail: string; output: string }
  /**
   * `git` did not run, or failed: `detail` is the first line of its error, and `output` all of it. A fetch that was stopped for taking too long fails with the
   * text `timed out after 2 minutes`. When git ran and said nothing, `detail` is `git failed` and `output` is empty. `credential` is the one that the source of the environment gave that call,
   * which the Diagnose tells; it is not there when the call had no source, or the source failed and git did not run.
   */
  | { kind: 'failed'; detail: string; output: string; credential?: Credential };

/** What `git` says about completing a shallow clone: its whole history and every branch of the remote. */
export type UnshallowResult =
  | { kind: 'unshallowed' }
  /** One of its fetches found the lock of another fetch in the same repo, as a fetch does; `detail` is the first line of the error, and `output` all of it. */
  | { kind: 'locked'; detail: string; output: string }
  /**
   * `git` did not run, or failed: `detail` is the first line of its error, and `output` all of it. An Unshallow that was stopped for taking too long fails with the
   * text `timed out after 30 minutes`. When git ran and said nothing, `detail` is `git failed` and `output` is empty.
   */
  | { kind: 'failed'; detail: string; output: string };

/**
 * What the folders of git of a repo say about its last fetch (`FETCH_HEAD`, docs/reference/git-commands.md). The time is the date of modification of the newest `FETCH_HEAD` among the
 * folder the clone shares and the own folder of each of its worktrees, in milliseconds since 1970.
 */
export type LastFetchReading =
  /** No `FETCH_HEAD` anywhere: the repo was never fetched, as a clone just made. */
  | { kind: 'never' }
  /** The newest `FETCH_HEAD` has content: the last fetch left something. */
  | { kind: 'fetched'; time: number }
  /** The newest `FETCH_HEAD` is empty: the last attempt failed, and git leaves no trace of the last one that worked. */
  | { kind: 'failed'; time: number }
  /** The folders could not be read; `detail` is the first line of the error. */
  | { kind: 'unreadable'; detail: string };

/** What `git` says about taking a Reference forward to the default branch of the remote. */
export type AdvanceResult =
  | { kind: 'advanced' }
  /**
   * `git` did not run, or refused: `output` is all of its error, as git said it, and empty when git ran and said nothing. The line to show of it is chosen by the core
   * (`firstLineOfRefusal`).
   */
  | { kind: 'failed'; output: string };

/** What `git` says about pulling a worktree: taking its branch forward to the same branch on the remote. */
export type PullResult =
  | { kind: 'pulled' }
  /**
   * The worktree is on no branch (`output` is `detached HEAD`), `git` did not run, or it refused: `output` is all of its error, as git said it, and empty when git ran and
   * said nothing. The line to show of it is chosen by the core (`firstLineOfRefusal`).
   */
  | { kind: 'failed'; output: string };

/** What `git` says about pushing the branch of a worktree to the branch of the same name on `origin`. */
export type PushResult =
  | { kind: 'done' }
  /**
   * `git` did not run, or refused: `output` is all of its error, as git said it, and empty when git ran and said nothing. The line to show of it is chosen by the core
   * (`firstLineOfRefusal`), and a refusal because the remote is ahead is told by `pushRefused`.
   */
  | { kind: 'failed'; output: string };

/** What `git` says about aborting the merge in progress in a worktree: going back to where the worktree was before the merge. */
export type AbortMergeResult =
  | { kind: 'aborted' }
  /**
   * `git` did not run, or refused, as with no merge in progress: `output` is all of its error, as git said it, and empty when git ran and said nothing. The line to show of it is
   * chosen by the core (`firstLineOfRefusal`).
   */
  | { kind: 'failed'; output: string };

/** What `git` says about finishing the merge in progress in a worktree: the commit of the merge, with the message git left for it. */
export type FinishMergeResult =
  | { kind: 'finished' }
  /**
   * `git` did not run, or refused, as when a hook of the repo stops the commit, or a file is in conflict: `output` is all of its error, as git said it, and empty when git ran and
   * said nothing. The merge stays in progress. The line to show of it is chosen by the core (`firstLineOfRefusal`).
   */
  | { kind: 'failed'; output: string };

/** What `git` says about committing what is staged in a worktree: one commit, with the message the user typed. */
export type CommitResult =
  | { kind: 'committed' }
  /**
   * `git` did not run, or refused, as when a hook of the repo stops the commit or nothing is staged: `output` is all of its error, as git said it, and empty when git ran and said
   * nothing. No commit was made and the stage is as it was. The line to show of it is chosen by the core (`firstLineOfRefusal`).
   */
  | { kind: 'failed'; output: string };

/** What `git` says about the messages of the commits that a branch has and the default branch of the remote does not. */
export type BranchMessagesReading =
  /** The whole message of each commit, as git writes it (the first line, and then the body when there is one), the newest first; none when the branch has no commit of its own. */
  | { kind: 'messages'; messages: string[] }
  /** `git` did not run, or failed: the default branch of the remote is not there, among other reasons. `detail` is the first line of its error. */
  | { kind: 'failed'; detail: string };

/** What `git` says about taking the branch of a worktree back from the commit of the merge of an Update to the commit of before, which is the Undo update. */
export type UndoMergeResult =
  | { kind: 'undone' }
  /**
   * `git` did not run, or refused, as with a change not committed in a file the merge touched, or with the branch moved since: `output` is all of its error, as git said it, and
   * empty when git ran and said nothing, with what git said of putting the files back after it when that failed too. The line to show of it is chosen by the core (`firstLineOfRefusal`).
   */
  | { kind: 'failed'; output: string };

/** What `git` says about merging `origin/<default>` into the branch of a worktree, which is the Update. */
export type MergeDefaultResult =
  /** The commit of the merge was made, with the default message of git and two parents. */
  | { kind: 'merged' }
  /**
   * `git` did not run, refused, or stopped: `output` is all of its error, as git said it, and empty when git ran and said nothing. The line to show of it is chosen by the core
   * (`firstLineOfRefusal`). `merging` says whether the worktree was left with a merge in progress, read again after git stopped, and `conflicted` whether it has a file in
   * conflict: a merge stopped in conflict is both, and a merge whose commit a hook refused is only `merging`. A refusal with no change, as with a file in the way, is neither.
   * Either is undefined when its reading failed, and what git said of that reading ends `output`; `conflicted` is also undefined when `merging` is.
   */
  | { kind: 'failed'; output: string; merging: boolean | undefined; conflicted: boolean | undefined };

/** What `git` says about the branches of a clone. */
export type LocalBranchesReading =
  /** The names of the branches of the clone (`refs/heads/`), as git lists them; the branches of its worktrees are among them, as they share the refs. */
  | { kind: 'branches'; names: string[] }
  /** `git` did not run, or failed: `output` is all of its error, as git said it, and empty when git ran and said nothing. */
  | { kind: 'failed'; output: string };

/** What the remote of a clone says about its branches. */
export type RemoteBranchesReading =
  /** The names of the branches of the remote (`refs/heads/`), without `refs/heads/`, as the remote lists them. */
  | { kind: 'branches'; names: string[] }
  /**
   * `git` did not run, or failed, or was stopped for taking too long: `output` is all of its error, as git said it, `timed out after 30 seconds` when the limit of time stopped it,
   * and empty when git ran and said nothing.
   */
  | { kind: 'failed'; output: string };

/**
 * What `git` says about getting a branch of the remote ready for a worktree: the clone fetches it, and keeps fetching it. `addedFetchLine` says whether this call added the line of
 * fetch of the branch to the clone, which a Start that fails takes away (`removeFetchLine`); it is false when the line was there before.
 */
export type PrepareBranchResult =
  | { kind: 'prepared'; addedFetchLine: boolean }
  /** The fetch found the lock of another fetch in the same repo, as a fetch of the Sync does; `output` is all of the error. It is worth trying again. */
  | { kind: 'locked'; output: string; addedFetchLine: boolean }
  /** `git` did not run, or refused: `output` is all of its error, as git said it, and empty when git ran and said nothing. */
  | { kind: 'failed'; output: string; addedFetchLine: boolean };

/** What `git` says about creating a worktree. */
export type AddWorktreeResult =
  | { kind: 'added' }
  /** `git` did not run, or refused: `output` is all of its error, as git said it, and empty when git ran and said nothing. The line to show of it is chosen by the core (`firstLineOfRefusal`). */
  | { kind: 'failed'; output: string };

/** What `git` says about taking away a worktree, deleting a branch or taking away a line of fetch, which a Start that failed does to undo what it made. */
export type RemovalResult =
  | { kind: 'removed' }
  /** `git` did not run, or refused: `output` is all of its error, as git said it, and empty when git ran and said nothing. The line to show of it is chosen by the core (`firstLineOfRefusal`). */
  | { kind: 'failed'; output: string };

/** What `git` says about the files a worktree ignores. */
export type IgnoredFilesReading =
  /** The path of each file that the worktree has and git ignores, relative to the root of the worktree, as git lists them, whole: no filter of any kind, and one path for each file, never for a folder. */
  | { kind: 'files'; paths: string[] }
  /** `git` did not run, or failed: `detail` is the first line of its error. */
  | { kind: 'failed'; detail: string };

/** What `git` says about the folder of the clone of a worktree. */
export type CloneFolderReading =
  /** The folder of the clone the worktree belongs to, as an absolute path: the folder that holds the folder of git that the clone shares among its worktrees. */
  | { kind: 'clone'; folder: string }
  /** `git` did not run, or failed: `detail` is the first line of its error. */
  | { kind: 'failed'; detail: string };

/** What `git` says about deleting a branch only when it counts as merged (`git branch -d`). */
export type SafeBranchDeletion =
  | { kind: 'deleted' }
  /** git refused: the branch has commits that neither the remote branch it tracks nor, with none, the `HEAD` of the clone has. The branch stays. `output` is all of what git said. */
  | { kind: 'notMerged'; output: string }
  /** `git` did not run, or refused for any other reason, such as a branch that is not there or one a worktree is on: `output` is all of its error, as git said it, and empty when git ran and said nothing. */
  | { kind: 'failed'; output: string };

/** `git`, as the core sees it. Paths are text, with `/` as the separator. */
export interface GitPort {
  /** Whether `git` confirms the folder is the root of a worktree, not a folder inside one, nor a repo with no work tree, nor a folder with a fake `.git`. */
  isWorktreeRoot(path: string): Promise<WorktreeRootReading>;
  /** The branch the worktree in this folder is on. */
  currentBranch(path: string): Promise<BranchReading>;
  /** What the clone in this folder says about itself. A failure of `git` is a reading, not an exception: the Reference list goes on. */
  readReference(path: string): Promise<ReferenceReading>;
  /** What the worktree in this folder says about itself. A failure of `git` is a status, not an exception: the other worktrees go on. */
  readWorktreeStatus(path: string): Promise<WorktreeStatus>;
  /** Where the folders of git of the worktree in this folder are. A worktree has a `.git` file, not a folder, so only git knows. A failure of `git` is a reading, not an exception. */
  worktreeGitFolders(path: string): Promise<WorktreeGitFoldersReading>;
  /**
   * The file at `path`, relative to the repo, as the last commit of the worktree in this folder has it. A failure of `git` is a reading, not an
   * exception, and so is a path that the last commit does not have: git fails the same way for it as for any other failure, so only the caller
   * knows, from the code of `status`, whether the file is there. Nothing is written in the folder of git.
   */
  readCommittedFile(worktree: string, path: string): Promise<CommittedFileReading>;
  /**
   * Fetches `origin` in the folder, which is a clone or a worktree of it: worktrees share the refs of their clone, so the fetch updates them
   * all. It never waits for a password. A failure of `git` is a result, not an exception: the fetch of the other repos goes on.
   */
  fetch(folder: string): Promise<FetchResult>;
  /**
   * What merging the commit of the default branch of the pair into the commit of the worktree of the pair would do, told without touching the worktree, its stage, its branch
   * or its `HEAD`. The folder only says which repo to ask; the answer depends on the two commits and on nothing else, so it is the answer for the pair that was read, whatever the
   * worktree is on by then. It sees only what is committed. A failure of `git` is a result, not an exception: the other worktrees go on.
   */
  previewConflicts(folder: string, pair: CommitPair): Promise<ConflictPreviewResult>;
  /**
   * Takes the Reference in this folder forward to `origin/<defaultBranch>`, by fast-forward only. It changes the files of the folder, so the
   * caller asks it only of a Reference that is on the default branch with no change and no commit of its own. A refusal is a result, not an exception.
   */
  advanceReference(folder: string, defaultBranch: string): Promise<AdvanceResult>;
  /**
   * Takes the worktree in this folder forward to `origin/<branch>`, as the last fetch left it, by fast-forward only: it never merges, never rebases and never asks the
   * remote. The branch is the one the worktree is on when this is called, which git is asked for first, and not the one of any earlier reading. It changes the files of
   * the folder, and git refuses, with no change, a local change in the way. It never waits for a password, has no limit of time and runs the hooks of the repo. A refusal is
   * a result, not an exception.
   */
  pull(folder: string): Promise<PullResult>;
  /**
   * Pushes `branch` of the worktree in this folder to the branch of the same name on `origin`, and makes it the branch the worktree tracks: `git push -u origin <branch>`. The branch is
   * the one the caller names, and not the one the worktree is on when this is called. It takes no option: it never forces, it never rewrites what the remote has, and a remote ahead is a
   * refusal. It never waits for a password, has no limit of time and runs the hooks of the repo (`pre-push`). A refusal is a result, not an exception.
   */
  push(worktree: string, branch: string): Promise<PushResult>;
  /**
   * Merges `origin/<defaultBranch>`, as the last fetch left it, into the branch of the worktree in this folder, with the default message of git: it never rebases and never asks the
   * remote. It never takes a local change along (no autostash): git refuses, with no change, one in the way. It never waits for a password, has no limit of time and runs the hooks
   * of the repo. A merge that stops, in conflict or because a hook refused its commit, is left in progress, and the result says so. A refusal is a result, not an exception.
   */
  mergeDefault(folder: string, defaultBranch: string): Promise<MergeDefaultResult>;
  /**
   * Aborts the merge in progress in the worktree in this folder, started by the Update or anywhere else: the worktree goes back to the commit it was on, with no merge in progress,
   * and the files the merge brought or left in conflict, resolved or not, are discarded. It never waits for a password and has no limit of time. A refusal is a result, not an exception.
   */
  abortMerge(folder: string): Promise<AbortMergeResult>;
  /**
   * Finishes the merge in progress in the worktree in this folder, started by the Update or anywhere else: the commit of the merge, with the default message of git and two parents,
   * the commit the worktree was on and the one merged, with the hooks of the repo. It never waits for a password and has no limit of time. A refusal, as that of a hook, leaves the
   * merge in progress with what was resolved, and is a result, not an exception.
   */
  finishMerge(folder: string): Promise<FinishMergeResult>;
  /**
   * Commits what is staged in the worktree in this folder, with `message` as the user typed it: `git commit -m`, with no path, with the hooks of the repo and with none of the options that
   * skip them or that stage something. It never waits for a password and has no limit of time. A refusal, as that of a hook, leaves no commit and the stage as it was, and is a result,
   * not an exception.
   */
  commit(folder: string, message: string): Promise<CommitResult>;
  /**
   * The messages of the commits of the branch of the worktree in this folder that `origin/<defaultBranch>`, as the last fetch left it, does not have; with no default branch known, only
   * the message of the last commit, as there is no way to tell which commits are of the branch. It only reads, asks nothing of the remote and writes nothing. A failure of `git` is a
   * reading, not an exception.
   */
  readBranchMessages(folder: string, defaultBranch: string | undefined): Promise<BranchMessagesReading>;
  /**
   * Takes the branch `point.branch` of the worktree in this folder back from the commit of the merge, `point.merge`, to the commit of before, `point.before`, with every change not
   * committed as it was, staged or not: the files the merge brought go, and those it did not touch stay. git refuses, with no change, a change not committed in a file the merge
   * touched, and a branch no longer on the commit of the merge. It never waits for a password and has no limit of time. A refusal is a result, not an exception.
   */
  undoMerge(folder: string, point: { branch: string; before: string; merge: string }): Promise<UndoMergeResult>;
  /**
   * Completes the clone of the repo in this folder, a clone or a worktree of it: the whole history, and every branch of the remote fetched. A clone that is no longer shallow
   * only gets the branches, so that an Unshallow that failed in the middle is finished by the next. It never waits for a password, never moves the branch of the folder, and is
   * stopped after 30 minutes. A failure of `git` is a result, not an exception.
   */
  unshallow(folder: string): Promise<UnshallowResult>;
  /**
   * When the repo in this folder, a clone or a worktree of it, was last fetched, by whoever fetched it: the Sync, the terminal or the Git of VS Code. It reads files and asks
   * nothing of the remote. A failure to read is a reading, not an exception.
   */
  readLastFetch(folder: string): Promise<LastFetchReading>;
  /** The branches of the clone in this folder, as the clone has them: nothing asks the remote. It never waits for a password. A failure of `git` is a reading, not an exception. */
  listLocalBranches(clone: string): Promise<LocalBranchesReading>;
  /**
   * Creates, from the clone in this folder, a worktree in `folder` on a new branch `branch`, made from `origin/<defaultBranch>` as the clone knows it, with no fetch before, and
   * tracking no branch. It never waits for a password and has no limit of time: in a clone with a filter of blobs it downloads files. A refusal is a result, not an exception.
   */
  addWorktreeOnNewBranch(clone: string, folder: string, branch: string, defaultBranch: string): Promise<AddWorktreeResult>;
  /**
   * The branches of the remote of the clone in this folder, as the remote says them now, and not as the clone knows them: a clone of one branch knows no other. It never waits for a
   * password and is stopped after 30 seconds. A failure of `git` is a reading, not an exception.
   */
  listRemoteBranches(clone: string): Promise<RemoteBranchesReading>;
  /**
   * Gets the branch `branch` of the remote ready for a worktree, in the clone in this folder: the clone adds it to the branches it fetches, once, and fetches it, so that
   * `origin/<branch>` is there, even in a clone of one branch. It never waits for a password and has no limit of time. A refusal is a result, not an exception.
   */
  prepareExistingBranch(clone: string, branch: string): Promise<PrepareBranchResult>;
  /**
   * Creates, from the clone in this folder, a worktree in `folder` on the branch `branch`: the branch of the clone by that name when there is one, as it is, else a new one at
   * `origin/<branch>`, tracking it. It never waits for a password and has no limit of time. A refusal is a result, not an exception.
   */
  addWorktreeOnExistingBranch(clone: string, folder: string, branch: string): Promise<AddWorktreeResult>;
  /**
   * Takes away, from the clone in this folder, the worktree in `folder`, with all that is in it, changed or not: git forgets it and deletes its folder. A folder that git has not
   * registered as a worktree of the clone is deleted with all that is in it, so call it only on a folder that the extension made. It never waits for a password. A refusal is a
   * result, not an exception.
   */
  removeWorktree(clone: string, folder: string): Promise<RemovalResult>;
  /** Deletes, from the clone in this folder, the branch `branch`, whether or not it was merged. It never waits for a password. A refusal is a result, not an exception. */
  deleteBranch(clone: string, branch: string): Promise<RemovalResult>;
  /**
   * Takes away, from the clone in this folder, the line of fetch of the branch `branch` that `prepareExistingBranch` added, and only that line: the others, and the `origin/<branch>`
   * a fetch left, stay. It never waits for a password. A refusal is a result, not an exception.
   */
  removeFetchLine(clone: string, branch: string): Promise<RemovalResult>;
  /**
   * The files of the worktree in this folder that git ignores, one path for each file and none for a folder, relative to the root of the worktree: `git ls-files --others --ignored
   * --exclude-standard -z`, without `--directory`. The list is whole, with `node_modules` and the folders that tools generate in it: what counts is the core's to say. It never waits
   * for a password. A failure of `git` is a reading, not an exception.
   */
  listIgnoredFiles(worktree: string): Promise<IgnoredFilesReading>;
  /** The folder of the clone that the worktree in this folder belongs to. It is read before the worktree is taken away, as after that the folder of the worktree is not there. A failure of `git` is a reading, not an exception. */
  readCloneFolder(worktree: string): Promise<CloneFolderReading>;
  /**
   * Takes away, from the clone in this folder, the worktree in `folder`, with all that is in it, changed or not: git forgets it and deletes its folder. Unlike `removeWorktree`, it has
   * no fallback: a folder that git has not registered as a worktree of the clone is not deleted, and the refusal of git is the result. It never waits for a password and has no limit
   * of time. A refusal is a result, not an exception.
   */
  removeRegisteredWorktree(clone: string, folder: string): Promise<RemovalResult>;
  /**
   * Deletes, from the clone in this folder, the branch `branch` the safe way (`git branch -d`): only when it counts as merged, in the remote branch it tracks or, with none, in the `HEAD` of
   * the clone. It never waits for a password. A refusal is a result, not an exception.
   */
  deleteBranchIfMerged(clone: string, branch: string): Promise<SafeBranchDeletion>;
}

/** What one check of a pull request says, as the core reads it from `statusCheckRollup`: passing, failing or still running. */
export type CheckResult = 'passing' | 'failing' | 'running';

/** A pull request of a branch, as `gh pr list --json` gives it: facts only, nothing here says which pull request counts or what to show. */
export interface PullRequest {
  number: number;
  title: string;
  /** As GitHub says it: a draft is `OPEN`, with `isDraft`. */
  state: 'OPEN' | 'MERGED' | 'CLOSED';
  isDraft: boolean;
  /** The address of the pull request on GitHub. */
  url: string;
  /** The pull request comes from another repo, a fork, whose branch has the same name. */
  isCrossRepository: boolean;
  /** The result of each check, in the order gh gives them; empty when the pull request has none. */
  checks: CheckResult[];
}

/** What `gh` says about the pull requests of a branch. */
export type PrListReading =
  /** Every pull request of the branch, in any state, as gh lists them; empty when the branch has none. */
  | { kind: 'list'; prs: PullRequest[] }
  /**
   * `gh` did not run, failed, took too long or gave an answer the extension does not understand. `detail` is the error as gh wrote it, whole, or the text of the
   * extension for the cases gh does not say (`gh is not installed`, `timed out after 30 seconds`, `unexpected answer from gh`).
   */
  | { kind: 'failed'; detail: string };

/** A pull request read by its address, as `gh pr view --json number,title,headRefName,isCrossRepository` gives it: what `Add existing Sub-task…` takes the key and the branch from. */
export interface PrOfAddress {
  number: number;
  title: string;
  /** The name of the branch of the pull request (`headRefName`), as the pull request gives it, also when it comes from a fork. */
  branch: string;
  /** The pull request comes from another repo, a fork (`isCrossRepository`), whose branch the remote of the repo may have with the same name and other commits. */
  fork: boolean;
}

/** What `gh` says about the pull request of an address. */
export type PrViewReading =
  | { kind: 'pr'; pr: PrOfAddress }
  /** As in `PrListReading`: the error as gh wrote it, whole, or the text of the extension for the cases gh does not say. */
  | { kind: 'failed'; detail: string };

/** What `gh` says about the address of the repo of a worktree. */
export type RepoUrlReading =
  /** `url` is the address of the repo on GitHub, as `gh repo view --json url` gives it, such as `https://github.example/acme/shared-types`. */
  | { kind: 'url'; url: string }
  /** As in `PrListReading`: the error as gh wrote it, whole, or the text of the extension for the cases gh does not say. */
  | { kind: 'failed'; detail: string };

/** `gh`, as the core sees it. It only reads: nothing here writes to a pull request. */
export interface GhPort {
  /**
   * The pull requests of `branch`, in every state, asked in the folder of the worktree, whose remote tells gh which repo it is. A failure of `gh` is a reading, not an
   * exception: the other worktrees go on.
   */
  listBranchPrs(worktree: string, branch: string): Promise<PrListReading>;
  /**
   * The pull request at `url`, in any state and from any repo, asked in `folder`, the Stories folder: the whole address tells gh the repo, so the remote of the folder does
   * not count. A failure of `gh` is a reading, not an exception.
   */
  readPr(folder: string, url: string): Promise<PrViewReading>;
  /**
   * The address of the repo on GitHub, asked in the folder of the worktree, whose remote tells gh which repo it is, as `listBranchPrs` does. A failure of `gh` is a reading, not an
   * exception.
   */
  repoUrl(worktree: string): Promise<RepoUrlReading>;
}

/** What running an install command in a folder gave. */
export type InstallResult =
  /** The command exited with 0. */
  | { kind: 'installed' }
  /** The command exited with another code. A command stopped by a signal has the code a shell gives it, 128 and the number of the signal. */
  | { kind: 'failed'; code: number }
  /** The command passed the limit of time, 10 minutes, and was stopped with every process it opened: `detail` is `timed out after 10 minutes`, as the adapter says it. */
  | { kind: 'timedOut'; detail: string }
  /** The shell did not start, or the folder is not there: `detail` is the first line of the error of the system. */
  | { kind: 'notStarted'; detail: string };

/** How the core runs the install command of a repo in a worktree. */
export interface InstallPort {
  /**
   * Runs `command` with the shell of the system in `folder`, with no keyboard: a command that reads from it gets nothing and goes on. git never stops there to ask for a password.
   * Each line the command writes, to its output or to its error, goes to `onLine` as it comes, with no end of line. A failure is a result, not an exception. The install ends
   * with the command: what it left running in its group is stopped then, and its last lines are waited for 5 seconds at most; what comes after is not given.
   */
  run(folder: string, command: string, onLine: (line: string) => void): Promise<InstallResult>;
}

/** Where the core asks whether the Claude CLI, the `claude` program that runs the sessions, is installed. */
export interface ClaudeCliPort {
  /** Whether the program is there, in the PATH or in a place its installer puts it. It is not run. */
  isFound(): Promise<boolean>;
}
