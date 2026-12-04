import type { ConflictPreview, ConflictPreviewResult } from './ports.ts';

/** The two commits a preview of a conflict is a preview of: the one the worktree is on and the one of `origin/<default>`. */
export interface CommitPair {
  commit: string;
  defaultCommit: string;
}

/** What the window remembers of the previews it calculated, by the pair of commits. It lives in memory and nothing is written: a new window remembers nothing. */
export interface RememberedPreviews {
  /**
   * The preview of this pair of commits: the one remembered, with no call to `calculate`, or else the one that `calculate` gives, which is remembered if it is a
   * preview. A failure is given back and not remembered, so that the next call for the pair calculates again.
   */
  of(pair: CommitPair, calculate: () => Promise<ConflictPreviewResult>): Promise<ConflictPreviewResult>;
}

/**
 * The preview of merging a commit into another depends on the two and on nothing else, so it holds for as long as neither moves, whichever worktree asks. A new commit in
 * the branch, or a fetch that moves `origin/<default>`, makes a new pair. The calculation can need the network in a clone that fetches files on demand, which is
 * why it is not made again for a pair that has been worked out.
 */
export function createRememberedPreviews(): RememberedPreviews {
  const remembered = new Map<string, ConflictPreview>();
  return {
    async of({ commit, defaultCommit }, calculate) {
      // A commit is hexadecimal, so a space cannot be part of one and the two never run together into another pair.
      const key = `${commit} ${defaultCommit}`;
      const known = remembered.get(key);
      if (known) return known;
      const result = await calculate();
      if (result.kind !== 'failed') remembered.set(key, result);
      return result;
    },
  };
}
