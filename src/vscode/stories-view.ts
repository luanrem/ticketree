import * as vscode from 'vscode';
import type { Row } from '../core/row.ts';
import { resolveStoriesSettings } from '../core/settings.ts';
import { loadStoriesView } from '../core/stories-view.ts';
import type { Ports } from './start.ts';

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

/** Registers the `Stories` view. The tree reads the Stories folder each time VS Code asks for its first level. */
export function registerStoriesView(context: vscode.ExtensionContext, ports: Ports): void {
  const treeView: { current?: vscode.TreeView<Row> } = {};

  const provider: vscode.TreeDataProvider<Row> = {
    getTreeItem: toTreeItem,
    async getChildren(row) {
      if (row) return row.children;
      const settings = vscode.workspace.getConfiguration('ticketree');
      const view = await loadStoriesView(
        ports.disk,
        vscode.workspace.workspaceFolders?.[0]?.uri.fsPath,
        resolveStoriesSettings({
          storiesFolder: settings.get('storiesFolder'),
          storyIssueTypes: settings.get('storyIssueTypes'),
          planFolder: settings.get('plan.folder'),
        }),
      );
      // Only on a change: setting the message makes the view draw again, and that asks for the rows again.
      if (treeView.current && treeView.current.message !== view.message) treeView.current.message = view.message;
      return view.rows;
    },
  };

  treeView.current = vscode.window.createTreeView(VIEW_ID, { treeDataProvider: provider });
  context.subscriptions.push(treeView.current);
}
