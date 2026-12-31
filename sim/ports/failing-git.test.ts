import { describe, expect, it } from 'vitest';
import { createFailingGit } from './failing-git.ts';

describe('a git that fails at everything', () => {
  const git = createFailingGit('some detail');
  const pair = { commit: 'a'.repeat(40), defaultCommit: 'b'.repeat(40) };

  it('says the folder is no worktree root, and why', async () => {
    expect(await git.isWorktreeRoot('/a')).toEqual({ root: false, problem: 'some detail' });
  });

  it('fails every reading with the detail it was given', async () => {
    expect(await git.currentBranch('/a')).toEqual({ kind: 'failed', detail: 'some detail' });
    expect(await git.readWorktreeStatus('/a')).toEqual({ kind: 'failed', detail: 'some detail' });
    expect(await git.worktreeGitFolders('/a')).toEqual({ kind: 'failed', detail: 'some detail' });
    expect(await git.readCommittedFile('/a', 'package.json')).toEqual({ kind: 'failed', detail: 'some detail' });
    expect(await git.previewConflicts('/a', pair)).toEqual({ kind: 'failed', detail: 'some detail' });
  });

  it('fails the fetch with the detail, and the detail as the whole output', async () => {
    expect(await git.fetch('/a')).toEqual({ kind: 'failed', detail: 'some detail', output: 'some detail' });
  });

  it('fails the Unshallow with the detail, and the detail as the whole output', async () => {
    expect(await git.unshallow('/a')).toEqual({ kind: 'failed', detail: 'some detail', output: 'some detail' });
  });

  it('fails the Update with the detail as the whole output, with no merge left in progress', async () => {
    expect(await git.mergeDefault('/a', 'main')).toEqual({ kind: 'failed', output: 'some detail', merging: false, conflicted: false });
  });

  it('fails the advance, the pull, the abort, the finish and the undo of a merge with the detail as the whole output', async () => {
    expect(await git.advanceReference('/a', 'main')).toEqual({ kind: 'failed', output: 'some detail' });
    expect(await git.pull('/a')).toEqual({ kind: 'failed', output: 'some detail' });
    expect(await git.abortMerge('/a')).toEqual({ kind: 'failed', output: 'some detail' });
    expect(await git.finishMerge('/a')).toEqual({ kind: 'failed', output: 'some detail' });
    expect(await git.undoMerge('/a', { branch: 'ACME-1-x', before: 'a1', merge: 'b2' })).toEqual({ kind: 'failed', output: 'some detail' });
  });

  it('fails the push with the detail as the whole output', async () => {
    expect(await git.push('/a', 'ACME-1-x')).toEqual({ kind: 'failed', output: 'some detail' });
  });

  it('fails the commit with the detail as the whole output', async () => {
    expect(await git.commit('/a', 'ACME-1: x')).toEqual({ kind: 'failed', output: 'some detail' });
  });

  it('fails the reading of the messages of the branch with the detail', async () => {
    expect(await git.readBranchMessages('/a', 'main')).toEqual({ kind: 'failed', detail: 'some detail' });
    expect(await git.readBranchMessages('/a', undefined)).toEqual({ kind: 'failed', detail: 'some detail' });
  });

  it('fails the listing of the branches of a clone and the creation of a worktree with the detail as the whole output', async () => {
    expect(await git.listLocalBranches('/a')).toEqual({ kind: 'failed', output: 'some detail' });
    expect(await git.addWorktreeOnNewBranch('/a', '/b/a', 'ACME-1-x', 'main')).toEqual({ kind: 'failed', output: 'some detail' });
    expect(await git.listRemoteBranches('/a')).toEqual({ kind: 'failed', output: 'some detail' });
    expect(await git.prepareExistingBranch('/a', 'ACME-1-x')).toEqual({ kind: 'failed', output: 'some detail', addedFetchLine: false });
    expect(await git.removeFetchLine('/a', 'ACME-1-x')).toEqual({ kind: 'failed', output: 'some detail' });
    expect(await git.addWorktreeOnExistingBranch('/a', '/b/a', 'ACME-1-x')).toEqual({ kind: 'failed', output: 'some detail' });
    expect(await git.removeWorktree('/a', '/b/a')).toEqual({ kind: 'failed', output: 'some detail' });
    expect(await git.deleteBranch('/a', 'ACME-1-x')).toEqual({ kind: 'failed', output: 'some detail' });
  });

  it('fails the listing of the ignored files and the folder of the clone with the detail, and the removal without a fallback and the safe deletion of a branch with the detail as the whole output', async () => {
    expect(await git.listIgnoredFiles('/a')).toEqual({ kind: 'failed', detail: 'some detail' });
    expect(await git.readCloneFolder('/a')).toEqual({ kind: 'failed', detail: 'some detail' });
    expect(await git.removeRegisteredWorktree('/a', '/b/a')).toEqual({ kind: 'failed', output: 'some detail' });
    expect(await git.deleteBranchIfMerged('/a', 'ACME-1-x')).toEqual({ kind: 'failed', output: 'some detail' });
  });

  it('cannot read when the last fetch was', async () => {
    expect(await git.readLastFetch('/a')).toEqual({ kind: 'unreadable', detail: 'some detail' });
  });

  it('says a folder is no repo, not that it failed', async () => {
    expect(await git.readReference('/a')).toEqual({ kind: 'notARepo' });
  });

  it('answers the same for any folder', async () => {
    expect(await git.currentBranch('/nowhere/at/all')).toEqual(await git.currentBranch('/a'));
  });
});
