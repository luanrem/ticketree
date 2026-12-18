import * as vscode from 'vscode';
import type { Row } from '../core/row.ts';
import { PUSH, push } from '../core/push.ts';
import { confirm } from './confirmation.ts';
import type { IdentityReader } from './identity.ts';
import type { NoAccessStates } from './no-access.ts';
import type { RunningStates } from './running.ts';
import type { Ports } from './start.ts';
import type { UnshallowingStates } from './unshallowing.ts';
import { showWarning } from './warning.ts';

/**
 * Registers the command of the button `Push`. It reads the worktree of the row again, which is also when its row takes the reading, and with the Push no longer applying it does nothing and shows
 * nothing; else it asks the confirmation, and a cancel does nothing. With it confirmed, it pushes the branch the confirmation showed, by git, to the branch of the same name on `origin`. The
 * worktree is in `running`, with the Push, from the confirmation to after the reading that follows the push, so its row, and no other row of the Sub-task, says `pushing…` all that time; the
 * file item of a file of the worktree keeps what the worktree had read at the click, and the `no access` its repo had, for as long. A second click of the button on the worktree, from its first
 * click to its end, which includes the modal, does nothing, and neither does one on a worktree on which an action runs or whose repo is in `unshallowing…`. It shows no message when it works,
 * because the row already shows the result; a refusal has the error notice of the core, and the worktree is read again either way. It decides nothing. Everything it creates goes to
 * `context.subscriptions`.
 */
export function registerPush(context: vscode.ExtensionContext, ports: Ports, output: vscode.OutputChannel, reader: IdentityReader, running: RunningStates, noAccess: NoAccessStates, unshallowing: UnshallowingStates): void {
  // The worktrees with a click of the button not over yet, the modal included.
  const clicks = new Set<string>();
  context.subscriptions.push(
    // A row that has no Push, or no row, does nothing.
    vscode.commands.registerCommand(PUSH.command, async (row?: Row) => {
      if (row?.push === undefined) return;
      const target = row.push;
      const { worktree, repo } = target;
      const warning = await push(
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
          busy: () => unshallowing.all().has(repo) || running.all().has(worktree),
          log: (line) => output.appendLine(line),
          confirm: (confirmation) => confirm(confirmation, output),
          start: (state) => running.start(worktree, 'push', state && { state, noAccess: noAccess.all().get(repo) }),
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
