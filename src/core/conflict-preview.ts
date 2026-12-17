import type { WorktreeStatus } from './ports.ts';

/**
 * Whether the preview of a conflict is worth asking `git` for: a reading that worked, of a clone that is not shallow, whose default branch is known, that is
 * behind it, has no merge in progress and has no local change. The preview sees only what is committed, so it would say wrong about a worktree with a change; a shallow clone makes it fail
 * (docs/reference/git-commands.md). It holds on a branch and on a detached HEAD. A repo with no access does not change it: the preview is worked out from the last fetch that worked.
 */
export function needsConflictPreview(status: WorktreeStatus): status is Extract<WorktreeStatus, { kind: 'read' }> & { defaultBranch: string; defaultCommit: string } {
  return status.kind === 'read' && !status.shallow && !status.merging && status.defaultBranch !== undefined && status.defaultCommit !== undefined && status.behindDefault > 0 && status.localChanges.length === 0;
}
