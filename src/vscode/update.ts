import * as vscode from 'vscode';
import type { Row } from '../core/row.ts';
import { ABORT_UPDATE, abortUpdate } from '../core/update.ts';
import { confirm } from './confirmation.ts';
import type { IdentityReader } from './identity.ts';
import type { NoAccessStates } from './no-access.ts';
import type { RunningStates } from './running.ts';
import type { Ports } from './start.ts';
import type { UnshallowingStates } from './unshallowing.ts';
import { showWarning } from './warning.ts';

/**
 * Registers the command of the button `Abort update`, which hands the Abort of the core the reading of the window, the modal, and the worktrees on which an action runs, and
 * shows the error notice it gives. It decides nothing. The worktree is in `running`, with the Update, from the confirmed modal to after the reading of the end, so its row, and no
 * other row of the Sub-task, says `updating…` all that time; the file item of a file of the worktree keeps what the worktree had read at the click, and the `no access` its repo
 * had, for as long. A second click on the worktree, from the first click to its end, does nothing. Everything it creates goes to `context.subscriptions`.
 */
export function registerAbortUpdate(context: vscode.ExtensionContext, ports: Ports, output: vscode.OutputChannel, reader: IdentityReader, running: RunningStates, noAccess: NoAccessStates, unshallowing: UnshallowingStates): void {
  // The worktrees with a click of the Abort not over yet, the modal included.
  const clicks = new Set<string>();
  context.subscriptions.push(
    // A row with no merge in progress, or no row, does nothing.
    vscode.commands.registerCommand(ABORT_UPDATE.command, async (row?: Row) => {
      if (row?.abortUpdate === undefined) return;
      const { abortUpdate: target } = row;
      const { worktree, repo } = target;
      const warning = await abortUpdate(
        {
          git: ports.git,
          async read() {
            await reader.readWorktrees([worktree]);
            return reader.statuses().get(worktree);
          },
          claim() {
            if (clicks.has(worktree)) return false;
            clicks.add(worktree);
            return true;
          },
          release: () => void clicks.delete(worktree),
          confirm: (confirmation) => confirm(confirmation, output),
          busy: () => unshallowing.all().has(repo) || running.all().has(worktree),
          start: (state) => running.start(worktree, 'update', state && { state, noAccess: noAccess.all().get(repo) }),
          finish: () => running.finish(worktree),
        },
        target,
      );
      if (warning !== undefined) showWarning(warning, output);
      // The click is over when the screen says what happened.
      await reader.latest();
    }),
  );
}
