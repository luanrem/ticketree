import * as vscode from 'vscode';
import { noAccessAfterFetch, type NoAccess } from '../core/no-access.ts';
import type { FetchResult } from '../core/ports.ts';

/** The repos whose last fetch in this window failed, and the telling of it when that changes. Nothing is saved: a reload forgets them all. */
export interface NoAccessStates {
  /** By the name of the repo. It is a new map after each change, so a map taken before does not change under whoever holds it. */
  all(): ReadonlyMap<string, NoAccess>;
  /** Takes in what a fetch of the repo said: the core says whether the repo has access after it. */
  fetched(repo: { name: string; folder: string }, fetch: FetchResult): void;
  /** Fires when a repo lost its access or got it back, or its error changed. */
  onDidChange: vscode.Event<void>;
}

/** Keeps the repos with no access, in memory. It decides nothing: `noAccessAfterFetch` of the core does. Everything it creates goes to `context.subscriptions`. */
export function createNoAccessStates(context: vscode.ExtensionContext): NoAccessStates {
  const changed = new vscode.EventEmitter<void>();
  context.subscriptions.push(changed);
  let current: ReadonlyMap<string, NoAccess> = new Map();
  return {
    all: () => current,
    fetched(repo, fetch) {
      const next = noAccessAfterFetch(current, repo, fetch);
      if (next === current) return;
      current = next;
      changed.fire();
    },
    onDidChange: changed.event,
  };
}
