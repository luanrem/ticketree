import * as vscode from 'vscode';

/** The Sub-tasks whose Pull is running in this window, by whole key such as `ACME-202`, and the telling of it when that changes. Nothing is saved: a reload forgets them all. */
export interface PullingStates {
  /** It is a new set after each change, so a set taken before does not change under whoever holds it. */
  all(): ReadonlySet<string>;
  /** Puts the Sub-task in the set and says so; false, and no change, when it is already there. */
  start(key: string): boolean;
  /** Takes the Sub-task out of the set and says so; nothing when it is not there. */
  finish(key: string): void;
  /** Fires when a Sub-task entered the set or left it. */
  onDidChange: vscode.Event<void>;
}

/** Keeps the Sub-tasks whose Pull is running, in memory. It decides nothing: the core makes the row of a Sub-task in the set. Everything it creates goes to `context.subscriptions`. */
export function createPullingStates(context: vscode.ExtensionContext): PullingStates {
  const changed = new vscode.EventEmitter<void>();
  context.subscriptions.push(changed);
  let current: ReadonlySet<string> = new Set();
  return {
    all: () => current,
    start(key) {
      if (current.has(key)) return false;
      current = new Set([...current, key]);
      changed.fire();
      return true;
    },
    finish(key) {
      if (!current.has(key)) return;
      current = new Set([...current].filter((running) => running !== key));
      changed.fire();
    },
    onDidChange: changed.event,
  };
}
