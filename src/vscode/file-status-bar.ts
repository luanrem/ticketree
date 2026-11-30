import * as vscode from 'vscode';
import { fileItemOf, type FileAddress } from '../core/file-identity.ts';
import type { IdentityReader } from './identity.ts';
import type { ReferenceReader } from './reference-view.ts';

// The items of VS Code itself have a priority of 0 or more, and the higher the priority, the further to the left. Below all of them,
// the item comes after theirs; the item of the sessions takes the next lower priority, to its right (DESIGN.md C8).
const PRIORITY = -100;

/** The file a tab shows, as an address; undefined for a tab that shows none, such as a terminal or a web page. A comparison gives its right side. */
function addressOf(tab: vscode.Tab | undefined): FileAddress | undefined {
  const input = tab?.input;
  let uri: vscode.Uri | undefined;
  if (input instanceof vscode.TabInputTextDiff || input instanceof vscode.TabInputNotebookDiff) uri = input.modified;
  else if (input instanceof vscode.TabInputText || input instanceof vscode.TabInputCustom || input instanceof vscode.TabInputNotebook) uri = input.uri;
  return uri && { scheme: uri.scheme, path: uri.fsPath };
}

/**
 * The Arquivo item of the status bar: whose the file of the active tab is (DESIGN.md C8). It follows the tabs and each reading of the Stories folder, of the worktrees and of the Reference. The core says what it shows and whether
 * it shows; this only moves that to the item. It has no click. Everything it creates goes to `context.subscriptions`.
 */
export function registerFileStatusBar(context: vscode.ExtensionContext, output: vscode.OutputChannel, reader: IdentityReader, references: ReferenceReader): void {
  const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, PRIORITY);
  let disposed = false;

  const update = async (): Promise<void> => {
    const [{ identity }, clones] = await Promise.all([reader.latest(), references.latest()]);
    if (disposed) return;
    // The tab is read after the readings, not before: the one that changed while the readers worked is the one that counts.
    const shown = fileItemOf(identity, addressOf(vscode.window.tabGroups.activeTabGroup.activeTab), clones, reader.statuses());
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
    update().catch((error: unknown) => output.appendLine(`Could not show the file item: ${error instanceof Error ? error.message : String(error)}`));
  };

  context.subscriptions.push(
    item,
    { dispose: () => (disposed = true) },
    vscode.window.tabGroups.onDidChangeTabs(refresh),
    vscode.window.tabGroups.onDidChangeTabGroups(refresh),
    reader.onDidRead(refresh),
    references.onDidRead(refresh),
  );
  refresh();
}
