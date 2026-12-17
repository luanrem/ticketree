import * as vscode from 'vscode';
import type { HeldReading } from '../core/file-identity.ts';
import type { RunningAction, RunningActions } from '../core/stories-view.ts';

/**
 * The worktrees on which an action of a button of their row is running in this window (the Pull, the Update, the Abort update, the Finish update, the Commit, the Start, the Install), by the path of their folder, with the action, and the telling of
 * it when that changes. The Start puts in the path of the worktree it creates. Nothing is saved: a reload forgets them all.
 */
export interface RunningStates {
  /** It is a new map after each change, so a map taken before does not change under whoever holds it. */
  all(): RunningActions;
  /** What each worktree in the set had read, and the `no access` its repo had, when its action started, which the file item of the status bar keeps showing; a worktree that had no reading is not here. */
  held(): ReadonlyMap<string, HeldReading>;
  /** Puts the worktree in the set with the action and says so, keeping `before`, its reading and the `no access` of its repo; false, and no change, when it is already there, with any action. */
  start(worktree: string, action: RunningAction, before?: HeldReading): boolean;
  /** Gives the worktree in the set another action and says so, keeping what `start` kept: the Start that goes on with the install of the new worktree; nothing when it is not there. */
  change(worktree: string, action: RunningAction): void;
  /** Takes the worktree out of the set and says so, and lets go of what `start` kept, both together; nothing when it is not there. */
  finish(worktree: string): void;
  /** Fires when a worktree entered the set or left it. */
  onDidChange: vscode.Event<void>;
}

/** Keeps the worktrees on which an action is running, in memory. It decides nothing: the core makes the row of a worktree in the set. Everything it creates goes to `context.subscriptions`. */
export function createRunningStates(context: vscode.ExtensionContext): RunningStates {
  const changed = new vscode.EventEmitter<void>();
  context.subscriptions.push(changed);
  let current: RunningActions = new Map();
  let held: ReadonlyMap<string, HeldReading> = new Map();
  return {
    all: () => current,
    held: () => held,
    start(worktree, action, before) {
      if (current.has(worktree)) return false;
      current = new Map([...current, [worktree, action]]);
      if (before !== undefined) held = new Map([...held, [worktree, before]]);
      changed.fire();
      return true;
    },
    change(worktree, action) {
      if (!current.has(worktree)) return;
      current = new Map([...current, [worktree, action]]);
      changed.fire();
    },
    finish(worktree) {
      if (!current.has(worktree)) return;
      current = new Map([...current].filter(([running]) => running !== worktree));
      held = new Map([...held].filter(([running]) => running !== worktree));
      changed.fire();
    },
    onDidChange: changed.event,
  };
}
