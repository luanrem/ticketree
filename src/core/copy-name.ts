import type { Subtask, Worktree } from './stories.ts';

/**
 * The name of a worktree on the screen, which the tab, the titles of the comparisons and the copy of the `Where am I` view use: `{shortKey}` for the primary
 * worktree and `{shortKey}/{repo}` for an extra (DESIGN.md C7). The copy left alone in a Sub-task is its primary, so it has the short key alone.
 */
export function copyNameOf(subtask: Pick<Subtask, 'key' | 'worktree'>, worktree: Worktree): string {
  return worktree.path === subtask.worktree?.path ? subtask.key.shortKey : `${subtask.key.shortKey}/${worktree.name}`;
}
