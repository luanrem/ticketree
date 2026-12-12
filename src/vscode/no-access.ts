import * as vscode from 'vscode';
import { DIAGNOSE, diagnoseBlock, noAccessAfterFetch, noAccessAfterUnshallow, type NoAccess } from '../core/no-access.ts';
import type { FetchResult, UnshallowResult } from '../core/ports.ts';
import type { Row } from '../core/row.ts';

/** The repos whose last fetch in this window failed, and the telling of it when that changes. Nothing is saved: a reload forgets them all. */
export interface NoAccessStates {
  /** By the name of the repo. It is a new map after each change, so a map taken before does not change under whoever holds it. */
  all(): ReadonlyMap<string, NoAccess>;
  /** Takes in what a fetch of the repo said: the core says whether the repo has access after it. */
  fetched(repo: { name: string; folder: string }, fetch: FetchResult): void;
  /** Takes in what an Unshallow of the repo, by name, said: the core says whether the repo has access after it. */
  unshallowed(repo: string, result: UnshallowResult): void;
  /** Fires when a repo lost its access or got it back, or its error changed. */
  onDidChange: vscode.Event<void>;
}

/** Keeps the repos with no access, in memory. It decides nothing: `noAccessAfterFetch` and `noAccessAfterUnshallow` of the core do. Everything it creates goes to `context.subscriptions`. */
export function createNoAccessStates(context: vscode.ExtensionContext): NoAccessStates {
  const changed = new vscode.EventEmitter<void>();
  context.subscriptions.push(changed);
  let current: ReadonlyMap<string, NoAccess> = new Map();
  const take = (next: ReadonlyMap<string, NoAccess>): void => {
    if (next === current) return;
    current = next;
    changed.fire();
  };
  return {
    all: () => current,
    fetched: (repo, fetch) => take(noAccessAfterFetch(current, repo, fetch)),
    unshallowed: (repo, result) => take(noAccessAfterUnshallow(current, repo, result)),
    onDidChange: changed.event,
  };
}

/**
 * Registers the command of the button `Diagnose`: it writes the block of the repo of the row at the end of the output channel `Ticketree`, which the core makes, and shows the channel.
 * It decides nothing: a row of another kind, and a repo that has no access any more, get nothing. It shows no message. Everything it creates goes to `context.subscriptions`.
 */
export function registerDiagnose(context: vscode.ExtensionContext, output: vscode.OutputChannel, noAccess: NoAccessStates): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(DIAGNOSE.command, (row?: Row) => {
      if (row?.kind !== 'referenceAlert.noAccess') return;
      const known = noAccess.all().get(row.label);
      if (!known) return;
      for (const line of diagnoseBlock(row.label, known)) output.appendLine(line);
      output.show();
    }),
  );
}
