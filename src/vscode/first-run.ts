import * as vscode from 'vscode';
import { FIRST_RUN_DONE_KEY, firstRunStarts, OPEN_SETTINGS, runFirstRun, type FirstRunSummary } from '../core/first-run.ts';
import { firstLineOfFailure } from '../core/first-line.ts';
import { firstRunDoneStoringFailureLine, noticeFailureLine, storiesFolderReadingFailureLine } from '../core/output-lines.ts';
import { referenceRepos } from '../core/reference-repos.ts';
import type { IdentityReader } from './identity.ts';
import type { Ports } from './start.ts';
import { currentSettings } from './stories-settings.ts';

/**
 * Runs the First run the first time one of the three views of Ticketree is visible, or at once when one already is. It is wired with the rest, so only in a trusted
 * workspace. A window tries once, whatever the end; the `workspaceState` keeps that it is done once the summary appeared, so that the next activations run nothing.
 */
export function registerFirstRun(
  context: vscode.ExtensionContext,
  ports: Pick<Ports, 'disk' | 'claudeCli'>,
  output: vscode.OutputChannel,
  reader: IdentityReader,
  views: readonly vscode.TreeView<unknown>[],
): void {
  let tried = false;

  const showSummary = (summary: FirstRunSummary): Promise<void> => {
    vscode.window
      .showInformationMessage(summary.text, summary.button)
      .then((choice) => (choice === summary.button ? vscode.commands.executeCommand(OPEN_SETTINGS.command, OPEN_SETTINGS.query) : undefined))
      // The notice and its button are one thing for the user: a failure of either is the line of a notice not shown.
      .then(undefined, (error: unknown) => output.appendLine(noticeFailureLine(firstLineOfFailure(error))));
    // The summary is on the screen once asked for: the First run counts as done before the user closes it.
    return Promise.resolve();
  };

  const tryNow = (): void => {
    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    const moment = { workspaceOpen: workspaceRoot !== undefined, done: context.workspaceState.get<boolean>(FIRST_RUN_DONE_KEY) === true, triedInThisWindow: tried, viewVisible: views.some((view) => view.visible) };
    if (workspaceRoot === undefined || !firstRunStarts(moment)) return;
    tried = true;
    const { storiesFolder } = currentSettings();
    runFirstRun({
      workspaceRoot,
      storiesFolder,
      referenceRepos: referenceRepos(vscode.workspace.getConfiguration('ticketree').get<unknown>('referenceRepos')),
      disk: ports.disk,
      claudeCli: ports.claudeCli,
      asker: { storyCount: async () => (await reader.latest()).view.storyKeys.length, showSummary },
    }).then(
      (end) => {
        if (end === 'summary') void context.workspaceState.update(FIRST_RUN_DONE_KEY, true).then(undefined, (error: unknown) => output.appendLine(firstRunDoneStoringFailureLine(firstLineOfFailure(error))));
      },
      // The only port the First run can fail on is the disk, reading the Stories folder; it stops there and tries again in the next activation.
      (error: unknown) => output.appendLine(storiesFolderReadingFailureLine(storiesFolder, firstLineOfFailure(error))),
    );
  };

  for (const view of views) context.subscriptions.push(view.onDidChangeVisibility(tryNow));
  tryNow();
}
