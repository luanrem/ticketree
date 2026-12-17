import * as vscode from 'vscode';
import { firstLineOfFailure } from '../core/first-line.ts';
import { noticeFailureLine } from '../core/output-lines.ts';
import type { Notice, Warning } from '../core/warning.ts';

/** Writes the detail to the output channel and shows the notice; the button, if picked, takes the user to the detail. */
export function showWarning(warning: Warning, output: vscode.OutputChannel): void {
  output.appendLine(warning.outputLine);
  for (const line of warning.moreOutputLines ?? []) output.appendLine(line);
  // Not awaited: the notice stays until the user answers, and the reading must not wait for that.
  vscode.window.showErrorMessage(warning.text, warning.button).then(
    (choice) => {
      if (choice === warning.button) output.show();
    },
    (error: unknown) => output.appendLine(noticeFailureLine(firstLineOfFailure(error))),
  );
}

/** Shows the notice, which asks nothing: not awaited, as it stays until the user closes it. A notice VS Code does not show goes to the output channel, with no other effect. */
export function showNotice(notice: Notice, output: vscode.OutputChannel): void {
  vscode.window.showInformationMessage(notice.text).then(undefined, (error: unknown) => output.appendLine(noticeFailureLine(firstLineOfFailure(error))));
}

/** Shows the error notice of a text alone, with no button and no detail for the output channel: not awaited, as it stays until the user closes it. A notice VS Code does not show goes to the output channel, with no other effect. */
export function showErrorNotice(text: string, output: vscode.OutputChannel): void {
  vscode.window.showErrorMessage(text).then(undefined, (error: unknown) => output.appendLine(noticeFailureLine(firstLineOfFailure(error))));
}
