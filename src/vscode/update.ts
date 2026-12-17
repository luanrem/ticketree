import * as vscode from 'vscode';
import type { Row } from '../core/row.ts';
import { ABORT_UPDATE, abortUpdateConfirmation, abortUpdateRefused } from '../core/update.ts';
import { confirm } from './confirmation.ts';
import type { IdentityReader } from './identity.ts';
import type { NoAccessStates } from './no-access.ts';
import type { RunningStates } from './running.ts';
import type { Ports } from './start.ts';
import type { UnshallowingStates } from './unshallowing.ts';
import { showWarning } from './warning.ts';

/**
 * Registers the command of the button `Abort update`. It reads the worktree of the row again, asks the confirmation the core gives for that reading, and, confirmed, aborts the
 * merge in progress and reads the worktree again. It decides nothing: with no confirmation from the core, as when the merge was over by the click, nothing is asked and the row
 * shows the reading. The worktree is in `running`, with the Update, from the confirmed modal to after the reading of the end, so its row, and no other row of the Sub-task, says
 * `updating…` all that time; the file item of a file of the worktree keeps what the worktree had read at the click, and the `no access` its repo had, for as long. It shows no
 * message when it works; a refusal has the error notice of the core. Everything it creates goes to `context.subscriptions`.
 */
export function registerAbortUpdate(context: vscode.ExtensionContext, ports: Ports, output: vscode.OutputChannel, reader: IdentityReader, running: RunningStates, noAccess: NoAccessStates, unshallowing: UnshallowingStates): void {
  context.subscriptions.push(
    // A row with no merge in progress, or no row, does nothing; neither does a row of a worktree on which an action is already running, or whose repo is in `unshallowing`, which a row from before the click may still be.
    vscode.commands.registerCommand(ABORT_UPDATE.command, async (row?: Row) => {
      if (row?.abortUpdate === undefined) return;
      const { abortUpdate: target } = row;
      if (unshallowing.all().has(target.repo) || running.all().has(target.worktree)) return;
      // The row may be old: the merge may have been finished or aborted in the terminal since it was drawn.
      await reader.readWorktrees([target.worktree]);
      const state = reader.statuses().get(target.worktree);
      const confirmation = abortUpdateConfirmation(target, state?.status);
      if (confirmation === undefined || !(await confirm(confirmation, output))) {
        await reader.latest();
        return;
      }
      if (!running.start(target.worktree, 'update', state && { state, noAccess: noAccess.all().get(target.repo) })) return;
      try {
        const result = await ports.git.abortMerge(target.worktree);
        if (result.kind === 'failed') showWarning(abortUpdateRefused(target, result), output);
        // As in the Pull: the row leaves `updating…` only once the rows are made with this reading, so it never shows the merge of before.
        await reader.readWorktrees([target.worktree]);
      } finally {
        running.finish(target.worktree);
      }
      // The click is over when the screen says what happened.
      await reader.latest();
    }),
  );
}
