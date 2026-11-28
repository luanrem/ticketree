import * as vscode from 'vscode';
import { labelColorAt, ROW_SCHEME, type Row } from '../core/row.ts';
import { loadReferenceView, type ReferenceView } from '../core/reference-view.ts';
import type { Ports } from './start.ts';
import { toTreeItem } from './tree-item.ts';
import { showWarning } from './warning.ts';

const VIEW_ID = 'ticketree.reference';

const EMPTY: ReferenceView = { rows: [], header: undefined, badge: undefined, warnings: [] };

/**
 * Registers the `Reference` view. It reads the Reference of `ticketree.referenceRepos` once, when the extension starts, and shows
 * what it read: the rows, the summary beside the name of the view and the counter of the icon, and an error notice for each Reference
 * that git could not read. A row has no command.
 */
export function registerReferenceView(context: vscode.ExtensionContext, ports: Ports, output: vscode.OutputChannel): void {
  const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  const list = vscode.workspace.getConfiguration('ticketree').get<unknown>('referenceRepos');
  const reading = loadReferenceView(ports.git, root, list).catch((error: unknown) => {
    // A failed reading shows no Reference and no empty text; the detail goes to the output channel (DESIGN.md C11).
    output.appendLine(`Could not read the Reference repos: ${error instanceof Error ? error.message : String(error)}`);
    return EMPTY;
  });

  const treeView: vscode.TreeView<Row> = vscode.window.createTreeView(VIEW_ID, {
    treeDataProvider: {
      getTreeItem: toTreeItem,
      getChildren: async (row) => (row ? row.children : (await reading).rows),
    },
  });
  context.subscriptions.push(treeView);
  void reading.then((view) => {
    treeView.description = view.header;
    treeView.badge = view.badge;
    for (const warning of view.warnings) showWarning(warning, output);
  });

  // The label of a row in alert is colored by the decoration of its address, because a native tree cannot color a label by itself.
  context.subscriptions.push(
    vscode.window.registerFileDecorationProvider({
      async provideFileDecoration(uri) {
        if (uri.scheme !== ROW_SCHEME) return undefined;
        const color = labelColorAt((await reading).rows, { scheme: uri.scheme, path: uri.path });
        return color === undefined ? undefined : new vscode.FileDecoration(undefined, undefined, new vscode.ThemeColor(color));
      },
    }),
  );
}
