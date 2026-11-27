import type { StoriesSettings } from './settings.ts';

/**
 * The glob, relative to the workspace root, of what the Stories tree reads: the Stories and Other folders, the Sub-task
 * folders, the issue files, the folders inside a Sub-task with the `.git` entry of each, and the plan tickets.
 *
 * It stops there on purpose. What is inside a worktree is not read by the tree, and a saved code file must not read it again.
 * The `.git` entry is in because it is the last thing git writes when it creates a worktree, and the tree asks git
 * whether a folder is one. A branch switch writes only inside the worktree, so it shows at the next focus of the window.
 */
export function storiesWatchPattern(settings: Pick<StoriesSettings, 'storiesFolder' | 'planFolder'>): string {
  const levels = ['*', '*/*', '*/*/*', '*/*/*/.git', `*/*/${settings.planFolder}/*`];
  return `${settings.storiesFolder}/{${levels.join(',')}}`;
}
