import * as vscode from 'vscode';
import type { Confirmation } from '../core/confirmation.ts';
import { firstLineOfFailure } from '../core/first-line.ts';
import { noticeFailureLine } from '../core/output-lines.ts';

/**
 * Asks the confirmation of the core as a modal (DESIGN.md C13): true only when the user picks its button. Cancel, which VS Code adds, says false; so does a modal VS Code does
 * not show, whose failure goes to the output channel, as that of a notice.
 */
export async function confirm(confirmation: Confirmation, output: vscode.OutputChannel): Promise<boolean> {
  try {
    const choice = await vscode.window.showWarningMessage(confirmation.title, { modal: true, detail: confirmation.detail }, confirmation.button);
    return choice === confirmation.button;
  } catch (error) {
    output.appendLine(noticeFailureLine(firstLineOfFailure(error)));
    return false;
  }
}
