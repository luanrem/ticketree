import * as vscode from 'vscode';
import type { Row } from '../core/row.ts';
import type { UpdateQueue } from '../core/update-queue.ts';
import { ABORT_UPDATE, abortUpdate, FINISH_UPDATE, finishUpdate, UNDO_UPDATE, undoUpdate, UPDATE, update, type UpdateClickPorts, type UpdateTarget, type UpdateTurnPorts } from '../core/update.ts';
import type { WorktreeState } from '../core/worktree-state.ts';
import { confirm } from './confirmation.ts';
import type { IdentityReader } from './identity.ts';
import type { NoAccessStates } from './no-access.ts';
import type { RunningStates } from './running.ts';
import type { Ports } from './start.ts';
import type { UnshallowingStates } from './unshallowing.ts';
import type { UpdatePointStore } from './update-points.ts';
import { showNotice, showWarning } from './warning.ts';

/** What the window has that every button of the Update hands the core: the reading, the worktrees on which an action runs, the repos in `unshallowing…`, and the Update points. */
export interface UpdateWindow {
  reader: IdentityReader;
  running: RunningStates;
  noAccess: NoAccessStates;
  unshallowing: UnshallowingStates;
  points: UpdatePointStore;
}

/** What the turn of an Update in the queue needs of the worktree of the target: the reading of the window, and the Update point. */
export function turnPortsOf(window: UpdateWindow, target: UpdateTarget): UpdateTurnPorts {
  const { reader, points } = window;
  const { worktree } = target;
  return {
    async read() {
      await reader.readWorktrees([worktree]);
      return reader.statuses().get(worktree);
    },
    keepPoint: (point) => points.keep(worktree, point),
  };
}

/** Whether the worktree of the target cannot be touched now: an action already runs on it, or its repo is in `unshallowing…`. */
export function busyOf(window: UpdateWindow, target: UpdateTarget): boolean {
  return window.unshallowing.all().has(target.repo) || window.running.all().has(target.worktree);
}

/**
 * The ports every button of the Update shares, for the worktree of the target: the reading of the window, the clicks of the button not over yet (`clicks`, one set per button), and
 * the worktrees on which an action runs.
 */
function portsOf(window: UpdateWindow, target: UpdateTarget, clicks: Set<string>): UpdateClickPorts {
  const { running, points } = window;
  const { worktree } = target;
  return {
    ...turnPortsOf(window, target),
    claim() {
      if (clicks.has(worktree)) return false;
      clicks.add(worktree);
      return true;
    },
    release: () => void clicks.delete(worktree),
    busy: () => busyOf(window, target),
    finish: () => running.finish(worktree),
    point: () => points.all().get(worktree),
  };
}

/** Puts the worktree of the target in `running`, with the Update, keeping for the file item `state`, what the worktree had read, and the `no access` its repo had. */
export function startOf(window: UpdateWindow, target: UpdateTarget, state: WorktreeState | undefined): boolean {
  return window.running.start(target.worktree, 'update', state && { state, noAccess: window.noAccess.all().get(target.repo) });
}

/**
 * Registers the commands of the buttons `Update`, `Abort update`, `Finish update` and `Undo update`, which hand the core the reading of the window, the modals of the Update, of the
 * Abort and of the Undo, the worktrees on which an action runs, the Update points and the queue of the Updates of the window, and show the error notice it gives, or the notice of a
 * skip. They decide nothing. The worktree is in `running`, with
 * the Update, from the confirmed modal of the Update, of the Abort or of the Undo, or the click of the Finish, to after the reading of the end, so its row, and no other row of the
 * Sub-task, says `updating…` all that time; the file item of a file of the worktree keeps what the worktree had read at the click, and the `no access` its repo had, for as long. A
 * second click of a button on the worktree, from its first click to its end, does nothing. Everything it creates goes to `context.subscriptions`.
 */
export function registerUpdate(
  context: vscode.ExtensionContext,
  ports: Ports,
  output: vscode.OutputChannel,
  reader: IdentityReader,
  running: RunningStates,
  noAccess: NoAccessStates,
  unshallowing: UnshallowingStates,
  points: UpdatePointStore,
  queue: UpdateQueue,
): void {
  const window: UpdateWindow = { reader, running, noAccess, unshallowing, points };
  // The worktrees with a click of each button not over yet, the modals of the Abort and of the Update included.
  const updating = new Set<string>();
  const aborting = new Set<string>();
  const finishing = new Set<string>();
  const undoing = new Set<string>();
  context.subscriptions.push(
    // A row on which the Update does not apply, or no row, does nothing.
    vscode.commands.registerCommand(UPDATE.command, async (row?: Row) => {
      if (row?.update === undefined) return;
      const target = row.update;
      const outcome = await update({ ...portsOf(window, target, updating), queue, confirm: (confirmation) => confirm(confirmation, output), start: (state) => startOf(window, target, state) }, target);
      // A notice with a button is the error notice of the Update; the other is the notice of a skip.
      if (outcome !== undefined && 'button' in outcome) showWarning(outcome, output);
      else if (outcome !== undefined) showNotice(outcome, output);
      // The click is over when the screen says what happened.
      await reader.latest();
    }),
    // A row with no merge in progress, or no row, does nothing.
    vscode.commands.registerCommand(ABORT_UPDATE.command, async (row?: Row) => {
      if (row?.abortUpdate === undefined) return;
      const target = row.abortUpdate;
      const warning = await abortUpdate(
        { ...portsOf(window, target, aborting), git: ports.git, confirm: (confirmation) => confirm(confirmation, output), start: (state) => startOf(window, target, state) },
        target,
      );
      if (warning !== undefined) showWarning(warning, output);
      // The click is over when the screen says what happened.
      await reader.latest();
    }),
    // A row with no merge ready to finish, or no row, does nothing.
    vscode.commands.registerCommand(FINISH_UPDATE.command, async (row?: Row) => {
      if (row?.finishUpdate === undefined) return;
      const target = row.finishUpdate;
      // The file item keeps the reading the window has at the click, as in the Pull.
      const warning = await finishUpdate({ ...portsOf(window, target, finishing), git: ports.git, start: () => startOf(window, target, reader.statuses().get(target.worktree)) }, target);
      if (warning !== undefined) showWarning(warning, output);
      await reader.latest();
    }),
    // A row with no Update to undo, or no row, does nothing.
    vscode.commands.registerCommand(UNDO_UPDATE.command, async (row?: Row) => {
      if (row?.undoUpdate === undefined) return;
      const target = row.undoUpdate;
      const warning = await undoUpdate(
        { ...portsOf(window, target, undoing), git: ports.git, confirm: (confirmation) => confirm(confirmation, output), start: (state) => startOf(window, target, state) },
        target,
      );
      if (warning !== undefined) showWarning(warning, output);
      await reader.latest();
    }),
  );
}
