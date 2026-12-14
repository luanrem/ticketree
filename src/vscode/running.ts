import * as vscode from 'vscode';
import type { HeldReading } from '../core/file-identity.ts';
import type { RunningAction, RunningActions } from '../core/stories-view.ts';

/**
 * The Sub-tasks on which an action of a button of their row is running in this window (the Pull, the Start, the Install), by whole key such as `ACME-202`, with the action, and the telling of
 * it when that changes. Nothing is saved: a reload forgets them all.
 */
export interface RunningStates {
  /** It is a new map after each change, so a map taken before does not change under whoever holds it. */
  all(): RunningActions;
  /** What the worktree of each Sub-task in the set had read, and the `no access` its repo had, when its action started, which the file item of the status bar keeps showing; a Sub-task whose worktree had no reading is not here. */
  held(): ReadonlyMap<string, HeldReading>;
  /** Puts the Sub-task in the set with the action and says so, keeping `before`, the reading of its worktree and the `no access` of its repo; false, and no change, when it is already there, with any action. */
  start(key: string, action: RunningAction, before?: HeldReading): boolean;
  /** Gives the Sub-task in the set another action and says so, keeping what `start` kept: the Start that goes on with the install of the new worktree; nothing when it is not there. */
  change(key: string, action: RunningAction): void;
  /** Takes the Sub-task out of the set and says so, and lets go of what `start` kept, both together; nothing when it is not there. */
  finish(key: string): void;
  /** Fires when a Sub-task entered the set or left it. */
  onDidChange: vscode.Event<void>;
}

/** Keeps the Sub-tasks on which an action is running, in memory. It decides nothing: the core makes the row of a Sub-task in the set. Everything it creates goes to `context.subscriptions`. */
export function createRunningStates(context: vscode.ExtensionContext): RunningStates {
  const changed = new vscode.EventEmitter<void>();
  context.subscriptions.push(changed);
  let current: RunningActions = new Map();
  let held: ReadonlyMap<string, HeldReading> = new Map();
  return {
    all: () => current,
    held: () => held,
    start(key, action, before) {
      if (current.has(key)) return false;
      current = new Map([...current, [key, action]]);
      if (before !== undefined) held = new Map([...held, [key, before]]);
      changed.fire();
      return true;
    },
    change(key, action) {
      if (!current.has(key)) return;
      current = new Map([...current, [key, action]]);
      changed.fire();
    },
    finish(key) {
      if (!current.has(key)) return;
      current = new Map([...current].filter(([running]) => running !== key));
      held = new Map([...held].filter(([running]) => running !== key));
      changed.fire();
    },
    onDidChange: changed.event,
  };
}
