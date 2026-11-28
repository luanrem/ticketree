import * as vscode from 'vscode';
import type { Row } from '../core/row.ts';
import { resolveStoriesSettings, type StoriesSettings } from '../core/settings.ts';
import { loadStoriesView, type StoriesView, type Warning } from '../core/stories-view.ts';
import type { StoryColor } from '../core/story-colors.ts';
import { storiesWatchPattern } from '../core/stories-watch.ts';
import type { Ports } from './start.ts';

const VIEW_ID = 'ticketree.stories';

// A change comes in bursts: git writes many files to create a worktree. The tree is read again once the burst is quiet.
const QUIET_TIME_MS = 300;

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

/** Reads the settings the Stories tree depends on, with the value they have now. */
function currentSettings(): StoriesSettings {
  const settings = vscode.workspace.getConfiguration('ticketree');
  return resolveStoriesSettings({
    storiesFolder: settings.get('storiesFolder'),
    storyIssueTypes: settings.get('storyIssueTypes'),
    planFolder: settings.get('plan.folder'),
    repoMarker: settings.get('plan.repoMarker'),
  });
}

/**
 * Says the tree changed when something in the Stories folder changes and when the window gets the focus back, once per burst.
 * Whoever listens asks for the rows again, and they come from the disk. Everything it creates goes to `context.subscriptions`.
 */
function announceChanges(context: vscode.ExtensionContext): vscode.Event<void> {
  const changed = new vscode.EventEmitter<void>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const soon = (): void => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      changed.fire();
    }, QUIET_TIME_MS);
  };

  context.subscriptions.push(changed, { dispose: () => clearTimeout(timer) });
  context.subscriptions.push(
    vscode.window.onDidChangeWindowState((state) => {
      if (state.focused) soon();
    }),
  );

  // A new setting for the Stories folder is not watched until the window is loaded again; the rows already follow it at the next focus.
  const folder = vscode.workspace.workspaceFolders?.[0];
  if (folder) {
    const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(folder, storiesWatchPattern(currentSettings())));
    context.subscriptions.push(watcher, watcher.onDidCreate(soon), watcher.onDidChange(soon), watcher.onDidDelete(soon));
  }
  return changed.event;
}

/**
 * What `activate` hands back, only for the test inside VS Code. It is not a command and not a screen.
 * The test reads the Stories from here because VS Code gives no way to read the rows of a native tree.
 */
export interface TestApi {
  /** The whole key of each Story the view shows at its first level, read the same way the view reads them. */
  storyKeys(): Promise<string[]>;
}

/** Registers the `Stories` view. The tree reads the Stories folder each time VS Code asks for its first level. */
export function registerStoriesView(context: vscode.ExtensionContext, ports: Ports, output: vscode.OutputChannel): TestApi {
  const treeView: { current?: vscode.TreeView<Row> } = {};

  // The colors given in this window, so that a reading does not change one when saving it failed.
  const colorMemory: { current: ReadonlyMap<string, StoryColor> } = { current: new Map() };

  const readView = async (): Promise<StoriesView> => {
    const resolved = currentSettings();
    const empty: StoriesView = { rows: [], message: undefined, warnings: [], diagnostics: [], storyKeys: [] };
    const view = await loadStoriesView(ports.disk, ports.git, vscode.workspace.workspaceFolders?.[0]?.uri.fsPath, resolved, colorMemory.current).then(
      (loaded) => {
        colorMemory.current = loaded.remembered;
        return loaded.view;
      },
      (error: unknown) => {
        // A failure is not "no Stories": no rows and no empty message, and the detail goes to the output channel.
        output.appendLine(`Could not read ${resolved.storiesFolder}: ${error instanceof Error ? error.message : String(error)}`);
        return empty;
      },
    );
    for (const line of view.diagnostics) output.appendLine(line);
    for (const warning of view.warnings) showWarning(warning, output);
    return view;
  };

  const provider: vscode.TreeDataProvider<Row> = {
    onDidChangeTreeData: announceChanges(context),
    getTreeItem: toTreeItem,
    async getChildren(row) {
      if (row) return row.children;
      const view = await readView();
      // Only on a change: setting the message makes the view draw again, and that asks for the rows again.
      if (treeView.current && treeView.current.message !== view.message) treeView.current.message = view.message;
      return view.rows;
    },
  };

  treeView.current = vscode.window.createTreeView(VIEW_ID, { treeDataProvider: provider });
  context.subscriptions.push(treeView.current);
  return { storyKeys: async () => (await readView()).storyKeys };
}
