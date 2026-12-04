import { needsConflictPreview } from './conflict-preview.ts';
import { firstLineOf } from './first-line.ts';
import type { ConflictPreview, GitPort, WorktreeStatus } from './ports.ts';
import type { RememberedPreviews } from './remembered-previews.ts';

/** What was read of a worktree: what `git` says about it and, when it was worth asking, what merging the default branch would do. The two come from one reading. */
export interface WorktreeState {
  status: WorktreeStatus;
  /** Undefined when the worktree needs none (`needsConflictPreview`), and when the calculation failed. */
  preview: ConflictPreview | undefined;
}

/** A reading of a worktree, with the failure of the calculation of the preview, if there was one, for whoever keeps the output channel. */
export interface WorktreeStateReading {
  state: WorktreeState;
  /** The first line of the error of the calculation of the preview; undefined when it did not fail, or was not asked. */
  previewFailure: string | undefined;
}

/**
 * Reads the worktree in this folder and, when the preview of a conflict is worth having for what was read, gets it before giving anything back, so that the
 * line of the worktree changes once and with everything. The preview is the one remembered for the commit of the worktree and the one of the default branch, and `git` is
 * asked for it only when the pair is new: the calculation can need the network, so it is not made again for nothing. It is asked with the two commits that were read, the same that
 * name what is remembered, and the worktree is not read again after: a commit or a fetch in between makes a new pair for the next reading, and leaves this one with its own. A failure of the calculation leaves the preview out and is told apart, and the status stays as it was read.
 * Nothing here throws: a `git` that throws is a failure, of the reading or of the calculation.
 */
export async function readWorktreeState(git: GitPort, path: string, previews: RememberedPreviews): Promise<WorktreeStateReading> {
  let status: WorktreeStatus;
  try {
    status = await git.readWorktreeStatus(path);
  } catch (error) {
    return { state: { status: { kind: 'failed', detail: firstLineOf(error) }, preview: undefined }, previewFailure: undefined };
  }
  if (!needsConflictPreview(status)) return { state: { status, preview: undefined }, previewFailure: undefined };
  const { commit, defaultCommit } = status;
  const pair = { commit, defaultCommit };
  const result = await previews.of(pair, () => git.previewConflicts(path, pair).catch((error: unknown) => ({ kind: 'failed' as const, detail: firstLineOf(error) })));
  if (result.kind === 'failed') return { state: { status, preview: undefined }, previewFailure: result.detail };
  return { state: { status, preview: result }, previewFailure: undefined };
}
