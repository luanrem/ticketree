import * as vscode from 'vscode';
import { COMPARE_COPY, OPEN_COPY, targetLine } from '../core/copy-target.ts';
import type { Row } from '../core/row.ts';

/** Where the cursor of the text editor the user is in is, as the line the core takes; undefined when the user is in no text editor. */
function cursorLine(): number | undefined {
  return vscode.window.activeTextEditor?.selection.active.line;
}

/** The start of the line, which is where the cursor goes and what a diff selects on its right side. */
function startOfLine(line: number): vscode.Range {
  return new vscode.Range(line, 0, line, 0);
}

/**
 * Registers the commands of the buttons `Open` and `Compare with Reference` of the copies of the Where am I view, and of the click on a copy (DESIGN.md C4).
 * Both open in the active column, as a preview, on the line the core says. They open nothing but the editor, and write nothing.
 */
export function registerOpenCopy(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(OPEN_COPY.command, async (row: Row) => {
      // The button only shows on the rows of a copy, but a command can be run with any row.
      const { copy } = row;
      if (copy === undefined) return;
      const selection = startOfLine(targetLine(cursorLine(), copy.lineCount));
      await vscode.commands.executeCommand('vscode.open', vscode.Uri.file(copy.file), { viewColumn: vscode.ViewColumn.Active, preview: true, selection });
    }),
    vscode.commands.registerCommand(COMPARE_COPY.command, async (row: Row) => {
      const compare = row.copy?.compare;
      if (row.copy === undefined || compare === undefined) return;
      // The Reference is the file on the disk, which the lock of the settings holds, and the worktree is on the right, where the selection goes.
      const selection = startOfLine(targetLine(cursorLine(), row.copy.lineCount));
      await vscode.commands.executeCommand('vscode.diff', vscode.Uri.file(compare.reference), vscode.Uri.file(row.copy.file), compare.title, { preview: true, selection });
    }),
  );
}
