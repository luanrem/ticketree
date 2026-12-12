import * as vscode from 'vscode';

/** The repos whose Unshallow runs or waits in the queue in this window, by name, and the telling of it when that changes. Nothing is saved: a reload forgets them all. */
export interface UnshallowingStates {
  /** It is a new set after each change, so a set taken before does not change under whoever holds it. */
  all(): ReadonlySet<string>;
  /** Puts the repo in the set and says so; false, and no change, when it is already there. */
  start(repo: string): boolean;
  /** Takes the repo out of the set and says so; nothing when it is not there. */
  finish(repo: string): void;
  /** Fires when a repo entered the set or left it. */
  onDidChange: vscode.Event<void>;
}

/** Keeps the repos whose Unshallow runs or waits, in memory. It decides nothing: the core makes the row of a repo in the set. Everything it creates goes to `context.subscriptions`. */
export function createUnshallowingStates(context: vscode.ExtensionContext): UnshallowingStates {
  const changed = new vscode.EventEmitter<void>();
  context.subscriptions.push(changed);
  let current: ReadonlySet<string> = new Set();
  return {
    all: () => current,
    start(repo) {
      if (current.has(repo)) return false;
      current = new Set([...current, repo]);
      changed.fire();
      return true;
    },
    finish(repo) {
      if (!current.has(repo)) return;
      current = new Set([...current].filter((running) => running !== repo));
      changed.fire();
    },
    onDidChange: changed.event,
  };
}
