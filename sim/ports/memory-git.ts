// A GitPort that lives in memory, for tests of the core and for the simulator.

import type {
  AbortMergeResult,
  AddWorktreeResult,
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
  WorktreeStatus,
} from '../../src/core/ports.ts';
import { conflictedFiles } from '../../src/core/conflicted-file.ts';

import { EXAMPLE_NOW } from './manual-clock.ts';

function normalize(path: string): string {
  return path.replace(/\/+$/, '');
}

/** The commit of a worktree that no one told about, and of its `origin/main`: the same, as a worktree that is level with the default branch. */
const ONE_COMMIT = '0123456789abcdef0123456789abcdef01234567';

/** What `git merge --abort` says in a worktree with no merge in progress, as the sandbox gives it. */
const NO_MERGE_TO_ABORT = 'fatal: There is no merge to abort (MERGE_HEAD missing).';

/** What `git merge` says in a worktree with a merge in progress, as git gives it. */
const MERGE_NOT_CONCLUDED = 'fatal: You have not concluded your merge (MERGE_HEAD exists).';

/** What `git merge` says when a change of the worktree is in the way of the merge, as the sandbox gives it, with the files one per line, as git lists them. */
const localChangesInTheWay = (paths: readonly string[]): string =>
  ['error: Your local changes to the following files would be overwritten by merge:', ...paths.map((path) => `\t${path}`), 'Please commit your changes or stash them before you merge.', 'Aborting'].join('\n');

/** What `git commit --no-edit` says in a worktree with no merge in progress and something staged, which has no message to use, as the sandbox gives it. */
const NO_MESSAGE = 'Aborting commit due to empty commit message.';

/** What `git commit --no-edit` says during a merge with a file still in conflict, as the sandbox gives it; the files in conflict follow, one per line. */
const UNMERGED_FILES = [
  'error: Committing is not possible because you have unmerged files.',
  "hint: Fix them up in the work tree, and then use 'git add/rm <file>'",
  'hint: as appropriate to mark resolution and make a commit.',
  'fatal: Exiting because of an unresolved conflict.',
].join('\n');

/** What git says when `git merge --ff-only` is asked to take a branch that has a commit of its own to a remote branch that has others: nine lines of advice and then the error, as the sandbox gives them. */
const NOT_FAST_FORWARD = [
  "hint: Diverging branches can't be fast-forwarded, you need to either:",
  'hint:',
  'hint: \tgit merge --no-ff',
  'hint:',
  'hint: or:',
  'hint:',
  'hint: \tgit rebase',
  'hint:',
  'hint: Disable this message with "git config advice.diverging false"',
  'fatal: Not possible to fast-forward, aborting.',
].join('\n');

const NOT_A_REPO = 'fatal: not a git repository (or any of the parent directories): .git';

/** What `git branch -d` says of a branch that has commits the branch it is compared with has not, as the sandbox gives it, with the two lines of advice. */
const notFullyMerged = (branch: string): string =>
  [`error: the branch '${branch}' is not fully merged`, `hint: If you are sure you want to delete it, run 'git branch -D ${branch}'`, 'hint: Disable this message with "git config advice.forceDeleteBranch false"'].join('\n');

/** What git 2.47 says when `update-ref` finds the branch on another commit than the one it was given as the old value. */
const branchMoved = (branch: string, at: string, expected: string): string =>
  `fatal: update_ref failed for ref 'refs/heads/${branch}': cannot lock ref 'refs/heads/${branch}': is at ${at} but expected ${expected}`;

/** A git in memory: the port, and what an install in memory does to it, which is not a part of the port. */
export interface MemoryGit extends GitPort {
  /**
   * What an install with Husky does to the worktree in this folder: in a repo with hooks of Husky, the worktree then has the generated folder and `core.hooksPath` = `.husky/_`, as
   * Husky 9 writes it. A worktree of a repo with no hooks, or one the port does not know, does not change.
   */
  installHooks(folder: string): void;
  /**
   * What `git add` of each file in conflict does to the worktree in this folder, once the person resolved them: they are then staged (`M `), and no longer in conflict. A worktree
   * with no file in conflict, or one the port does not know, does not change.
   */
  stageConflicts(folder: string): void;
  /**
   * What a `git merge` that someone runs in a terminal does to the worktree in this folder, for a test: a worktree with no merge in progress then has one, on the same commit, with
   * nothing in conflict, and the rest as it was. A worktree that already has a merge, one that was not read, or one the port does not know, does not change.
   */
  startMerge(folder: string): void;
}

/** The two folders of git of a worktree, as `GitPort.worktreeGitFolders` gives them. */
export type GitFolders = Extract<WorktreeGitFoldersReading, { kind: 'folders' }>;

/**
 * `worktrees` maps the folder of each worktree to what git says about its branch. No other folder is a worktree.
 * `references` maps the folder of each clone to what git says about it. No other folder is a clone. A clone that is a repo is a worktree root too.
 * `statuses` maps the folder of a worktree to what git says about it as a whole; a worktree that is not there is level with everything, in a repo with no hooks of Husky.
 * `folders` maps the folder of a worktree to its folders of git; a worktree that is not there has them in a made-up place outside
 * the workspace, as if its clone lived there, and no other worktree shares the clone.
 * `committed` maps the folder of a worktree to the files of its last commit, by path relative to the repo; a text is given as its UTF-8 bytes.
 * `fetches` maps a folder to the failure that a fetch there gives; a clone or a worktree that is not there is fetched, and nothing changes in
 * what the port reads: it holds data and not a repo, so a test that wants a new commit builds a port with the new data. The Unshallow of the folder fails the same way.
 * `lastFetches` maps the folder of a clone or a worktree to what its folders of git say about its last fetch; one that is not there was fetched at the time the example clock starts at (`EXAMPLE_NOW`), so that the automatic fetch of a window opened with the example data has nothing to do for 15 minutes; a test or a scenario that wants another time says it.
 * `pull` changes what the port says about the worktree afterwards, as the one thing in it that is not data: a worktree behind its remote branch is then level with it, on another commit, with its local changes as they were. A worktree that is behind its remote branch and also has a commit the remote does not have is refused, as git refuses it, with the whole error and no change.
 * `abortMerge` changes what the port says afterwards too: a worktree with a merge in progress then has none, on the same commit, with only the changes that were not staged, which
 * git lets a merge start with; one with no merge is refused, as git refuses it, with no change.
 * `mergeDefault` changes what the port says afterwards too: a worktree whose preview (`previews`) is clean is then level with the default, on a new commit, with one more commit not
 * pushed; one whose preview is in conflict then has a merge in progress, on the same commit, with the files of the preview not merged (`UU`). One with any local change is refused,
 * as git refuses one in the way, and one with a merge in progress, as git refuses it, with no change.
 * `undoMerge` changes what the port says afterwards too: a worktree on the commit of the merge is then on the commit of before, with the changes not committed as they were, behind the
 * default and with the commits not pushed it had before the merge, when the port made it, and else with one commit fewer not pushed; one on another commit is refused, as
 * `update-ref` refuses it, with no change.
 * `finishMerge` changes what the port says afterwards too: a worktree with a merge in progress and no file in conflict then has none, on a new commit level with the default, with one
 * more commit not pushed and only the changes that were not staged; one with a file in conflict, or with no merge, is refused, as git refuses it, with no change.
 * `commit` changes nothing of what the port says: a folder that is a worktree is committed, whatever it has staged, and any other is refused as no repo. `readBranchMessages` gives no message for a
 * folder that is a worktree, as the example tree has no commit of its own to say, and fails for any other as no repo.
 * `unshallow` changes what the port says afterwards too: the Reference and the worktrees of the repo of the folder, which are those whose folders of git share its folder (`<clone>/.git` for
 * a clone), read `shallow` false, with the rest as it was.
 * `previews` maps the folder of a worktree to the preview of a conflict that git gives for it; a worktree that is not there merges clean, as one that has nothing in conflict with the default branch.
 * `listLocalBranches` gives, for a clone, the branch it is on, its default and the branch of each worktree that shares its folder of git (`<clone>/.git`), with the ones the port created.
 * `addWorktreeOnNewBranch` changes what the port says afterwards too: the folder is a worktree of the clone on the new branch, level with the default and `local only`, and the clone has
 * the branch. What it reads of the files of its repo, the hooks of Husky, `core.hooksPath`, the lockfiles and `node_modules`, is what a worktree of the clone the port reads says,
 * with the hooks not installed; with none, its repo has no hooks of Husky and no lockfile. A clone that is not there, a branch the clone already has and a folder that is already a worktree are refused, with the first line git gives, and nothing changes. It
 * holds data and not a disk: a test that reads the Stories again creates the folder on its disk.
 * `removeWorktree` forgets a worktree of the clone, with its branch, as the branches of the port are those of its worktrees; a folder that is no worktree is taken away as the adapter
 * takes away one git did not register, which here is nothing to do. `deleteBranch` refuses the branch of a worktree or of the clone, as git does, and one the clone does not have,
 * which is any other: the port keeps no branch without a worktree, except one that `removeRegisteredWorktree` left.
 * `ignored` maps the folder of a worktree to the files it has that git ignores, by path relative to the worktree, as `listIgnoredFiles` gives them whole; a worktree that is not there has none.
 * `readCloneFolder` gives the folder that holds the folder of git of a worktree, and the clone itself for a clone. `removeRegisteredWorktree` takes away a worktree of the clone, with no
 * fallback: a folder that is no worktree of the clone is refused, as git refuses it, and the branch of the worktree stays in the clone, remembered as merged when the worktree had no commit not pushed
 * and as not merged when it had one. `deleteBranchIfMerged` deletes a branch that stayed and was merged, refuses one that was not merged, and refuses the branch of a worktree or of the
 * clone and one the clone does not have, as git does.
 * `remotes` maps the folder of a clone to the branches of its remote; a clone that is not there has only its default on the remote. `listRemoteBranches` gives them, and fails as the
 * fetch of the folder fails (`fetches`). `prepareExistingBranch` refuses a branch the remote has not, and fails as the fetch does; the port keeps no line of fetch, so it says it
 * added none, and `removeFetchLine` has nothing to take away in a clone it has. `addWorktreeOnExistingBranch` makes the folder a
 * worktree of the clone on the branch, level with its remote branch and with the default, tracking it, with the files of its repo read as for a new branch; it refuses, with the first line git gives, a branch a worktree or the clone is
 * on, a branch neither the clone nor the remote has, and a folder that is already a worktree.
 */
export function createMemoryGit(
  worktrees: Record<string, BranchReading>,
  references: Record<string, ReferenceReading> = {},
  statuses: Record<string, WorktreeStatus> = {},
  folders: Record<string, Omit<GitFolders, 'kind'>> = {},
  committed: Record<string, Record<string, string | Uint8Array>> = {},
  fetches: Record<string, Extract<FetchResult, { kind: 'failed' }>> = {},
  lastFetches: Record<string, LastFetchReading> = {},
  previews: Record<string, ConflictPreviewResult> = {},
  remotes: Record<string, string[]> = {},
  ignored: Record<string, string[]> = {},
): MemoryGit {
  const known = new Map(Object.entries(worktrees).map(([path, branch]) => [normalize(path), branch]));
  const clones = new Map(Object.entries(references).map(([path, reading]) => [normalize(path), reading]));
  const told = new Map(Object.entries(statuses).map(([path, status]) => [normalize(path), status]));
  const placed = new Map(Object.entries(folders).map(([path, where]) => [normalize(path), where]));
  const stored = new Map(Object.entries(committed).map(([path, files]) => [normalize(path), files]));
  const fetchedAt = new Map(Object.entries(lastFetches).map(([path, reading]) => [normalize(path), reading]));
  // What each worktree read before the merge of the default it made, by its folder, so that the undo of that merge takes it back behind the default as it was.
  const beforeMerge = new Map<string, Extract<WorktreeStatus, { kind: 'read' }>>();
  const previewed = new Map(Object.entries(previews).map(([path, result]) => [normalize(path), result]));
  const refused = new Map(Object.entries(fetches).map(([path, failure]) => [normalize(path), failure]));
  const onRemote = new Map(Object.entries(remotes).map(([path, names]) => [normalize(path), names]));
  const ignoredIn = new Map(Object.entries(ignored).map(([path, paths]) => [normalize(path), paths]));
  /** The branches that stayed in a clone when its worktree was taken away, by clone, each with whether git counts it as merged. */
  const kept = new Map<string, Map<string, boolean>>();
  /** The folder of git a clone or a worktree shares with the others of its repo. */
  const commonDirOf = (root: string): string => (clones.has(root) ? `${root}/.git` : (placed.get(root)?.commonDir ?? `/git-of-memory${root}/common`));
  /** The branches of a clone: the one it is on, its default and the one of each worktree of its repo, each once. */
  const branchesOf = (clone: string): string[] => {
    const reading = clones.get(clone);
    const own = reading?.kind === 'repo' ? [...(reading.branch.kind === 'branch' ? [reading.branch.name] : []), ...(reading.defaultBranch === undefined ? [] : [reading.defaultBranch])] : [];
    const ofWorktrees = [...known].filter(([path, branch]) => branch.kind === 'branch' && !clones.has(path) && commonDirOf(path) === `${clone}/.git`).map(([, branch]) => (branch.kind === 'branch' ? branch.name : ''));
    return [...new Set([...own, ...ofWorktrees, ...(kept.get(clone)?.keys() ?? [])])];
  };
  /** The branches of the remote of a clone: the ones given, else its default. */
  const remoteBranchesOf = (clone: string): string[] => {
    const reading = clones.get(clone);
    return onRemote.get(clone) ?? (reading?.kind === 'repo' && reading.defaultBranch !== undefined ? [reading.defaultBranch] : []);
  };
  /** The folder of the clone or of the worktree of its repo that is on the branch, if any: git keeps a branch to one of them. */
  const folderOn = (clone: string, branch: string): string | undefined => {
    const reading = clones.get(clone);
    if (reading?.kind === 'repo' && reading.branch.kind === 'branch' && reading.branch.name === branch) return clone;
    return [...known].find(([path, given]) => given.kind === 'branch' && given.name === branch && !clones.has(path) && commonDirOf(path) === `${clone}/.git`)?.[0];
  };
  /**
   * What a new worktree of the clone reads of the files of its repo, which an install is chosen by: those of the first worktree of the clone it reads, whose hooks of Husky are
   * then not installed in the new one, as the generated folder is not in git; with none, a repo with no hooks of Husky and no lockfile.
   */
  const repoFilesOf = (clone: string): Pick<Extract<WorktreeStatus, { kind: 'read' }>, 'huskyCommitted' | 'huskyGenerated' | 'hooksPath' | 'lockfiles' | 'dependenciesCommitted'> => {
    const sibling = [...told].find(([path, status]) => status.kind === 'read' && !clones.has(path) && commonDirOf(path) === `${clone}/.git`)?.[1];
    if (sibling?.kind !== 'read') return { huskyCommitted: false, huskyGenerated: false, hooksPath: undefined, lockfiles: [], dependenciesCommitted: false };
    return { huskyCommitted: sibling.huskyCommitted, huskyGenerated: false, hooksPath: sibling.hooksPath, lockfiles: sibling.lockfiles, dependenciesCommitted: sibling.dependenciesCommitted };
  };
  /** Makes the folder a worktree of the clone on the branch, with the folders of git of a worktree of the clone and what reading it says. */
  const addWorktree = (clone: string, path: string, branch: string, status: Extract<WorktreeStatus, { kind: 'read' }>): void => {
    known.set(path, { kind: 'branch', name: branch });
    placed.set(path, { gitDir: `${clone}/.git/worktrees/${path.split('/').pop() ?? ''}`, commonDir: `${clone}/.git` });
    told.set(path, status);
  };
  return {
    isWorktreeRoot(path) {
      const root = normalize(path);
      // Of the clones, only one that is no repo is not confirmed: git confirmed one it failed on as a clone first.
      return Promise.resolve({ root: known.has(root) || (clones.get(root) ?? { kind: 'notARepo' }).kind !== 'notARepo' });
    },
    currentBranch: (path) => Promise.resolve(known.get(normalize(path)) ?? { kind: 'failed', detail: NOT_A_REPO }),
    readReference: (path) => Promise.resolve(clones.get(normalize(path)) ?? { kind: 'notARepo' }),
    worktreeGitFolders(path) {
      const root = normalize(path);
      const where = placed.get(root);
      if (where) return Promise.resolve({ kind: 'folders', ...where });
      if (!known.has(root)) return Promise.resolve({ kind: 'failed', detail: NOT_A_REPO });
      return Promise.resolve({ kind: 'folders', gitDir: `/git-of-memory${root}/worktree`, commonDir: `/git-of-memory${root}/common` });
    },
    readCommittedFile(worktree, path): Promise<CommittedFileReading> {
      const root = normalize(worktree);
      if (!known.has(root)) return Promise.resolve({ kind: 'failed', detail: NOT_A_REPO });
      const file = stored.get(root)?.[path];
      // The first line of what git says for a path the last commit does not have.
      if (file === undefined) return Promise.resolve({ kind: 'failed', detail: `fatal: path '${path}' does not exist in 'HEAD'` });
      return Promise.resolve({ kind: 'bytes', bytes: typeof file === 'string' ? new TextEncoder().encode(file) : file });
    },
    fetch(folder): Promise<FetchResult> {
      const root = normalize(folder);
      const failure = refused.get(root);
      if (failure) return Promise.resolve(failure);
      if (!known.has(root) && !clones.has(root)) return Promise.resolve({ kind: 'failed', detail: NOT_A_REPO, output: NOT_A_REPO });
      return Promise.resolve({ kind: 'fetched' });
    },
    unshallow(folder): Promise<UnshallowResult> {
      const root = normalize(folder);
      const failure = refused.get(root);
      if (failure) return Promise.resolve(failure);
      if (!known.has(root) && !clones.has(root)) return Promise.resolve({ kind: 'failed', detail: NOT_A_REPO, output: NOT_A_REPO });
      const repo = commonDirOf(root);
      for (const [path, reading] of clones) if (reading.kind === 'repo' && commonDirOf(path) === repo) clones.set(path, { ...reading, shallow: false });
      for (const [path, status] of told) if (status.kind === 'read' && commonDirOf(path) === repo) told.set(path, { ...status, shallow: false });
      return Promise.resolve({ kind: 'unshallowed' });
    },
    readLastFetch(folder) {
      const root = normalize(folder);
      if (!known.has(root) && !clones.has(root)) return Promise.resolve({ kind: 'unreadable', detail: NOT_A_REPO });
      return Promise.resolve(fetchedAt.get(root) ?? { kind: 'fetched', time: EXAMPLE_NOW });
    },
    // The answer is the one given for the worktree, whichever pair of commits is asked: the example worktrees have one preview each.
    previewConflicts(folder): Promise<ConflictPreviewResult> {
      const root = normalize(folder);
      if (!known.has(root)) return Promise.resolve({ kind: 'failed', detail: NOT_A_REPO });
      return Promise.resolve(previewed.get(root) ?? { kind: 'clean' });
    },
    advanceReference: (folder) => Promise.resolve(clones.has(normalize(folder)) ? { kind: 'advanced' } : { kind: 'failed', output: NOT_A_REPO }),
    pull(folder): Promise<PullResult> {
      const root = normalize(folder);
      const branch = known.get(root);
      if (branch === undefined) return Promise.resolve({ kind: 'failed', output: NOT_A_REPO });
      if (branch.kind === 'detachedHead') return Promise.resolve({ kind: 'failed', output: 'detached HEAD' });
      if (branch.kind === 'failed') return Promise.resolve({ kind: 'failed', output: branch.detail });
      const status = told.get(root);
      if (status?.kind === 'read' && status.behindRemote > 0) {
        if (status.unpushed > 0) return Promise.resolve({ kind: 'failed', output: NOT_FAST_FORWARD });
        // The new commit is made up from the old one by changing its first digit, which is what makes it another commit and nothing else.
        told.set(root, { ...status, behindRemote: 0, commit: (status.commit.startsWith('f') ? '0' : 'f') + status.commit.slice(1) });
      }
      return Promise.resolve({ kind: 'pulled' });
    },
    push(folder): Promise<PushResult> {
      const root = normalize(folder);
      if (!known.has(root)) return Promise.resolve({ kind: 'failed', output: NOT_A_REPO });
      // What the remote has now is what the worktree has: the branch is on it, with every commit. Nothing else of the reading changes, and the branch is not told by the call, as the port holds data.
      const status = told.get(root);
      if (status?.kind === 'read') told.set(root, { ...status, unpushed: 0, localOnly: false });
      return Promise.resolve({ kind: 'done' });
    },
    mergeDefault(folder): Promise<MergeDefaultResult> {
      const root = normalize(folder);
      if (!known.has(root)) return Promise.resolve({ kind: 'failed', output: NOT_A_REPO, merging: false, conflicted: false });
      const status = told.get(root);
      if (status?.kind === 'read' && status.merging) return Promise.resolve({ kind: 'failed', output: MERGE_NOT_CONCLUDED, merging: true, conflicted: conflictedFiles(status.localChanges).length > 0 });
      if (status?.kind === 'read' && status.localChanges.length > 0) {
        return Promise.resolve({ kind: 'failed', output: localChangesInTheWay(status.localChanges.map(({ path }) => path)), merging: false, conflicted: false });
      }
      const preview = previewed.get(root);
      if (status?.kind === 'read' && preview?.kind === 'conflict') {
        // The merge stops with the files of the preview not merged, and nothing else, as the example of ACME-201 has nothing else main brings in conflict.
        beforeMerge.set(root, status);
        told.set(root, { ...status, merging: true, localChanges: preview.files.map((path) => ({ path, oldPath: undefined, code: 'UU' })) });
        return Promise.resolve({ kind: 'failed', output: '', merging: true, conflicted: true });
      }
      // The commit of the merge has the default as a parent: the worktree is level with it, with the commit not pushed yet. It is made up from the old one by changing its first
      // digit, as in the Pull.
      if (status?.kind === 'read') {
        beforeMerge.set(root, status);
        told.set(root, { ...status, commit: (status.commit.startsWith('f') ? '0' : 'f') + status.commit.slice(1), behindDefault: 0, unpushed: status.unpushed + 1 });
      }
      return Promise.resolve({ kind: 'merged' });
    },
    undoMerge(folder, point): Promise<UndoMergeResult> {
      const root = normalize(folder);
      if (!known.has(root)) return Promise.resolve({ kind: 'failed', output: NOT_A_REPO });
      const status = told.get(root);
      // A worktree with no status given is level with everything on its one commit.
      if (status?.kind !== 'read' || status.commit !== point.merge) return Promise.resolve({ kind: 'failed', output: branchMoved(point.branch, status?.kind === 'read' ? status.commit : ONE_COMMIT, point.merge) });
      // The changes not committed stay as they are, as none is in a file the merge touched: the port holds data and does not know which files those are.
      const before = beforeMerge.get(root);
      told.set(root, { ...status, commit: point.before, behindDefault: before?.behindDefault ?? status.behindDefault, unpushed: before?.unpushed ?? status.unpushed - 1 });
      return Promise.resolve({ kind: 'undone' });
    },
    abortMerge(folder): Promise<AbortMergeResult> {
      const root = normalize(folder);
      if (!known.has(root)) return Promise.resolve({ kind: 'failed', output: NOT_A_REPO });
      const status = told.get(root);
      if (status?.kind !== 'read' || !status.merging) return Promise.resolve({ kind: 'failed', output: NO_MERGE_TO_ABORT });
      // git lets a merge start only with nothing staged, so what is staged or in conflict is the merge's and goes, and a change that is only in the files of the worktree stays.
      const before = status.localChanges.filter(({ code }) => code.startsWith(' ') || code === '??');
      told.set(root, { ...status, merging: false, localChanges: before });
      return Promise.resolve({ kind: 'aborted' });
    },
    finishMerge(folder): Promise<FinishMergeResult> {
      const root = normalize(folder);
      if (!known.has(root)) return Promise.resolve({ kind: 'failed', output: NOT_A_REPO });
      const status = told.get(root);
      if (status?.kind !== 'read' || !status.merging) return Promise.resolve({ kind: 'failed', output: NO_MESSAGE });
      const conflicts = conflictedFiles(status.localChanges);
      if (conflicts.length > 0) return Promise.resolve({ kind: 'failed', output: [UNMERGED_FILES, ...conflicts.map(({ path }) => `U\t${path}`)].join('\n') });
      // What is staged goes into the commit of the merge, which has the default as a parent: the worktree is level with it, with the commit not pushed yet. The new commit is made
      // up from the old one by changing its first digit, as in the Pull.
      // A file staged and then changed again (`MM`, `AM`) keeps the part that was not staged (` M`).
      const left = status.localChanges.flatMap((change) => (change.code === '??' ? [change] : change.code.charAt(1) === ' ' ? [] : [{ ...change, code: ` ${change.code.charAt(1)}` }]));
      const commit = (status.commit.startsWith('f') ? '0' : 'f') + status.commit.slice(1);
      told.set(root, { ...status, merging: false, localChanges: left, commit, behindDefault: 0, unpushed: status.unpushed + 1 });
      return Promise.resolve({ kind: 'finished' });
    },
    commit(folder): Promise<CommitResult> {
      // The one thing that has no effect on what the port says: the example tree keeps the files staged, as a scenario has to show a worktree with something to commit. A test that wants the
      // commit to change the reading builds a port that does it.
      if (!known.has(normalize(folder))) return Promise.resolve({ kind: 'failed', output: NOT_A_REPO });
      return Promise.resolve({ kind: 'committed' });
    },
    readBranchMessages(folder): Promise<BranchMessagesReading> {
      if (!known.has(normalize(folder))) return Promise.resolve({ kind: 'failed', detail: NOT_A_REPO });
      return Promise.resolve({ kind: 'messages', messages: [] });
    },
    listLocalBranches(clone): Promise<LocalBranchesReading> {
      const root = normalize(clone);
      if (!clones.has(root)) return Promise.resolve({ kind: 'failed', output: NOT_A_REPO });
      return Promise.resolve({ kind: 'branches', names: branchesOf(root) });
    },
    addWorktreeOnNewBranch(clone, folder, branch, defaultBranch): Promise<AddWorktreeResult> {
      const root = normalize(clone);
      const path = normalize(folder);
      const reading = clones.get(root);
      if (reading?.kind !== 'repo') return Promise.resolve({ kind: 'failed', output: NOT_A_REPO });
      if (branchesOf(root).includes(branch)) return Promise.resolve({ kind: 'failed', output: `fatal: a branch named '${branch}' already exists` });
      if (known.has(path)) return Promise.resolve({ kind: 'failed', output: `fatal: '${path}' already exists` });
      addWorktree(root, path, branch, {
        kind: 'read',
        branch: { kind: 'branch', name: branch },
        defaultBranch,
        commit: ONE_COMMIT,
        defaultCommit: ONE_COMMIT,
        behindDefault: 0,
        behindRemote: 0,
        unpushed: 0,
        localOnly: true,
        localChanges: [],
        shallow: reading.shallow,
        merging: false,
        ...repoFilesOf(root),
      });
      return Promise.resolve({ kind: 'added' });
    },
    listRemoteBranches(clone): Promise<RemoteBranchesReading> {
      const root = normalize(clone);
      const failure = refused.get(root);
      if (failure) return Promise.resolve({ kind: 'failed', output: failure.output });
      if (!clones.has(root)) return Promise.resolve({ kind: 'failed', output: NOT_A_REPO });
      return Promise.resolve({ kind: 'branches', names: remoteBranchesOf(root) });
    },
    prepareExistingBranch(clone, branch): Promise<PrepareBranchResult> {
      const root = normalize(clone);
      const failure = refused.get(root);
      if (failure) return Promise.resolve({ kind: 'failed', output: failure.output, addedFetchLine: false });
      if (!clones.has(root)) return Promise.resolve({ kind: 'failed', output: NOT_A_REPO, addedFetchLine: false });
      if (!remoteBranchesOf(root).includes(branch)) return Promise.resolve({ kind: 'failed', output: `fatal: couldn't find remote ref ${branch}`, addedFetchLine: false });
      return Promise.resolve({ kind: 'prepared', addedFetchLine: false });
    },
    addWorktreeOnExistingBranch(clone, folder, branch): Promise<AddWorktreeResult> {
      const root = normalize(clone);
      const path = normalize(folder);
      const reading = clones.get(root);
      if (reading?.kind !== 'repo') return Promise.resolve({ kind: 'failed', output: NOT_A_REPO });
      const on = folderOn(root, branch);
      if (on !== undefined) return Promise.resolve({ kind: 'failed', output: `fatal: '${branch}' is already used by worktree at '${on}'` });
      if (!branchesOf(root).includes(branch) && !remoteBranchesOf(root).includes(branch)) return Promise.resolve({ kind: 'failed', output: `fatal: invalid reference: ${branch}` });
      if (known.has(path)) return Promise.resolve({ kind: 'failed', output: `fatal: '${path}' already exists` });
      addWorktree(root, path, branch, {
        kind: 'read',
        branch: { kind: 'branch', name: branch },
        defaultBranch: reading.defaultBranch,
        commit: ONE_COMMIT,
        defaultCommit: ONE_COMMIT,
        behindDefault: 0,
        behindRemote: 0,
        unpushed: 0,
        localOnly: false,
        localChanges: [],
        shallow: reading.shallow,
        merging: false,
        ...repoFilesOf(root),
      });
      return Promise.resolve({ kind: 'added' });
    },
    removeWorktree(clone, folder): Promise<RemovalResult> {
      const root = normalize(clone);
      const path = normalize(folder);
      if (!clones.has(root)) return Promise.resolve({ kind: 'failed', output: NOT_A_REPO });
      if (known.has(path) && commonDirOf(path) !== `${root}/.git`) return Promise.resolve({ kind: 'failed', output: `fatal: '${path}' is not a working tree` });
      for (const map of [known, placed, told]) map.delete(path);
      return Promise.resolve({ kind: 'removed' });
    },
    listIgnoredFiles(worktree): Promise<IgnoredFilesReading> {
      const root = normalize(worktree);
      if (!known.has(root)) return Promise.resolve({ kind: 'failed', detail: NOT_A_REPO });
      return Promise.resolve({ kind: 'files', paths: ignoredIn.get(root) ?? [] });
    },
    readCloneFolder(worktree): Promise<CloneFolderReading> {
      const root = normalize(worktree);
      if (clones.get(root)?.kind === 'repo') return Promise.resolve({ kind: 'clone', folder: root });
      if (!known.has(root)) return Promise.resolve({ kind: 'failed', detail: NOT_A_REPO });
      return Promise.resolve({ kind: 'clone', folder: commonDirOf(root).replace(/\/[^/]*$/, '') });
    },
    removeRegisteredWorktree(clone, folder): Promise<RemovalResult> {
      const root = normalize(clone);
      const path = normalize(folder);
      if (!clones.has(root)) return Promise.resolve({ kind: 'failed', output: NOT_A_REPO });
      if (!known.has(path) || commonDirOf(path) !== `${root}/.git`) return Promise.resolve({ kind: 'failed', output: `fatal: '${path}' is not a working tree` });
      const branch = known.get(path);
      const status = told.get(path);
      // git compares the branch with the remote branch it tracks: with a commit that no remote branch has, it is not merged.
      if (branch?.kind === 'branch') {
        const stayed = kept.get(root) ?? new Map<string, boolean>();
        kept.set(root, stayed.set(branch.name, !(status?.kind === 'read' && status.unpushed > 0)));
      }
      for (const map of [known, placed, told]) map.delete(path);
      return Promise.resolve({ kind: 'removed' });
    },
    deleteBranchIfMerged(clone, branch): Promise<SafeBranchDeletion> {
      const root = normalize(clone);
      if (!clones.has(root)) return Promise.resolve({ kind: 'failed', output: NOT_A_REPO });
      const on = folderOn(root, branch);
      if (on !== undefined) return Promise.resolve({ kind: 'failed', output: `error: cannot delete branch '${branch}' used by worktree at '${on}'` });
      const merged = kept.get(root)?.get(branch);
      if (merged === undefined) return Promise.resolve({ kind: 'failed', output: `error: branch '${branch}' not found` });
      if (!merged) return Promise.resolve({ kind: 'notMerged', output: notFullyMerged(branch) });
      kept.get(root)?.delete(branch);
      return Promise.resolve({ kind: 'deleted' });
    },
    removeFetchLine(clone): Promise<RemovalResult> {
      return Promise.resolve(clones.has(normalize(clone)) ? { kind: 'removed' } : { kind: 'failed', output: NOT_A_REPO });
    },
    deleteBranch(clone, branch): Promise<RemovalResult> {
      const root = normalize(clone);
      if (!clones.has(root)) return Promise.resolve({ kind: 'failed', output: NOT_A_REPO });
      const on = folderOn(root, branch);
      if (on !== undefined) return Promise.resolve({ kind: 'failed', output: `error: cannot delete branch '${branch}' used by worktree at '${on}'` });
      return Promise.resolve({ kind: 'failed', output: `error: branch '${branch}' not found` });
    },
    installHooks(folder) {
      const root = normalize(folder);
      const status = told.get(root);
      if (status?.kind === 'read' && status.huskyCommitted) told.set(root, { ...status, huskyGenerated: true, hooksPath: '.husky/_' });
    },
    stageConflicts(folder) {
      const root = normalize(folder);
      const status = told.get(root);
      if (status?.kind === 'read') told.set(root, { ...status, localChanges: status.localChanges.map((change) => (conflictedFiles([change]).length > 0 ? { ...change, code: 'M ' } : change)) });
    },
    startMerge(folder) {
      const root = normalize(folder);
      const status = told.get(root);
      if (status?.kind === 'read' && !status.merging) told.set(root, { ...status, merging: true });
    },
    readWorktreeStatus(path) {
      const given = told.get(normalize(path));
      if (given) return Promise.resolve(given);
      const branch = known.get(normalize(path));
      if (branch === undefined) return Promise.resolve({ kind: 'failed', detail: NOT_A_REPO });
      // A worktree whose branch git cannot read is one that git cannot read at all.
      if (branch.kind === 'failed') return Promise.resolve({ kind: 'failed', detail: branch.detail });
      return Promise.resolve({ kind: 'read', branch, defaultBranch: 'main', commit: ONE_COMMIT, defaultCommit: ONE_COMMIT, behindDefault: 0, behindRemote: 0, unpushed: 0, localOnly: false, localChanges: [], shallow: false, merging: false, huskyCommitted: false, huskyGenerated: false, hooksPath: undefined, lockfiles: [], dependenciesCommitted: false });
    },
  };
}
