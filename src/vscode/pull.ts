import * as vscode from 'vscode';
import { PULL, pullRefused } from '../core/pull.ts';
import type { Row } from '../core/row.ts';
import type { IdentityReader } from './identity.ts';
import type { Ports } from './start.ts';
import { showWarning } from './warning.ts';

/**
 * Registers the command of the button `Pull`. It takes the worktree of the row forward to its branch on the remote, by fast-forward only, and reads the worktree again, which is
 * when the `⇣` goes. It decides nothing, asks for no confirmation, fetches nothing and does not wait for the queue of the Sync: the Pull changes the files of the worktree and a fetch
 * does not. It shows no message when it works, because the row already shows the result; a refusal has the error notice of the core, and the worktree is read again either way. Everything it creates goes to `context.subscriptions`.
 */
export function registerPull(context: vscode.ExtensionContext, ports: Ports, output: vscode.OutputChannel, reader: IdentityReader): void {
  context.subscriptions.push(
    // A row that has nothing to pull, or no row, does nothing.
    vscode.commands.registerCommand(PULL.command, async (row?: Row) => {
      if (row?.pull === undefined) return;
      const result = await ports.git.pull(row.pull.worktree);
      if (result.kind === 'failed') showWarning(pullRefused(row.pull, result), output);
      // The same reading the Sync does when a repo is done: it waits for the rows to be made again, so the click is over when the screen says what happened.
      await reader.readWorktrees([row.pull.worktree]);
    }),
  );
}
