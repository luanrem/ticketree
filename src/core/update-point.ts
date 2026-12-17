import { isObject } from './is-object.ts';

/** Where the workspaceState keeps the Update point of each worktree, by the path of its folder: what the Undo update takes the branch back to, also after the window is opened again. */
export const UPDATE_POINTS_KEY = 'ticketree.updatePoints';

/**
 * The Update point of a worktree (`GLOSSARY.md`): its branch and the commit it was on before an Update, kept before the merge runs, and the commit of the merge, kept once the
 * Update, or the Finish of its merge, is over. The Undo update takes the branch from `merge` back to `before`.
 */
export interface UpdatePoint {
  branch: string;
  before: string;
  /** Undefined while the merge has not made its commit: it stopped in conflict, and waits for the Finish. */
  merge: string | undefined;
}

/** The Update points, by the path of the folder of their worktree. */
export type UpdatePoints = ReadonlyMap<string, UpdatePoint>;

function pointOf(value: unknown): UpdatePoint | undefined {
  if (!isObject(value) || typeof value.branch !== 'string' || typeof value.before !== 'string') return undefined;
  if (value.merge !== undefined && typeof value.merge !== 'string') return undefined;
  return { branch: value.branch, before: value.before, merge: value.merge };
}

/** The Update points in what the workspaceState keeps under `UPDATE_POINTS_KEY`, whatever it is: an entry that is not a point is left out, and anything else is none. */
export function updatePointsOf(stored: unknown): UpdatePoints {
  if (!isObject(stored)) return new Map();
  return new Map(Object.entries(stored).flatMap(([worktree, value]) => {
    const point = pointOf(value);
    return point === undefined ? [] : [[worktree, point] as const];
  }));
}

/**
 * What to keep under `UPDATE_POINTS_KEY` instead of `stored`: the points it has, with the point of `worktree` put in, changed, or taken out when `point` is undefined. Undefined, for
 * the key to go, when no point is left.
 */
export function withUpdatePoint(stored: unknown, worktree: string, point: UpdatePoint | undefined): Record<string, { branch: string; before: string; merge?: string }> | undefined {
  const points = new Map(updatePointsOf(stored));
  if (point === undefined) points.delete(worktree);
  else points.set(worktree, point);
  if (points.size === 0) return undefined;
  // A point with no commit of the merge is kept with no field for it: the workspaceState keeps JSON, which has no undefined.
  return Object.fromEntries([...points].map(([path, { branch, before, merge }]) => [path, merge === undefined ? { branch, before } : { branch, before, merge }]));
}
