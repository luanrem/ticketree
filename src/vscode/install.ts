import * as vscode from 'vscode';
import { INSTALL, installCommandAtClick, runInstall } from '../core/install.ts';
import type { Row } from '../core/row.ts';
import type { IdentityReader } from './identity.ts';
import type { RunningStates } from './running.ts';
import type { Ports } from './start.ts';
import { currentInstallCommands } from './stories-settings.ts';
import { showWarning } from './warning.ts';

/**
 * Registers the command of the button `Install`. It reads the worktree of the row again, and `ticketree.installCommands`, because the reading of the row may be old, and runs the
 * install command the core chooses from them, in the folder of the worktree; with no command any more, it runs nothing. Then it reads the worktree again, which is when `hooks missing` goes. The Sub-task is
 * in `running`, with the Install, from the click to after that reading, so its row says `installing…` all that time; the file item follows the readings. The output goes to the
 * output channel as it comes, which never opens by itself. It shows no message when it works, because the row already shows the result; a failure has the error notice of the core.
 * Everything it creates goes to `context.subscriptions`.
 */
export function registerInstall(context: vscode.ExtensionContext, ports: Ports, output: vscode.OutputChannel, reader: IdentityReader, running: RunningStates): void {
  context.subscriptions.push(
    // A row that has nothing to install, or no row, does nothing; neither does a row of a Sub-task on which an action is already running, which a row from before the click may still be.
    vscode.commands.registerCommand(INSTALL.command, async (row?: Row) => {
      if (row?.install === undefined) return;
      const { install } = row;
      if (!running.start(install.key, 'install')) return;
      try {
        const command = installCommandAtClick(await ports.git.readWorktreeStatus(install.worktree), currentInstallCommands(), install.repo);
        if (command !== undefined) {
          const warning = await runInstall(ports.install, { ...install, command }, (line) => output.appendLine(line));
          if (warning !== undefined) showWarning(warning, output);
        }
        // The row leaves `installing…` only after this reading, so it never shows the `hooks missing` of before.
        await reader.readWorktrees([install.worktree]);
      } finally {
        running.finish(install.key);
      }
      // The click is over when the screen says what happened.
      await reader.latest();
    }),
  );
}
