import * as vscode from 'vscode';
import type { HeldReading } from '../core/file-identity.ts';

/** The Sub-tasks whose Pull is running in this window, by whole key such as `ACME-202`, and the telling of it when that changes. Nothing is saved: a reload forgets them all. */
export interface PullingStates {
  /** It is a new set after each change, so a set taken before does not change under whoever holds it. */
  all(): ReadonlySet<string>;
  /** What the worktree of each Sub-task in the set had read, and the `no access` its repo had, when its Pull started, which the Arquivo item of the status bar keeps showing; a Sub-task whose worktree had no reading is not here. */
  held(): ReadonlyMap<string, HeldReading>;
  /** Puts the Sub-task in the set and says so, keeping `before`, the reading of its worktree and the `no access` of its repo; false, and no change, when it is already there. */
  start(key: string, before?: HeldReading): boolean;
  /** Takes the Sub-task out of the set and says so, and lets go of what `start` kept, both together; nothing when it is not there. */
  finish(key: string): void;
  /** Fires when a Sub-task entered the set or left it. */
  onDidChange: vscode.Event<void>;
}

/** Keeps the Sub-tasks whose Pull is running, in memory. It decides nothing: the core makes the row of a Sub-task in the set. Everything it creates goes to `context.subscriptions`. */
export function createPullingStates(context: vscode.ExtensionContext): PullingStates {
  const changed = new vscode.EventEmitter<void>();
  context.subscriptions.push(changed);
  let current: ReadonlySet<string> = new Set();
  let held: ReadonlyMap<string, HeldReading> = new Map();
  return {
    all: () => current,
    held: () => held,
    start(key, before) {
      if (current.has(key)) return false;
      current = new Set([...current, key]);
      if (before !== undefined) held = new Map([...held, [key, before]]);
      changed.fire();
      return true;
    },
    finish(key) {
      if (!current.has(key)) return;
      current = new Set([...current].filter((running) => running !== key));
      held = new Map([...held].filter(([running]) => running !== key));
      changed.fire();
    },
    onDidChange: changed.event,
  };
}
