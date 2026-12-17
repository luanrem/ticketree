import type * as vscode from 'vscode';
import { firstLineOfFailure } from '../core/first-line.ts';
import { updatePointStoringFailureLine } from '../core/output-lines.ts';
import { UPDATE_POINTS_KEY, updatePointsOf, withUpdatePoint, type UpdatePoint, type UpdatePoints } from '../core/update-point.ts';

/** The Update points of the worktrees, which the workspaceState keeps, so that the Undo update is still on its row after the window is opened again. */
export interface UpdatePointStore {
  /** What the workspaceState has now: a point that it refused to keep is not in it. */
  all(): UpdatePoints;
  /** Keeps `point` for the worktree, or takes its point away when undefined. It never rejects: a failure goes to the output channel, with no notice. Gives whether it kept it. */
  keep(worktree: string, point: UpdatePoint | undefined): Promise<boolean>;
}

/** Hands the Update points to the workspaceState and back; the core says what they are and when they change. */
export function createUpdatePointStore(context: vscode.ExtensionContext, output: vscode.OutputChannel): UpdatePointStore {
  const stored = (): unknown => context.workspaceState.get(UPDATE_POINTS_KEY);
  return {
    all: () => updatePointsOf(stored()),
    keep: (worktree, point) =>
      Promise.resolve(context.workspaceState.update(UPDATE_POINTS_KEY, withUpdatePoint(stored(), worktree, point))).then(
        () => true,
        (error: unknown) => {
          output.appendLine(updatePointStoringFailureLine(worktree, firstLineOfFailure(error)));
          return false;
        },
      ),
  };
}
