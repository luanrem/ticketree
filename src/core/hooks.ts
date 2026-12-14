import type { WorktreeStatus } from './ports.ts';

/** What a reading of a worktree says about its commit hooks. */
export type HookFacts = Pick<Extract<WorktreeStatus, { kind: 'read' }>, 'huskyCommitted' | 'huskyGenerated' | 'hooksPath'>;

/** The folders of Husky that git may run the hooks from: `.husky/_` for Husky 9, `.husky` for Husky 5 to 8. */
const HUSKY_FOLDERS = ['.husky/_', '.husky'];

const withoutSlash = (path: string): string => path.replace(/\/+$/, '');

/**
 * Whether the commit hooks of the repo are missing in the worktree in this folder: the repo has hooks of Husky, and they are not installed, which takes both the folder that Husky
 * generates and a `core.hooksPath` that points git to `.husky/_` or `.husky` of this worktree. git runs the hooks from the root of the worktree, so a relative path counts from there;
 * an absolute one counts when it is the path of one of those folders. Any other path, or none, leaves the hooks of `.husky` out of what git runs.
 */
export function hooksMissing(facts: HookFacts, worktree: string): boolean {
  if (!facts.huskyCommitted) return false;
  if (!facts.huskyGenerated || facts.hooksPath === undefined) return true;
  const root = withoutSlash(worktree);
  const path = withoutSlash(facts.hooksPath);
  return !HUSKY_FOLDERS.some((folder) => path === folder || path === `${root}/${folder}`);
}
