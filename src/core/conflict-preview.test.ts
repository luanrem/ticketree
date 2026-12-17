import { describe, expect, it } from 'vitest';
import { changedFiles } from '../../sim/ports/changed-files.ts';
import { needsConflictPreview } from './conflict-preview.ts';
import type { WorktreeStatus } from './ports.ts';

type Read = Extract<WorktreeStatus, { kind: 'read' }>;

/** A clean worktree on a branch, 5 commits behind main. */
function behind(changes: Partial<Read> = {}): WorktreeStatus {
  return {
    kind: 'read',
    branch: { kind: 'branch', name: 'ACME-201-invoice-filters' },
    defaultBranch: 'main',
    commit: '5e1a9c3b7d2f4a6c8e0b1d3f5a7c9e2b4d6f8a01',
    defaultCommit: '6f2b0d4c8e3a5b7d9f1c2e4a6b8d0f3c5e7a9b12',
    behindDefault: 5,
    behindRemote: 0,
    unpushed: 2,
    localOnly: false,
    localChanges: [],
    shallow: false,
    merging: false,
    huskyCommitted: false,
    huskyGenerated: false,
    hooksPath: undefined,
    lockfiles: [],
    dependenciesCommitted: false,
    ...changes,
  };
}

describe('when a worktree asks for the preview of a conflict', () => {
  it('asks for a clean worktree that is behind the default branch', () => {
    expect(needsConflictPreview(behind())).toBe(true);
  });

  it('asks for a clean worktree on a detached HEAD that is behind the default branch', () => {
    expect(needsConflictPreview(behind({ branch: { kind: 'detachedHead' } }))).toBe(true);
  });

  it.each([
    ["one staged file", { localChanges: [{ path: 'src/late-fee.ts', oldPath: undefined, code: 'M ' }] }],
    ['one changed file that is not staged', { localChanges: [{ path: 'src/late-fee.ts', oldPath: undefined, code: ' M' }] }],
    ['one new file that git does not follow', { localChanges: [{ path: 'notes.txt', oldPath: undefined, code: '??' }] }],
    ['two files with local changes', { localChanges: changedFiles(2) }],
  ])('does not ask for a worktree with %s, because the preview sees only what is committed', (_name, changes) => {
    expect(needsConflictPreview(behind(changes))).toBe(false);
  });

  it('does not ask for a worktree of a shallow clone, where the preview fails', () => {
    expect(needsConflictPreview(behind({ shallow: true }))).toBe(false);
  });

  it('does not ask for a worktree with a merge in progress, whose line shows the merge and not the preview', () => {
    expect(needsConflictPreview(behind({ merging: true }))).toBe(false);
  });

  it('does not ask for a worktree that is not behind the default branch', () => {
    expect(needsConflictPreview(behind({ behindDefault: 0 }))).toBe(false);
  });

  it('does not ask for a worktree whose default branch is unknown', () => {
    expect(needsConflictPreview(behind({ defaultBranch: undefined, defaultCommit: undefined, behindDefault: 0 }))).toBe(false);
  });

  it('does not ask for a reading that failed', () => {
    expect(needsConflictPreview({ kind: 'failed', detail: 'fatal: not a git repository' })).toBe(false);
  });
});
