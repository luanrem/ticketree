import * as vscode from 'vscode';
import { fileItemOf } from '../core/file-identity.ts';
import { firstLineOfFailure } from '../core/first-line.ts';
import { fileItemFailureLine } from '../core/output-lines.ts';
import { activeFile } from './active-file.ts';
import type { IdentityReader } from './identity.ts';
import type { NoAccessStates } from './no-access.ts';
import type { RunningStates } from './running.ts';
import type { ReferenceReader } from './reference-view.ts';

// The items of VS Code itself have a priority of 0 or more, and the higher the priority, the further to the left. Below all of them,
// the item comes after theirs; the item of the sessions takes the next lower priority, to its right (DESIGN.md C8).
const PRIORITY = -100;

/**
 * The file item of the status bar: whose the file of the active tab is (DESIGN.md C8). It follows the tabs, the Pull of a Sub-task and each reading of the Stories folder, of the worktrees, of the pull requests and of the Reference. The core says what it shows and whether
 * it shows; this only moves that to the item. It has no click. Everything it creates goes to `context.subscriptions`.
 */
export function registerFileStatusBar(context: vscode.ExtensionContext, output: vscode.OutputChannel, reader: IdentityReader, references: ReferenceReader, noAccess: NoAccessStates, running: RunningStates): void {
  const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, PRIORITY);
  let disposed = false;

  const update = async (): Promise<void> => {
    const [{ identity }, clones] = await Promise.all([reader.latest(), references.latest()]);
    if (disposed) return;
    // The tab is read after the readings, not before: the one that changed while the readers worked is the one that counts.
    const shown = fileItemOf(identity, activeFile(), clones, reader.statuses(), noAccess.all(), running.held(), reader.prs());
    if (!shown) {
      item.hide();
      return;
    }
    item.text = shown.text;
    item.tooltip = shown.tooltip;
    item.color = shown.colorId === undefined ? undefined : new vscode.ThemeColor(shown.colorId);
    item.show();
  };
  const refresh = (): void => {
    update().catch((error: unknown) => output.appendLine(fileItemFailureLine(firstLineOfFailure(error))));
  };

  context.subscriptions.push(
    item,
    { dispose: () => (disposed = true) },
    vscode.window.tabGroups.onDidChangeTabs(refresh),
    vscode.window.tabGroups.onDidChangeTabGroups(refresh),
    reader.onDidRead(refresh),
    references.onDidRead(refresh),
    // The item changes when the row does: when the Sub-task leaves `pulling…`, after the reading of the end.
    running.onDidChange(refresh),
  );
  refresh();
}
