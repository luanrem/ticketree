import * as vscode from 'vscode';
import type { Row } from '../core/row.ts';
import type { SyncQueue } from '../core/sync-queue.ts';
import { worktreesOfRepo } from '../core/sync-repos.ts';
import { UNSHALLOW, unshallowFailed, unshallowRepo } from '../core/unshallow.ts';
import type { IdentityReader } from './identity.ts';
import type { NoAccessStates } from './no-access.ts';
import type { ReferenceViewApi } from './reference-view.ts';
import type { UnshallowingStates } from './unshallowing.ts';
import { showWarning } from './warning.ts';

/**
 * Registers the command of the button `Unshallow` of the Reference and of the item `Unshallow` of the menu of a Sub-task. It completes the clone of the repo of the row, in the folder where the Sync fetches it, which the core picks from the newest readings,
 * and hands it to the one queue of the window: it waits for the fetch that runs and for what waits before it. It decides nothing, and it asks for no confirmation: completing the history
 * changes only what nobody edits. The repo is in `unshallowing` from the click to after the reading of the end, even while it waits, so its row and the rows of the Sub-tasks with a worktree of it say `unshallowing…` all that time. At the
 * end, the core says whether the repo has access, a failure has the error notice of the core, and the Reference and the worktrees of the repo are read again, whether it worked or not.
 * It shows no message when it works, and no bar of progress: the row already shows it. Everything it creates goes to `context.subscriptions`.
 */
export function registerUnshallow(
  context: vscode.ExtensionContext,
  output: vscode.OutputChannel,
  reader: IdentityReader,
  references: ReferenceViewApi,
  queue: Pick<SyncQueue, 'requestUnshallow'>,
  unshallowing: UnshallowingStates,
  noAccess: NoAccessStates,
): void {
  context.subscriptions.push(
    // A row that has nothing to complete, or no row, does nothing; neither does a repo whose Unshallow already runs or waits, which a row from before the click may still ask for.
    vscode.commands.registerCommand(UNSHALLOW.command, async (row?: Row) => {
      const name = row?.unshallow;
      if (name === undefined || !unshallowing.start(name)) return;
      try {
        const [{ identity }, clones] = await Promise.all([reader.latest(), references.reader.latest()]);
        const repo = unshallowRepo(name, identity.model, clones);
        if (repo === undefined) return;
        // The queue never rejects, and an error that escapes the port, or the function of end, goes to the output channel: the repo leaves `unshallowing` whatever happened.
        await queue.requestUnshallow(repo, async (outcome) => {
          noAccess.unshallowed(name, outcome);
          if (outcome.kind === 'failed') showWarning(unshallowFailed(repo, outcome), output);
          // The worktrees are listed from the newest reading of the Stories folder, as the Sync does when a repo is done; the row leaves `unshallowing…` only after these readings.
          const worktrees = worktreesOfRepo((await reader.latest()).identity.model, name);
          await Promise.all([references.reread(), reader.readWorktrees(worktrees)]);
        });
      } finally {
        unshallowing.finish(name);
      }
    }),
  );
}
