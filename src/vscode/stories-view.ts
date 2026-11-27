import * as vscode from 'vscode';
import type { Row } from '../core/row.ts';
import { resolveStoriesSettings } from '../core/settings.ts';
import { loadStoriesView, type StoriesView, type Warning } from '../core/stories-view.ts';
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

/** Writes the detail to the output channel and shows the notice; the button, if picked, takes the user to the detail. */
function showWarning(warning: Warning, output: vscode.OutputChannel): void {
  output.appendLine(warning.outputLine);
  // Not awaited: the notice stays until the user answers, and the tree must not wait for that.
  vscode.window.showErrorMessage(warning.text, warning.button).then(
    (choice) => {
      if (choice === warning.button) output.show();
    },
    (error: unknown) => output.appendLine(`Could not show a notice: ${error instanceof Error ? error.message : String(error)}`),
  );
}

/** Registers the `Stories` view. The tree reads the Stories folder each time VS Code asks for its first level. */
export function registerStoriesView(context: vscode.ExtensionContext, ports: Ports, output: vscode.OutputChannel): void {
  const treeView: { current?: vscode.TreeView<Row> } = {};

  const provider: vscode.TreeDataProvider<Row> = {
    getTreeItem: toTreeItem,
    async getChildren(row) {
      if (row) return row.children;
      const settings = vscode.workspace.getConfiguration('ticketree');
      const resolved = resolveStoriesSettings({
        storiesFolder: settings.get('storiesFolder'),
        storyIssueTypes: settings.get('storyIssueTypes'),
        planFolder: settings.get('plan.folder'),
        repoMarker: settings.get('plan.repoMarker'),
      });
      const view: StoriesView = await loadStoriesView(ports.disk, ports.git, vscode.workspace.workspaceFolders?.[0]?.uri.fsPath, resolved).catch(
        (error: unknown) => {
          // A failure is not "no Stories": no rows and no empty message, and the detail goes to the output channel.
          output.appendLine(`Could not read ${resolved.storiesFolder}: ${error instanceof Error ? error.message : String(error)}`);
          return { rows: [], message: undefined, warnings: [], diagnostics: [] };
        },
      );
      for (const line of view.diagnostics) output.appendLine(line);
      for (const warning of view.warnings) showWarning(warning, output);
      // Only on a change: setting the message makes the view draw again, and that asks for the rows again.
      if (treeView.current && treeView.current.message !== view.message) treeView.current.message = view.message;
      return view.rows;
    },
  };

  treeView.current = vscode.window.createTreeView(VIEW_ID, { treeDataProvider: provider });
  context.subscriptions.push(treeView.current);
}
