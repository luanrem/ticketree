import * as vscode from 'vscode';
import type { Row } from '../core/row.ts';
import type { IdentityReader } from './identity.ts';

const VIEW_ID = 'ticketree.stories';

const COLLAPSIBLE_STATES = {
  none: vscode.TreeItemCollapsibleState.None,
  collapsed: vscode.TreeItemCollapsibleState.Collapsed,
  expanded: vscode.TreeItemCollapsibleState.Expanded,
} as const;

/** Converts a row of the core into a TreeItem. It decides nothing. */
function toTreeItem(row: Row): vscode.TreeItem {
  const item = new vscode.TreeItem({ label: row.label, highlights: row.highlights }, COLLAPSIBLE_STATES[row.initialState]);
  item.id = row.id;
  item.description = row.description;
  item.iconPath = new vscode.ThemeIcon(row.icon, row.iconColor === undefined ? undefined : new vscode.ThemeColor(row.iconColor));
  item.tooltip = row.tooltip;
  item.contextValue = row.kind;
  return item;
}

/**
 * What `activate` hands back, only for the test inside VS Code. It is not a command and not a screen.
 * The test reads the Stories from here because VS Code gives no way to read the rows of a native tree.
 */
export interface TestApi {
  /** The whole key of each Story the view shows at its first level, read the same way the view reads them. */
  storyKeys(): Promise<string[]>;
}

/** Registers the `Stories` view. The tree shows what the reader last read, and asks for its rows again after each reading. */
export function registerStoriesView(context: vscode.ExtensionContext, reader: IdentityReader): TestApi {
  const treeView: { current?: vscode.TreeView<Row> } = {};

  const provider: vscode.TreeDataProvider<Row> = {
    onDidChangeTreeData: reader.onDidRead,
    getTreeItem: toTreeItem,
    async getChildren(row) {
      if (row) return row.children;
      const { view } = await reader.latest();
      // Only on a change: setting the message makes the view draw again, and that asks for the rows again.
      if (treeView.current && treeView.current.message !== view.message) treeView.current.message = view.message;
      return view.rows;
    },
  };

  treeView.current = vscode.window.createTreeView(VIEW_ID, { treeDataProvider: provider });
  context.subscriptions.push(treeView.current);
  return { storyKeys: async () => (await reader.latest()).view.storyKeys };
}
