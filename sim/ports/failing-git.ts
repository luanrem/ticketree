// A GitPort that fails at everything, with the text it is given, for tests of what the extension does when git cannot run.

import type {
  AbortMergeResult,
  AddWorktreeResult,
  AdvanceResult,
  BranchMessagesReading,
  BranchReading,
  CloneFolderReading,
  CommitResult,
  CommittedFileReading,
  ConflictPreviewResult,
  FetchResult,
  FinishMergeResult,
  GitPort,
  IgnoredFilesReading,
  LastFetchReading,
  LocalBranchesReading,
  MergeDefaultResult,
  PrepareBranchResult,
  PullResult,
  PushResult,
  ReferenceReading,
  RemoteBranchesReading,
  RemovalResult,
  SafeBranchDeletion,
  UndoMergeResult,
  UnshallowResult,
  WorktreeGitFoldersReading,
  WorktreeRootReading,
  WorktreeStatus,
} from '../../src/core/ports.ts';

/**
 * A git that answers every folder as git does when it cannot run: no folder is a worktree root, and every reading, fetch, advance, pull, push, merge of the default branch, abort, finish and undo of a merge, commit, reading of the messages of the branch, Unshallow, listing of branches of the clone or of the remote, preparation of a branch of the remote, creation of a worktree, removal of a worktree, deletion of a branch, listing of the ignored files and reading of the folder of the clone fails with `detail`. A folder is no repo for
 * `readReference`, which is how the Reference list goes on without git. Each answer is written with the type of the port, so that the typecheck fails when a type gets a property it
 * does not have, as it did when a copy of this in a test went on with the old one.
 */
export function createFailingGit(detail: string): GitPort {
  const notRoot: WorktreeRootReading = { root: false, problem: detail };
  const branch: BranchReading = { kind: 'failed', detail };
  const reference: ReferenceReading = { kind: 'notARepo' };
  const status: WorktreeStatus = { kind: 'failed', detail };
  const gitFolders: WorktreeGitFoldersReading = { kind: 'failed', detail };
  const committedFile: CommittedFileReading = { kind: 'failed', detail };
  const fetched: FetchResult = { kind: 'failed', detail, output: detail };
  const advanced: AdvanceResult = { kind: 'failed', output: detail };
  const pulled: PullResult = { kind: 'failed', output: detail };
  const pushed: PushResult = { kind: 'failed', output: detail };
  const aborted: AbortMergeResult = { kind: 'failed', output: detail };
  const finished: FinishMergeResult = { kind: 'failed', output: detail };
  const committed: CommitResult = { kind: 'failed', output: detail };
  const messages: BranchMessagesReading = { kind: 'failed', detail };
  const undone: UndoMergeResult = { kind: 'failed', output: detail };
  const merged: MergeDefaultResult = { kind: 'failed', output: detail, merging: false, conflicted: false };
  const unshallowed: UnshallowResult = { kind: 'failed', detail, output: detail };
  const preview: ConflictPreviewResult = { kind: 'failed', detail };
  const lastFetch: LastFetchReading = { kind: 'unreadable', detail };
  const branches: LocalBranchesReading = { kind: 'failed', output: detail };
  const added: AddWorktreeResult = { kind: 'failed', output: detail };
  const remoteBranches: RemoteBranchesReading = { kind: 'failed', output: detail };
  const prepared: PrepareBranchResult = { kind: 'failed', output: detail, addedFetchLine: false };
  const removal: RemovalResult = { kind: 'failed', output: detail };
  const ignored: IgnoredFilesReading = { kind: 'failed', detail };
  const cloneFolder: CloneFolderReading = { kind: 'failed', detail };
  const safeDeletion: SafeBranchDeletion = { kind: 'failed', output: detail };
  return {
    isWorktreeRoot: () => Promise.resolve(notRoot),
    currentBranch: () => Promise.resolve(branch),
    readReference: () => Promise.resolve(reference),
    readWorktreeStatus: () => Promise.resolve(status),
    worktreeGitFolders: () => Promise.resolve(gitFolders),
    readCommittedFile: () => Promise.resolve(committedFile),
    fetch: () => Promise.resolve(fetched),
    advanceReference: () => Promise.resolve(advanced),
    pull: () => Promise.resolve(pulled),
    push: () => Promise.resolve(pushed),
    abortMerge: () => Promise.resolve(aborted),
    finishMerge: () => Promise.resolve(finished),
    commit: () => Promise.resolve(committed),
    readBranchMessages: () => Promise.resolve(messages),
    undoMerge: () => Promise.resolve(undone),
    mergeDefault: () => Promise.resolve(merged),
    unshallow: () => Promise.resolve(unshallowed),
    previewConflicts: () => Promise.resolve(preview),
    readLastFetch: () => Promise.resolve(lastFetch),
    listLocalBranches: () => Promise.resolve(branches),
    addWorktreeOnNewBranch: () => Promise.resolve(added),
    listRemoteBranches: () => Promise.resolve(remoteBranches),
    prepareExistingBranch: () => Promise.resolve(prepared),
    addWorktreeOnExistingBranch: () => Promise.resolve(added),
    removeWorktree: () => Promise.resolve(removal),
    deleteBranch: () => Promise.resolve(removal),
    removeFetchLine: () => Promise.resolve(removal),
    listIgnoredFiles: () => Promise.resolve(ignored),
    readCloneFolder: () => Promise.resolve(cloneFolder),
    removeRegisteredWorktree: () => Promise.resolve(removal),
    deleteBranchIfMerged: () => Promise.resolve(safeDeletion),
  };
}
