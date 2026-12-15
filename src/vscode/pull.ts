import * as vscode from 'vscode';
import { PULL, pullRefused } from '../core/pull.ts';
import type { Row } from '../core/row.ts';
import type { IdentityReader } from './identity.ts';
import type { NoAccessStates } from './no-access.ts';
import type { RunningStates } from './running.ts';
import type { Ports } from './start.ts';
import type { UnshallowingStates } from './unshallowing.ts';
import { showWarning } from './warning.ts';

/**
 * Registers the command of the button `Pull`. It takes the worktree of the row forward to its branch on the remote, by fast-forward only, and reads the worktree again, which is
 * when the `⇣` goes. It decides nothing, asks for no confirmation, fetches nothing and does not wait for the queue of the Sync: the Pull changes the files of the worktree and a fetch
 * does not. The worktree is in `running`, with the Pull, from before the Pull to after the reading, so its row, and no other row of the Sub-task, says `pulling…` all that time, and no reading in the middle takes it out; the file item of a file of the worktree keeps what the worktree had read, and the `no access` its repo had, when the Pull started, for as long. It shows no message when it works, because the row already shows the result; a refusal has the error notice of the core, and the worktree is read again either way. Everything it creates goes to `context.subscriptions`.
 */
export function registerPull(context: vscode.ExtensionContext, ports: Ports, output: vscode.OutputChannel, reader: IdentityReader, running: RunningStates, noAccess: NoAccessStates, unshallowing: UnshallowingStates): void {
  context.subscriptions.push(
    // A row that has nothing to pull, or no row, does nothing; neither does a row of a worktree on which an action is already running, or whose repo is in `unshallowing`, which a row from before the click may still be.
    vscode.commands.registerCommand(PULL.command, async (row?: Row) => {
      if (row?.pull === undefined) return;
      const { pull } = row;
      if (unshallowing.all().has(pull.repo)) return;
      const state = reader.statuses().get(pull.worktree);
      if (!running.start(pull.worktree, 'pull', state && { state, noAccess: noAccess.all().get(pull.repo) })) return;
      try {
        const result = await ports.git.pull(pull.worktree);
        if (result.kind === 'failed') showWarning(pullRefused(pull, result), output);
        // The same reading the Sync does when a repo is done: it waits for the rows to be made again, and only then does the row leave `pulling…`, so it never shows the `⇣` of before.
        await reader.readWorktrees([pull.worktree]);
      } finally {
        running.finish(pull.worktree);
      }
      // The click is over when the screen says what happened.
      await reader.latest();
    }),
  );
}
