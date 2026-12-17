import * as vscode from 'vscode';
import { COMMIT, commit, commitMessageProblem } from '../core/commit.ts';
import type { Row } from '../core/row.ts';
import { confirm } from './confirmation.ts';
import { showHooksNotice } from './copy-commit-command.ts';
import type { IdentityReader } from './identity.ts';
import type { InstallClick } from './install.ts';
import type { NoAccessStates } from './no-access.ts';
import type { RunningStates } from './running.ts';
import type { Ports } from './start.ts';
import { currentCommitMessageTemplate, currentInstallCommands } from './stories-settings.ts';
import type { UnshallowingStates } from './unshallowing.ts';
import { showErrorNotice, showWarning } from './warning.ts';

/**
 * Registers the command of the button `Commit`. It reads the worktree of the row again, which is also when its row takes the reading; with the hooks of the repo missing it opens nothing and shows the error notice
 * of the core, whose button `Install`, when it has one, runs the install of the button of the row and goes on with nothing, and with the Commit no longer applying it does nothing and shows nothing. Else it
 * asks the message in a box, with the suggested one as its value, and then the confirmation; with both, it commits what is staged in the worktree, by git, with the hooks of the repo. The worktree is in `running`, with
 * the Commit, from the confirmation to after the reading that follows the commit, so its row, and no other row of the Sub-task, says `committing…` all that time; the file item of a file of the worktree keeps
 * what the worktree had read at the click, and the `no access` its repo had, for as long. A second click of the button on the worktree, from its first click to its end, which includes the box and the modal,
 * does nothing, and neither does one on a worktree on which an action runs or whose repo is in `unshallowing…`. Just before the commit it reads the worktree once more, and stops, with nothing committed, when
 * the Commit no longer applies (nothing said), when the hooks went missing (the notice of the hooks, as at the click) and when the staged files are not the ones of the confirmation (an error notice of the
 * core with no button). It shows no message when it works, because the row already shows the result; a refusal has the error notice of the core, and the worktree is read again either way. It decides nothing. Everything it creates goes to `context.subscriptions`.
 */
export function registerCommit(
  context: vscode.ExtensionContext,
  ports: Ports,
  output: vscode.OutputChannel,
  reader: IdentityReader,
  running: RunningStates,
  noAccess: NoAccessStates,
  unshallowing: UnshallowingStates,
  installClick: InstallClick,
): void {
  // The worktrees with a click of the button not over yet, the box and the modal included.
  const clicks = new Set<string>();
  context.subscriptions.push(
    // A row that has no Commit, or no row, does nothing.
    vscode.commands.registerCommand(COMMIT.command, async (row?: Row) => {
      if (row?.commit === undefined) return;
      const target = row.commit;
      const { worktree, repo } = target;
      const outcome = await commit(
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
          installCommands: currentInstallCommands,
          template: currentCommitMessageTemplate,
          ask: (box) => Promise.resolve(vscode.window.showInputBox({ ...box, validateInput: commitMessageProblem })),
          confirm: (confirmation) => confirm(confirmation, output),
          start: (state) => running.start(worktree, 'commit', state && { state, noAccess: noAccess.all().get(repo) }),
          finish: () => running.finish(worktree),
          log: (line) => output.appendLine(line),
        },
        target,
      );
      if (outcome.kind === 'refused') showWarning(outcome.warning, output);
      else if (outcome.kind === 'hooksMissing') showHooksNotice(outcome.notice, output, installClick);
      else if (outcome.kind === 'stagedChanged') showErrorNotice(outcome.text, output);
      // The click is over when the screen says what happened.
      await reader.latest();
    }),
  );
}
