import * as vscode from 'vscode';
import { COPY_COMMIT_COMMAND, copyCommitCommand, type CommitHooksNotice } from '../core/commit.ts';
import { firstLineOfFailure } from '../core/first-line.ts';
import { INSTALL } from '../core/install.ts';
import { noticeFailureLine } from '../core/output-lines.ts';
import type { Row } from '../core/row.ts';
import type { IdentityReader } from './identity.ts';
import type { InstallClick } from './install.ts';
import type { Ports } from './start.ts';
import { currentCommitMessageTemplate, currentInstallCommands } from './stories-settings.ts';
import { showNotice, showWarning } from './warning.ts';

/** Shows the error notice of the hooks missing, of the Commit and of Copy command, with the button `Install` when the core gives an install, and runs the install of the button of the row when it is picked. Not awaited: the notice stays until the user answers, and the click is over when it is shown. */
export function showHooksNotice({ text, install }: CommitHooksNotice, output: vscode.OutputChannel, installClick: InstallClick): void {
  const buttons = install === undefined ? [] : [INSTALL.title];
  void (async () => {
    try {
      const choice = await vscode.window.showErrorMessage(text, ...buttons);
      if (install !== undefined && choice === INSTALL.title) await installClick(install);
    } catch (error) {
      output.appendLine(noticeFailureLine(firstLineOfFailure(error)));
    }
  })();
}

/**
 * Registers the command of the button `Copy command`. It reads the worktree of the row again, which is also when its row takes the reading, and puts the command of the commit, with the suggested
 * message, in the clipboard, and says `Commit command copied.`; with the hooks of the repo missing it copies nothing and shows the error notice of the core, whose button `Install`, when it has one, runs the install of the
 * button of the row and goes on with nothing, and with the Commit no longer applying it does nothing and shows nothing. It runs no commit, takes no worktree and shows no `committing…`. A clipboard that fails
 * shows the error notice of the core, with `Show output`, and writes the line to the output channel, and not `Commit command copied.`. Everything it creates goes to `context.subscriptions`.
 */
export function registerCopyCommitCommand(context: vscode.ExtensionContext, ports: Ports, output: vscode.OutputChannel, reader: IdentityReader, installClick: InstallClick): void {
  context.subscriptions.push(
    // A row that has no Commit, or no row, does nothing.
    vscode.commands.registerCommand(COPY_COMMIT_COMMAND.command, async (row?: Row) => {
      if (row?.commit === undefined) return;
      const { commit } = row;
      const outcome = await copyCommitCommand(
        {
          git: ports.git,
          read: async () => {
            await reader.readWorktrees([commit.worktree]);
            return reader.statuses().get(commit.worktree)?.status;
          },
          installCommands: currentInstallCommands,
          template: currentCommitMessageTemplate,
          copy: (text) => Promise.resolve(vscode.env.clipboard.writeText(text)),
          log: (line) => output.appendLine(line),
        },
        commit,
      );
      if (outcome.kind === 'copied') showNotice(outcome.notice, output);
      else if (outcome.kind === 'copyFailed') showWarning(outcome.warning, output);
      else if (outcome.kind === 'hooksMissing') showHooksNotice(outcome.notice, output, installClick);
    }),
  );
}
