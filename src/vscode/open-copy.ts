import * as vscode from 'vscode';
import { COMPARE_COPY, COMPARE_WITH_REFERENCE, OPEN_COPY, OPEN_IN_REFERENCE, targetLine } from '../core/copy-target.ts';
import type { CopiesView } from '../core/copies-view.ts';
import type { Row } from '../core/row.ts';

/** Where the cursor of the text editor the user is in is, as the line the core takes; undefined when the user is in no text editor. */
function cursorLine(): number | undefined {
  return vscode.window.activeTextEditor?.selection.active.line;
}

/** The start of the line, which is where the cursor goes and what a diff selects on its right side. */
function startOfLine(line: number): vscode.Range {
  return new vscode.Range(line, 0, line, 0);
}

/** Opens the copy of the row, in the active column, as a preview, on the line the core says. A row with no copy opens nothing. */
async function openCopy(row: Row): Promise<void> {
  // The button only shows on the rows of a copy, but a command can be run with any row.
  const { copy } = row;
  if (copy === undefined) return;
  const selection = startOfLine(targetLine(cursorLine(), copy.lineCount));
  await vscode.commands.executeCommand('vscode.open', vscode.Uri.file(copy.file), { viewColumn: vscode.ViewColumn.Active, preview: true, selection });
}

/** Opens the diff of the copy of the row with the Reference, as a preview, on the line the core says. A row with nothing to compare opens nothing. */
async function compareCopy(row: Row): Promise<void> {
  const compare = row.copy?.compare;
  if (row.copy === undefined || compare === undefined) return;
  // The Reference is the file on the disk, which the lock of the settings holds, and the worktree is on the right, where the selection goes.
  const selection = startOfLine(targetLine(cursorLine(), row.copy.lineCount));
  await vscode.commands.executeCommand('vscode.diff', vscode.Uri.file(compare.reference), vscode.Uri.file(row.copy.file), compare.title, { preview: true, selection });
}

/**
 * Registers the commands of the buttons `Open` and `Compare with Reference` of the copies of the Where am I view, and of the click on a copy, and the two of the
 * top of the editor, `Open in Reference` and `Compare with Reference` (DESIGN.md C4 and C7). All open in the active column, as a preview, on the line the core says.
 * The ones of the top of the editor do what the buttons of the rows do, on the rows `editorCopies` gives. They open nothing but the editor, and write nothing.
 */
export function registerOpenCopy(context: vscode.ExtensionContext, editorCopies: () => Promise<CopiesView['editorCopies']>): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(OPEN_COPY.command, openCopy),
    vscode.commands.registerCommand(COMPARE_COPY.command, compareCopy),
    vscode.commands.registerCommand(OPEN_IN_REFERENCE.command, async () => {
      // The buttons only show when there are copies, but a command can be run from the palette of a stale reading, or by another extension.
      const copies = await editorCopies();
      if (copies) await openCopy(copies.reference);
    }),
    vscode.commands.registerCommand(COMPARE_WITH_REFERENCE.command, async () => {
      const copies = await editorCopies();
      if (copies) await compareCopy(copies.subtask);
    }),
  );
}
