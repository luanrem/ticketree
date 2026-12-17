import * as vscode from 'vscode';
import type { InstallQueue } from '../core/install-queue.ts';
import { INSTALL, installCommandAtClick, type InstallTarget } from '../core/install.ts';
import type { Row } from '../core/row.ts';
import type { IdentityReader } from './identity.ts';
import type { RunningStates } from './running.ts';
import type { Ports } from './start.ts';
import { currentInstallCommands } from './stories-settings.ts';
import type { UnshallowingStates } from './unshallowing.ts';
import { showWarning } from './warning.ts';

/** Hands the install of the target to the queue of the window, with its lines to the output channel as they come, and shows the error notice of the core when it fails. */
export async function install(installs: InstallQueue, target: InstallTarget, output: vscode.OutputChannel): Promise<void> {
  const warning = await installs.request(target, (line) => output.appendLine(line));
  if (warning !== undefined) showWarning(warning, output);
}

/** What a click on the button `Install` does, taking the target of the click: also what the button `Install` of the notice of the hooks missing of the Commit runs. */
export type InstallClick = (target: InstallTarget) => Promise<void>;

/**
 * Registers the command of the button `Install`, and gives back what a click on it does. It reads the worktree of the row again, and `ticketree.installCommands`, because the reading of the row may be old, and runs the
 * install command the core chooses from them, in the folder of the worktree, through the queue of the installs of the window; with no command any more, it runs nothing. Then it reads the worktree again, which is when `hooks missing` goes. The worktree is
 * in `running`, with the Install, from the click to after that reading, so its row says `installing…` all that time, also while it waits in the queue; the file item follows the readings. The output goes to the
 * output channel as it comes, which never opens by itself. It shows no message when it works, because the row already shows the result; a failure has the error notice of the core.
 * Everything it creates goes to `context.subscriptions`.
 */
export function registerInstall(context: vscode.ExtensionContext, ports: Ports, output: vscode.OutputChannel, reader: IdentityReader, running: RunningStates, installs: InstallQueue, unshallowing: UnshallowingStates): InstallClick {
  // A worktree on which an action is already running, or whose repo is in `unshallowing`, is not touched, which a row from before the click may still be.
  const click: InstallClick = async (target) => {
    if (unshallowing.all().has(target.repo) || !running.start(target.worktree, 'install')) return;
    try {
      const command = installCommandAtClick(await ports.git.readWorktreeStatus(target.worktree), currentInstallCommands(), target.repo);
      if (command !== undefined) await install(installs, { ...target, command }, output);
      // The row leaves `installing…` only after this reading, so it never shows the `hooks missing` of before.
      await reader.readWorktrees([target.worktree]);
    } finally {
      running.finish(target.worktree);
    }
    // The click is over when the screen says what happened.
    await reader.latest();
  };
  context.subscriptions.push(
    // A row that has nothing to install, or no row, does nothing.
    vscode.commands.registerCommand(INSTALL.command, async (row?: Row) => {
      if (row?.install !== undefined) await click(row.install);
    }),
  );
  return click;
}
